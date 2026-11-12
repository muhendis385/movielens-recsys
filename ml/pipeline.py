import json
import time

import numpy as np
import pandas as pd
from sqlalchemy import text

from ml.data import (MIN_ITEM_POS, MIN_USER_POS, POSITIVE_THRESHOLD,
                     TEST_FRACTION, prepare)
from ml.db import get_engine
from ml.evaluate import coverage, evaluate
from ml.models import ItemKNN, PopularityModel, recommend

K = 10

## ESKİ MODEL KAYITLARINI SİLME
DELETE_OLD = text("DELETE FROM model_runs WHERE algorithm = :algorithm")

## MODEL SONUÇLARINI KAYDETME
INSERT_RUN = text("""
    INSERT INTO model_runs
        (algorithm, params, k, precision_at_k, recall_at_k, f1_at_k, ndcg_at_k, train_time_sec)
    VALUES
        (:algorithm, CAST(:params AS JSONB), :k, :precision, :recall, :f1, :ndcg, :train_time)
    RETURNING run_id
""")

## MODEL ÖNERİLERİNİ KAYDETME
INSERT_REC = text("""
    INSERT INTO recommendations 
        (run_id, user_id, movie_id, rank, score)
    VALUES 
        (:run_id, :user_id, :movie_id, :rank, :score)
""")

def save_run(engine, name, params, metrics, fit_sec, top_items, top_scores, user_ids, item_ids):
    """Bir modelin metriklerini ve önerilerini tek bir işlemde (transaction) DB'ye kaydeder."""
    
    n_users, k = top_items.shape # (satır, sütun) = (kullanıcı sayısı, önerilen film sayısı)
    
    # Matris indekslerini gerçek user_id / movie_id değerlerine çevir (Python tiplerine)
    users = np.repeat(user_ids, k).tolist() # her kullanıcı için k tane öneri
    movies = item_ids[top_items].ravel().tolist() # top_items matrisindeki film indekslerini, gerçek movie_id'ye çevir
    ranks = np.tile(np.arange(1, k + 1), n_users).tolist() # her kullanıcı için 1..k sıralama (Her kullanıcı için sıralama yeniden 1'den başlıyor.)
    scores = top_scores.ravel().tolist() # top_scores matrisindeki puanları tek boyuta indir
    
    with engine.begin() as conn: # transaction başlat
        conn.execute(DELETE_OLD, {"algorithm": name}) # yeniden çalıştırınca eski kayıtları sil
        run_id = conn.execute(INSERT_RUN, {
            "algorithm": name,
            "params": json.dumps(params),
            "k": k,
            "precision": metrics["precision"],
            "recall": metrics["recall"],
            "f1": metrics["f1"],
            "ndcg": metrics["ndcg"],
            "train_time": fit_sec,
        }).scalar_one() # tek bir run_id döner
        
        conn.execute(INSERT_REC, [
            {"run_id": run_id, "user_id": u, "movie_id": m, "rank": r, "score": s}
            for u, m, r, s in zip(users, movies, ranks, scores)
        ])
    return run_id

def main():
    p = prepare()
    train, test = p.train, p.test
    engine = get_engine()
    print(f"Train matrisi: {train.shape}, test beğeni sayısı: {test.nnz}")
    
    base_params = {
        "positive_threshold": POSITIVE_THRESHOLD,
        "min_user_pos": MIN_USER_POS,
        "min_item_pos": MIN_ITEM_POS,
        "test_fraction": TEST_FRACTION,
    }
    models = [(PopularityModel(), {})] + [
        (ItemKNN(n), {"similarity": "cosine", "n_neighbors": n}) for n in [10, 20, 50, 100]
         ]
    
    rows = []
    for model, extra_params in models:
        
        ## Ölçümü başlat
        t0 = time.perf_counter()
        
        model.fit(train)
        fit_sec = time.perf_counter() - t0
        
        top_items, top_scores = recommend(model, train, k=K)
        metrics = evaluate(top_items, test, k=K)
        cov = coverage(top_items, train.shape[1])
        
        t0 = time.perf_counter()
        run_id = save_run(engine, model.name, {**base_params, **extra_params}, metrics, 
                          fit_sec, top_items, top_scores, p.user_ids, p.item_ids)
        write_sec = time.perf_counter() - t0
        
        rows.append({
            "run_id": run_id,
            "model": model.name,
            "precision@10": round(metrics["precision"], 4),
            "recall@10": round(metrics["recall"], 4),
            "f1@10": round(metrics["f1"], 4),
            "ndcg@10": round(metrics["ndcg"], 4),
            "coverage": round(cov, 3),
            "egitim_saniyesi": round(fit_sec, 2),
            "db_yazma_saniyesi": round(write_sec, 2),
        })
        
    print(pd.DataFrame(rows).to_string(index=False))
    print(f"\nDeğerlendiren kullanıcı sayısı: {metrics['n_users']}")
        
if __name__ == "__main__":
    main()