import time
from dataclasses import dataclass

import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix
from sqlalchemy import text

from ml.db import get_engine

POSITIVE_THRESHOLD = 4  # puanın eşiğinin en az 4 olması olumlu demek (puan >= 4)
MIN_USER_POS = 5        # bir kullanıcının en az 5 beğendiği olmalı.
MIN_ITEM_POS = 5        # bir filmin en az 5 beğenisi olmalı.
TEST_FRACTION = 0.2     # verilerin %20'si test için ayrılacak ama rastgele değil, zamana göre...


@dataclass
class Prepared:
    train: csr_matrix      # modelin öğrenmesi kullanılacak sparse matrix
    test: csr_matrix       # modeli değerlendirmek için kullanılacak sparse matrix
    user_ids: np.ndarray   # matris satır indeksi -> gerçek user_id
    item_ids: np.ndarray   # matris sütun indeksi -> gerçek movie_id
    stats: dict            # işlem sırasında elde edilen istatistikler


def load_positive_interactions():
    """Beğenilen etkileşimleri doğrudan PostgreSQL'den SQL ile çeker."""
    sql = text(
        "SELECT user_id, movie_id, rated_at FROM ratings WHERE rating >= :thr"
    )
    t0 = time.perf_counter()
    with get_engine().connect() as conn:
        df = pd.read_sql_query(sql, conn, params={"thr": POSITIVE_THRESHOLD})
    return df, time.perf_counter() - t0

def load_all_then_filter():
    sql = text(
        "SELECT user_id, movie_id, rated_at, rating FROM ratings"
    )

    t0 = time.perf_counter()

    with get_engine().connect() as conn:
        df = pd.read_sql_query(sql, conn)

    df = df[df["rating"] >= POSITIVE_THRESHOLD]

    return df, time.perf_counter() - t0


def filter_min_counts(df, min_user, min_item):
    """Eşiğin altındaki kullanıcı/filmleri, durum sabitlenene kadar eler."""
    while True:
        user_counts = df["user_id"].value_counts()
        item_counts = df["movie_id"].value_counts()
        keep = (df["user_id"].map(user_counts) >= min_user) & (
            df["movie_id"].map(item_counts) >= min_item
        )
        if keep.all():
            return df
        df = df[keep]


def temporal_split(df, test_fraction): #zamansal ayrılma
    """Her kullanıcının en son etkileşimlerini teste ayırır."""
    df = df.sort_values(["user_id", "rated_at", "movie_id"]).reset_index(drop=True)
    pos = df.groupby("user_id").cumcount()
    n = df.groupby("user_id")["movie_id"].transform("size")
    n_test = np.maximum(1, np.floor(n * test_fraction).astype(int))
    is_test = pos >= (n - n_test)
    return df[~is_test].copy(), df[is_test].copy()


def to_csr(df, user_index, item_index, shape):
    rows = df["user_id"].map(user_index).to_numpy()
    cols = df["movie_id"].map(item_index).to_numpy()
    data = np.ones(len(df), dtype=np.float32)
    return csr_matrix((data, (rows, cols)), shape=shape)


def prepare():
    stats = {}

    raw, stats["fetch_sec"] = load_positive_interactions()
    stats["raw_positive"] = len(raw)
    stats["raw_duplicates"] = int(raw.duplicated(["user_id", "movie_id"]).sum())
    stats["raw_nulls"] = int(raw.isna().sum().sum())

    t0 = time.perf_counter()
    df = filter_min_counts(raw, MIN_USER_POS, MIN_ITEM_POS)
    stats["after_filter"] = len(df)
    stats["users_before"] = raw["user_id"].nunique()
    stats["users_after"] = df["user_id"].nunique()
    stats["items_before"] = raw["movie_id"].nunique()
    stats["items_after"] = df["movie_id"].nunique()

    train, test = temporal_split(df, TEST_FRACTION)

    user_ids = np.sort(train["user_id"].unique())
    item_ids = np.sort(train["movie_id"].unique())
    user_index = {u: i for i, u in enumerate(user_ids)}
    item_index = {m: i for i, m in enumerate(item_ids)}

    n_test_before = len(test)
    test = test[test["movie_id"].isin(item_index) & test["user_id"].isin(user_index)]
    stats["test_dropped_cold_items"] = n_test_before - len(test)

    shape = (len(user_ids), len(item_ids))
    train_m = to_csr(train, user_index, item_index, shape)
    test_m = to_csr(test, user_index, item_index, shape)
    stats["preprocess_sec"] = time.perf_counter() - t0

    stats["train_rows"] = train_m.nnz
    stats["test_rows"] = test_m.nnz
    stats["matrix_shape"] = shape
    stats["train_sparsity_pct"] = 100 * (1 - train_m.nnz / (shape[0] * shape[1]))

    return Prepared(train_m, test_m, user_ids, item_ids, stats)