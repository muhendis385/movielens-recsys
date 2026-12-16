-- =====================================================================
-- JSONB deneyi: tür bilgisi normalize tablolarda mı, JSONB dizisinde mi?
-- Ön koşul: schema.sql, import_data.py ve indexes.sql çalıştırılmış olmalı.
-- =====================================================================

-- ---------- Tablo ve indeks ----------
DROP TABLE IF EXISTS movies_doc;

-- Her film için türleri tek bir JSONB dizisi olarak tutan tablo
CREATE TABLE movies_doc AS
SELECT
    m.movie_id,
    m.title,
    (SELECT jsonb_agg(g.name ORDER BY g.name)
       FROM movie_genres mg
       JOIN genres g USING (genre_id)
      WHERE mg.movie_id = m.movie_id) AS genres
FROM movies m;

ALTER TABLE movies_doc ADD PRIMARY KEY (movie_id);
CREATE INDEX idx_movies_doc_genres ON movies_doc USING GIN (genres);
ANALYZE movies_doc;

-- Satır sayısı: 3883 olmalı
SELECT COUNT(*) AS movies_doc_satir FROM movies_doc;

-- ---------- Q1: Komedi filmleri ----------
-- (a) normalize
SELECT m.title
FROM movies m
JOIN movie_genres mg USING (movie_id)
JOIN genres g USING (genre_id)
WHERE g.name = 'Comedy';

-- (b) JSONB
SELECT title
FROM movies_doc
WHERE genres @> '["Comedy"]';

-- ---------- Q2: Hem Comedy hem Drama olan filmler ----------
-- (a) normalize
SELECT m.title
FROM movies m
JOIN movie_genres mg USING (movie_id)
JOIN genres g USING (genre_id)
WHERE g.name IN ('Comedy', 'Drama')
GROUP BY m.movie_id, m.title
HAVING COUNT(DISTINCT g.name) = 2;

-- (b) JSONB
SELECT title
FROM movies_doc
WHERE genres @> '["Comedy","Drama"]';

-- ---------- Q3: Tür bazında ortalama puan (ağır sorgu) ----------
-- (a) normalize
SELECT g.name, ROUND(AVG(r.rating), 3) AS ort, COUNT(*) AS n
FROM ratings r
JOIN movie_genres mg USING (movie_id)
JOIN genres g USING (genre_id)
GROUP BY g.name
ORDER BY n DESC;

-- (b) JSONB
SELECT t.name, ROUND(AVG(r.rating), 3) AS ort, COUNT(*) AS n
FROM ratings r
JOIN movies_doc d USING (movie_id)
CROSS JOIN LATERAL jsonb_array_elements_text(d.genres) AS t(name)
GROUP BY t.name
ORDER BY n DESC;

-- ---------- Q4: Tek filmin adı ve tüm türleri (Toy Story: movie_id 2858 örnek) ----------
-- (a) normalize
SELECT m.title, string_agg(g.name, ', ' ORDER BY g.name) AS turler
FROM movies m
JOIN movie_genres mg USING (movie_id)
JOIN genres g USING (genre_id)
WHERE m.movie_id = 2858
GROUP BY m.title;

-- (b) JSONB
SELECT title, genres
FROM movies_doc
WHERE movie_id = 2858;

-- ---------- Disk boyutları (bayt) ----------
SELECT 'movie_genres' AS tablo, pg_total_relation_size('movie_genres') AS bayt
UNION ALL SELECT 'genres', pg_total_relation_size('genres')
UNION ALL SELECT 'movies_doc', pg_total_relation_size('movies_doc');