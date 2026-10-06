-- S1: Bir kullanıcının tüm puanları
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM ratings WHERE user_id = 1;

-- S2: Bir filmin tüm puanları (film 2858 en çok puanlanan filmdir)
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM ratings WHERE movie_id = 2858;

-- S3: Belirli bir tarih aralığındaki puanlar
EXPLAIN (ANALYZE, BUFFERS) SELECT COUNT(*) FROM ratings
WHERE rated_at >= '2000-11-01' AND rated_at < '2000-12-01';

-- S4: En çok puanlanan 10 film (popülerlik baseline'ı)
EXPLAIN (ANALYZE, BUFFERS)
SELECT m.title, COUNT(*) AS n, ROUND(AVG(r.rating), 2) AS avg_rating
FROM ratings r JOIN movies m USING (movie_id)
GROUP BY m.movie_id, m.title ORDER BY n DESC LIMIT 10;

-- S5: Komedi filmleri (tür filtresi)
EXPLAIN (ANALYZE, BUFFERS)
SELECT m.title FROM movies m
JOIN movie_genres mg USING (movie_id)
JOIN genres g USING (genre_id)
WHERE g.name = 'Comedy';