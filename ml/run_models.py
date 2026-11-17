'''!!! Geçici (test, keşif ve kontrol amaçlı)!!! '''
'''!!! Geçici (test, keşif ve kontrol amaçlı)!!! '''
'''!!! Geçici (test, keşif ve kontrol amaçlı)!!! '''


import time

import numpy as np
import pandas as pd
from sqlalchemy import bindparam, text

from ml.data import prepare
from ml.db import get_engine
from ml.models import ItemKNN, PopularityModel, recommend

K = 10


def quick_hit_rate(top_items, test): # quick_hit_rate: hızlı isabet oranı
    """Kullanıcıların kaçında ilk K öneri içinde en az 1 test filmi var?
    Gayri resmi bir kontrol. Resmi metrikler 5. haftada hesaplanacak."""
    hits, users = 0, 0
    for u in range(test.shape[0]):
        test_items = test.indices[test.indptr[u]:test.indptr[u + 1]]
        if len(test_items) == 0:
            continue
        users += 1
        if np.isin(top_items[u], test_items).any():
            hits += 1
    return hits / users


def check_no_seen(top_items, train):
    """Kullanıcıya, train'de zaten beğendiği bir film önerilmediğini doğrular."""
    for u in range(0, train.shape[0], 50):
        seen = set(train.indices[train.indptr[u]:train.indptr[u + 1]])
        assert not seen.intersection(top_items[u]), f"Kullanıcı {u} için görülmüş film önerildi"


def load_titles(movie_ids):
    # movie_id'leri alır ve bunların başlıklarını döndürür.
    sql = text("SELECT movie_id, title FROM movies WHERE movie_id IN :ids").bindparams(
        bindparam("ids", expanding=True)
    )
    with get_engine().connect() as conn:
        df = pd.read_sql_query(sql, conn, params={"ids": [int(x) for x in movie_ids]})
    return dict(zip(df["movie_id"], df["title"]))


def show_examples(name, user_idxs, train, top_items, user_ids, item_ids):
    rng = np.random.default_rng(42)
    for u in user_idxs:
        liked = train.indices[train.indptr[u]:train.indptr[u + 1]]
        sample = rng.choice(liked, size=min(8, len(liked)), replace=False)
        rec = top_items[u]
        titles = load_titles(np.concatenate([item_ids[sample], item_ids[rec]]))
        print(f"\n--- [{name}] kullanıcı {user_ids[u]} (train'de {len(liked)} beğeni) ---")
        print("Beğendiklerinden örnekler:")
        for m in item_ids[sample]:
            print("   ", titles[m])
        print("Önerilen ilk 10:")
        for m in item_ids[rec]:
            print("   ", titles[m])


def main():
    p = prepare()
    train, test = p.train, p.test
    print(f"\nTrain matrisi: {train.shape}, test beğeni sayısı: {test.nnz}\n")

    models = [PopularityModel()] + [ItemKNN(n) for n in (20, 50, 100)]
    recs, rows = {}, [] # recs: öneriler, rows: sonuçlar

    for model in models:
        t0 = time.perf_counter()
        model.fit(train)
        fit_sec = time.perf_counter() - t0

        t0 = time.perf_counter()
        top_items, _ = recommend(model, train, K)
        rec_sec = time.perf_counter() - t0

        check_no_seen(top_items, train)
        recs[model.name] = top_items
        rows.append({
            "model": model.name,
            "egitim_sn": round(fit_sec, 2),
            "oneri_uretme_sn": round(rec_sec, 2),
            "hit_rate@10": round(quick_hit_rate(top_items, test), 4),
        })

    print(pd.DataFrame(rows).to_string(index=False))

    show_examples("item_knn_50", [0, 1, 2], train, recs["item_knn_50"], p.user_ids, p.item_ids)
    show_examples("popularity", [0], train, recs["popularity"], p.user_ids, p.item_ids)


if __name__ == "__main__":
    main()