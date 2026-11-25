import time
from pathlib import Path

from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from ml.db import get_engine

app = FastAPI(
    title="MovieLens Öneri Sistemi API",
    description="PostgreSQL'e yazılmış hazır önerileri ve model metriklerini sunar.",
    version="1.0",
) # falling in love, crushing sky, evening the dark you may fly
BASE_DIR = Path(__file__).resolve().parent.parent
WEB_DIR = BASE_DIR / "web"

# Arayüz farklı bir adresten istek atabilsin diye. Geliştirme ortamı için.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET"], allow_headers=["*"])

engine = get_engine()
DEFAULT_MODEL = "item_knn_50"

@app.middleware("http")
async def add_process_time(request, call_next):
    """Her yanıta işlem süresini ekler. Milisaniye cinsinden."""
    t0 = time.perf_counter()
    response = await call_next(request)
    process_time = (time.perf_counter() - t0) * 1000
    response.headers["X-Process-Time-ms"] = str(f"{process_time:.1f}")
    return response

@app.get("/health")
def health():
    """API ve veritabanı bağlantısı çalışıyor mu diye kontrol edilir.
        SELECT 1 komutuyla çok küçük bir test ediyoruz
    """
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status": "ok"}    

@app.get("/models")
def list_models():
    """Veritabanında sonuçları bulunan modellerin listesi bulunur."""
    with engine.connect() as conn:
        rows = conn.execute(
            text("SELECT run_id, algorithm, created_at FROM model_runs ORDER BY run_id")
        ).mappings().all()
    return [dict(r) for r in rows]

@app.get("/metrics")
def get_metrics():
    """Tüm modellerin değerlendirme metrikleri ve eğitim süreleri bulunuyor."""
    with engine.connect() as conn:
        rows = conn.execute(text("""
               SELECT run_id, algorithm, params, k, precision_at_k, recall_at_k, f1_at_k, ndcg_at_k,
               train_time_sec, created_at
               FROM model_runs ORDER BY run_id           
        """)).mappings().all()
    return [dict(r) for r in rows]

@app.get("/recommendations/{user_id}")
def get_recommendations(user_id: int, model: str = DEFAULT_MODEL):
    """Kullanıcının ilk 10 önerisi, model ile de algoritma seçilir"""
    with engine.connect() as conn:
        run = conn.execute(
            text("SELECT run_id FROM model_runs WHERE algorithm = :model_name ORDER BY run_id DESC LIMIT 1"),
                {"model_name": model},
        ).first() # Modelin varlığını kontrol ederiz
        
        if run is None:
            raise HTTPException(
                status_code = 404,
                detail=f"'{model}' adlı model bulunamadı. Mevcut modellere göz atmak için GET /models kullanın."
            )
            
        user = conn.execute(
            text("SELECT 1 FROM users WHERE user_id = :u"), {"u": user_id}
        ).first()
        if user is None:
            raise HTTPException(status_code=404, detail=f"{user_id} numaralı kullanıcı bulunamadı.")
        
        rows = conn.execute(text("""
            SELECT
                r.rank,
                r.movie_id,
                m.title,
                r.score,
                COALESCE(
                    ARRAY_AGG(DISTINCT g.name ORDER BY g.name) FILTER (WHERE g.name IS NOT NULL),
                    ARRAY[]::text[]
                ) AS genres
            FROM recommendations r
            JOIN movies m USING (movie_id)
            LEFT JOIN movie_genres mg USING (movie_id)
            LEFT JOIN genres g ON g.genre_id = mg.genre_id
            WHERE r.run_id = :run AND r.user_id = :u
            GROUP BY r.rank, r.movie_id, m.title, r.score
            ORDER BY r.rank
        """), {"run": run.run_id, "u": user_id}).mappings().all()
        if not rows:
            raise HTTPException(
                status_code=404,
                detail=f"Bu kullanıcı için öneri yok. Ön işlemedeki minimum etkileşim eşiğinde elenmiş olabilir"
            )
    
    return {
        "user_id": user_id,
        "model": model,
        "run_id": run.run_id,
        "recommendations": [
            {"rank": r["rank"],
             "movie_id": r["movie_id"],
             "title": r["title"],
             "score": round(r["score"], 4),
             "genres": list(r["genres"] or [])
             }
        for r in rows
        ]
    }        

@app.get("/users/{user_id}/liked")
def get_liked(user_id: int, limit: int = Query(10, ge=1, le=50)):
    """Kullanıcının beğendiği (puan >= 4) filmlerden, en yeniden başlayarak."""

    with engine.connect() as conn:
        user = conn.execute(
            text("SELECT 1 FROM users WHERE user_id = :u"), {"u": user_id}
        ).first()
        if user is None:
            raise HTTPException(status_code=404, detail=f"{user_id} numaralı kullanıcı bulunamadı.")

        rows = conn.execute(text("""
            SELECT
                m.movie_id,
                m.title,
                r.rating,
                r.rated_at,
                COALESCE(
                    ARRAY_AGG(DISTINCT g.name ORDER BY g.name) FILTER (WHERE g.name IS NOT NULL),
                    ARRAY[]::text[]
                ) AS genres
            FROM ratings r
            JOIN movies m USING (movie_id)
            LEFT JOIN movie_genres mg USING (movie_id)
            LEFT JOIN genres g ON g.genre_id = mg.genre_id
            WHERE r.user_id = :u AND r.rating >= 4
            GROUP BY m.movie_id, m.title, r.rating, r.rated_at
            ORDER BY r.rated_at DESC
            LIMIT :lim
        """), {"u": user_id, "lim": limit}).mappings().all()

    return {
        "user_id": user_id,
        "liked": [
            {
                "movie_id": row["movie_id"],
                "title": row["title"],
                "rating": row["rating"],
                "rated_at": row["rated_at"],
                "genres": list(row["genres"] or []),
            }
            for row in rows
        ],
    }
    
WEB_DIR = Path(__file__).resolve().parent.parent / "web"


@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse(url="/app/")


app.mount("/app", StaticFiles(directory=WEB_DIR, html=True), name="web")