'''!!! Geçici (test, keşif ve kontrol amaçlı)!!! '''
'''!!! Geçici (test, keşif ve kontrol amaçlı)!!! '''
'''!!! Geçici (test, keşif ve kontrol amaçlı)!!! '''

import pandas as pd
BASE = "data/ml-1m/"

ratings = pd.read_csv(
    BASE + "ratings.dat", sep="::", engine="python",
    names=["user_id", "movie_id", "rating", "timestamp"],
)
movies = pd.read_csv(
    BASE + "movies.dat", sep="::", engine="python",
    names=["movie_id", "title", "genres"], encoding="latin-1",
)
users = pd.read_csv(
    BASE + "users.dat", sep="::", engine="python",
    names=["user_id", "gender", "age", "occupation", "zip_code"],
)

n_users = ratings["user_id"].nunique()
n_movies = ratings["movie_id"].nunique()
n_ratings = len(ratings)

print("Toplam puan sayısı:", n_ratings)
print("Puan veren kullanıcı sayısı:", n_users)
print("Puanlanan film sayısı:", n_movies)
print("movies.dat içindeki toplam film:", len(movies))

print("\nPuan dağılımı:")
print(ratings["rating"].value_counts().sort_index())

per_user = ratings.groupby("user_id").size()
per_movie = ratings.groupby("movie_id").size()
print("\nKullanıcı başına puan sayısı (min / ortalama / medyan / max):",
      per_user.min(), "/", round(per_user.mean(), 1), "/", per_user.median(), "/", per_user.max())
print("Film başına puan sayısı (min / ortalama / medyan / max):",
      per_movie.min(), "/", round(per_movie.mean(), 1), "/", per_movie.median(), "/", per_movie.max())

sparsity = 1 - n_ratings / (n_users * n_movies)
print("\nSeyreklik oranı:", round(sparsity * 100, 2), "%")

print("\nEksik veri (ratings):")
print(ratings.isna().sum())
print("Eksik veri (movies):")
print(movies.isna().sum())

ts = pd.to_datetime(ratings["timestamp"], unit="s")
print("\nZaman aralığı:", ts.min(), "->", ts.max())
print("Beğenilen (puan >= 4) etkileşim oranı:",
      round((ratings["rating"] >= 4).mean() * 100, 1), "%")