import time
from dataclasses import dataclass

import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix
from sqlalchemy import text

from ml.db import get_engine

""" data.py hakkında
Bu dosya, veri hazırlama ile ilgili fonksiyonları ve sınıfları içerir. 
Yani, kullanıcıların beğendiği etkileşimleri çekmek, filtrelemek, zamansal olarak ayırmak ve 
sparse matrislere dönüştürmek gibi işlemleri gerçekleştirir. 
Ayrıca, veri hazırlama sürecinde elde edilen istatistikleri saklamak için Prepared adlı bir dataclass tanımlar.
""" 

POSITIVE_THRESHOLD = 4  # puanın eşiğinin en az 4 olması olumlu demek (puan >= 4)
MIN_USER_POS = 5        # bir kullanıcının en az 5 beğendiği olmalı.
MIN_ITEM_POS = 5        # bir filmin en az 5 beğenisi olmalı.
TEST_FRACTION = 0.2     # verilerin %20'si test için ayrılacak ama rastgele değil, zamana göre...

'''dataclass çünkü Prepared sınıfı, 
veri hazırlama sürecinde elde edilen bilgileri ve matrisleri saklamak için kullanılır. 
@dataclass dekoratörü, sınıfın otomatik olarak __init__, __repr__ ve diğer özel yöntemlerini oluşturmasını sağlar.'''
@dataclass 
class Prepared:
    train: csr_matrix      # modelin öğrenmesi kullanılacak sparse matrix
    test: csr_matrix       # modeli değerlendirmek için kullanılacak sparse matrix
    user_ids: np.ndarray   # matris satır indeksi -> gerçek user_id
    item_ids: np.ndarray   # matris sütun indeksi -> gerçek movie_id
    stats: dict            # işlem sırasında elde edilen istatistikler


def load_positive_interactions(): # SQL ile filtreleme yaparak beğenilen etkileşimleri çeker.
    """Beğenilen etkileşimleri doğrudan PostgreSQL'den rating tablosundan SQL ile çeker."""
    sql = text(
        "SELECT user_id, movie_id, rated_at FROM ratings WHERE rating >= :thr"
    )
    t0 = time.perf_counter() #ölçümü başlatmak için zaman damgası alır.
    with get_engine().connect() as conn:
        df = pd.read_sql_query(sql, conn, params={"thr": POSITIVE_THRESHOLD})
    return df, time.perf_counter() - t0

def load_all_then_filter():     # Pandas ile filtreleme yaparak beğenilen etkileşimleri çeker.
    '''tüm etkileşimleri PostgreSQL'den çeker,ardından beğenilen etkileşimleri filtreler.'''
    sql = text(
        "SELECT user_id, movie_id, rated_at, rating FROM ratings"
    )
    #rated_at : ne zaman beğenildiğini gösterir.
    

    t0 = time.perf_counter()

    with get_engine().connect() as conn:
        df = pd.read_sql_query(sql, conn)

    df = df[df["rating"] >= POSITIVE_THRESHOLD]

    return df, time.perf_counter() - t0


def filter_min_counts(df, min_user_pos, min_item_pos): 
    
    """Eşiğin altındaki kullanıcı/filmleri, durum sabitlenene kadar eler.
        args: 
            df: DataFrame, kullanıcı-film etkileşimlerini içeren veri çerçevesi.
            min_user_pos: int, bir kullanıcının en az 5 beğendiği olmalı.
            min_item_pos: int, bir filmin en az 5 beğenisi olmalı.
        variables:
            user_counts: Series, her kullanıcının kaç beğenisi olduğunu sayar.
            item_counts: Series, her filmin kaç beğenisi olduğunu sayar.
            keep: Series, kullanıcıların ve filmlerin eşiği sağlayıp sağlamadığını kontrol eder.
        returns:
            df: DataFrame, eşiği sağlayan kullanıcı ve filmleri içeren veri çerçevesi.
    """
    while True:
        user_counts = df["user_id"].value_counts()
        item_counts = df["movie_id"].value_counts()
        keep = (df["user_id"].map(user_counts) >= min_user_pos) & ( #keep, kullanıcıların ve filmlerin eşiği sağladığını kontrol eder.
            df["movie_id"].map(item_counts) >= min_item_pos
        )
        if keep.all(): #keep.all() True ise, yani tüm kullanıcılar ve filmler eşiği sağlıyorsa döngüden çıkılır.
            return df
        df = df[keep]


def temporal_split(df, test_fraction): #zamansal ayrılma
    """Her kullanıcının en son etkileşimlerini teste ayırır.
    args:
        df: DataFrame, kullanıcı-film etkileşimlerini içeren veri çerçeves
        test_fraction: float, test için ayrılacak veri oranı.
    variables:
        pos: Series, her kullanıcının etkileşimlerinin sırasını belirler.
        n: Series, her kullanıcının toplam etkileşim sayısını belirler.
        n_test: Series, her kullanıcı için test setine ayrılacak etkileşim sayısını belirler.
        is_test: Series, her etkileşimin test setine mi yoksa eğitim setine mi ait olduğunu belirler.    
    returns:
        train: DataFrame, eğitim için kullanılacak veri çerçevesi.
        test: DataFrame, test için kullanılacak veri çerçevesi.
        
    """
    df = df.sort_values(["user_id", "rated_at", "movie_id"]).reset_index(drop=True)
    pos = df.groupby("user_id").cumcount()
    n = df.groupby("user_id")["movie_id"].transform("size")
    n_test = np.maximum(1, np.floor(n * test_fraction).astype(int))
    is_test = pos >= (n - n_test)
    return df[~is_test].copy(), df[is_test].copy() # Eğitim (train) ve test setlerini döndürür.


def to_csr(df, user_index, item_index, shape):
    """DataFrame'i sparse matris formatına dönüştürür."""
    rows = df["user_id"].map(user_index).to_numpy() # user_id'yi matris satır indeksine çevirir
    cols = df["movie_id"].map(item_index).to_numpy() # movie_id'yi matris sütun indeksine çevirir
    data = np.ones(len(df), dtype=np.float32) 
    return csr_matrix((data, (rows, cols)), shape=shape)


def prepare():
    """Veri hazırlama sürecini yürütür ve istatistikleri toplar."""
    stats = {}

    raw, stats["fetch_sec"] = load_positive_interactions()
    stats["raw_positive"] = len(raw)
    stats["raw_duplicates"] = int(raw.duplicated(["user_id", "movie_id"]).sum()) # Yinelemeleri say
    stats["raw_nulls"] = int(raw.isna().sum().sum()) # Null değerleri say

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
    user_index = {user_id: index for index, user_id in enumerate(user_ids)}
    item_index = {movie_id: index for index, movie_id in enumerate(item_ids)}
    '''
    user_index = {
    10: 0,
    25: 1,
    40: 2
    }
    Örneğin: user_index[25]  # 1
    '''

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