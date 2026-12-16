import io
import os
from pathlib import Path

import pandas as pd
import psycopg
from dotenv import load_dotenv

'''import_data.py hakkında
MovieLens 1M veri setini PostgreSQL'e aktarır.
'''


ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
DATA = ROOT / "data" / "ml-1m"

CONN = dict(
    host=os.getenv("POSTGRES_HOST", "localhost"),
    port=int(os.getenv("POSTGRES_PORT", "5432")),
    dbname="recsys",
    user="recsys",
    password=os.environ["POSTGRES_PASSWORD"],
)


def copy_df(cur, df, table, columns):
    """DataFrame'i COPY ile hızlıca tabloya yazar."""
    buf = io.StringIO()
    df.to_csv(buf, index=False, header=False)
    buf.seek(0)
    sql = f"COPY {table} ({', '.join(columns)}) FROM STDIN WITH (FORMAT csv)"
    with cur.copy(sql) as copy:
        copy.write(buf.read())
    print(f"{table}: {len(df)} satır yüklendi")


# --- Dosyaları oku ---
users = pd.read_csv(
    DATA / "users.dat", sep="::", engine="python",
    names=["user_id", "gender", "age", "occupation", "zip_code"],
)
movies = pd.read_csv(
    DATA / "movies.dat", sep="::", engine="python",
    names=["movie_id", "title", "genres"], encoding="latin-1",
)
ratings = pd.read_csv(
    DATA / "ratings.dat", sep="::", engine="python",
    names=["user_id", "movie_id", "rating", "timestamp"],
)

# --- Dönüşümler ---
movies["release_year"] = (
    movies["title"].str.extract(r"\((\d{4})\)\s*$")[0].astype("Int64")
)
ratings["rated_at"] = pd.to_datetime(ratings["timestamp"], unit="s")

# Türleri normalize et: "Action|Comedy" -> iki satır
mg = movies[["movie_id", "genres"]].copy()
mg["genre"] = mg["genres"].str.split("|")
mg = mg.explode("genre")
genre_names = sorted(mg["genre"].unique())
genres = pd.DataFrame({"genre_id": range(1, len(genre_names) + 1), "name": genre_names})
movie_genres = mg.merge(genres, left_on="genre", right_on="name")[["movie_id", "genre_id"]]

# --- Veritabanına yaz ---
with psycopg.connect(**CONN) as conn:
    with conn.cursor() as cur:
        cur.execute(
            "TRUNCATE ratings, movie_genres, genres, movies, users, "
            "recommendations, model_runs RESTART IDENTITY CASCADE"
        )
        copy_df(cur, users, "users",
                ["user_id", "gender", "age", "occupation", "zip_code"])
        copy_df(cur, movies[["movie_id", "title", "release_year"]], "movies",
                ["movie_id", "title", "release_year"])
        copy_df(cur, genres, "genres", ["genre_id", "name"])
        copy_df(cur, movie_genres, "movie_genres", ["movie_id", "genre_id"])
        copy_df(cur, ratings[["user_id", "movie_id", "rating", "rated_at"]], "ratings",
                ["user_id", "movie_id", "rating", "rated_at"])
    conn.commit()

print("Aktarım tamamlandı.")