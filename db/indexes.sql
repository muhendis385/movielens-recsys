CREATE INDEX idx_ratings_movie     ON ratings (movie_id);
CREATE INDEX idx_ratings_rated_at  ON ratings (rated_at);
CREATE INDEX idx_movie_genres_genre ON movie_genres (genre_id);
ANALYZE;