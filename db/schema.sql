DROP TABLE IF EXISTS recommendations, model_runs, movie_genres, genres, ratings, movies, user CASCADE;

CREATE TABLE users (
    user_id     INTEGER PRIMARY KEY,
    gender      CHAR(1) NOT NULL CHECK (gender IN ('M', 'F')),
    age         SMALLINT NOT NULL,
    occupation  SMALLINT NOT NULL,
    zip_code    VARCHAR(10) NOT NULL
);

CREATE TABLE movies (
    movie_id      INTEGER PRIMARY KEY,
    title         TEXT NOT NULL,
    release_year  SMALLINT
);

CREATE TABLE genres (
    genre_id  INTEGER PRIMARY KEY,
    name      VARCHAR(30) NOT NULL UNIQUE
);

CREATE TABLE movie_genres (
    movie_id  INTEGER NOT NULL REFERENCES movies(movie_id),
    genre_id  INTEGER NOT NULL REFERENCES genres(genre_id),
    PRIMARY KEY (movie_id, genre_id)
);

CREATE TABLE ratings (
    user_id   INTEGER NOT NULL REFERENCES users(user_id),
    movie_id  INTEGER NOT NULL REFERENCES movies(movie_id),
    rating    SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    rated_at  TIMESTAMP NOT NULL,
    PRIMARY KEY (user_id, movie_id)
);

CREATE TABLE model_runs (
    run_id          SERIAL PRIMARY KEY,
    algorithm       VARCHAR(50) NOT NULL,
    params          JSONB,
    k               SMALLINT NOT NULL,
    precision_at_k  NUMERIC(6,4),
    recall_at_k     NUMERIC(6,4),
    f1_at_k         NUMERIC(6,4),
    ndcg_at_k       NUMERIC(6,4),
    train_time_sec  NUMERIC(10,3),
    created_at      TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE recommendations (
    run_id    INTEGER NOT NULL REFERENCES model_runs(run_id) ON DELETE CASCADE,
    user_id   INTEGER NOT NULL REFERENCES users(user_id),
    movie_id  INTEGER NOT NULL REFERENCES movies(movie_id),
    rank      SMALLINT NOT NULL,
    score     DOUBLE PRECISION NOT NULL,
    PRIMARY KEY (run_id, user_id, movie_id),
    UNIQUE (run_id, user_id, rank)
);