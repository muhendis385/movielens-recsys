// =========================================
// YAPILANDIRMA SABİTLERİ
// =========================================
const API_BASE_URL = "http://127.0.0.1:8000";
const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_IMG_BASE = "https://image.tmdb.org/t/p/w342";

// 'ey...' ile başlayan v4 Read Access Token değerini buraya yapıştır:
const TMDB_READ_TOKEN = "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiI0NDZiYjU0NTEzZGYzZWUwYmI4ZTIzMGJhODNlMjIzNyIsIm5iZiI6MTc5NTExNjI4OS41MzYsInN1YiI6IjZhZmY0ZDAxYjM5MDRjYzY0YTgxZGVjZSIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.hFlrrF_ggnwuUHIcj-GNX923eATmUbd66ujSy3XMchI";

// Aynı film için tekrar TMDB isteği atmamak adına bellek içi önbellek
const posterCache = new Map();

/**
 * MovieLens başlığını temizler ve yılı ayıklar.
 * Örn: "Matrix, The (1999)" -> { cleanTitle: "The Matrix", year: "1999" }
 */
export function parseMovieLensTitle(rawTitle) {
    let title = rawTitle.trim();
    let year = null;

    // Sondaki (YYYY) ifadesini yakala
    const yearMatch = title.match(/\((\d{4})\)$/);
    if (yearMatch) {
        year = yearMatch[1];
        title = title.replace(/\(\d{4}\)$/, "").trim();
    }

    // MovieLens'e özgü ", The", ", A", ", An" devrik eklerini başa al
    const articleMatch = title.match(/^(.*),\s*(The|A|An)$/i);
    if (articleMatch) {
        title = `${articleMatch[2]} ${articleMatch[1]}`.trim();
    }

    return { cleanTitle: title, year };
}

/**
 * TMDB üzerinden film posteri URL'si getirir (Önbellekli).
 */
export async function fetchPosterUrl(movieId, rawTitle) {
    if (posterCache.has(movieId)) {
        return posterCache.get(movieId);
    }

    // Token henüz girilmemişse ağ isteği atmadan null dön
    if (!TMDB_READ_TOKEN || TMDB_READ_TOKEN.startsWith("BURAYA")) {
        return null;
    }

    const { cleanTitle, year } = parseMovieLensTitle(rawTitle);
    const params = new URLSearchParams({
        query: cleanTitle,
        include_adult: "false",
    });
    if (year) {
        params.append("year", year);
    }

    try {
        const res = await fetch(`${TMDB_BASE_URL}/search/movie?${params.toString()}`, {
            headers: {
                Authorization: `Bearer ${TMDB_READ_TOKEN}`,
                Accept: "application/json",
            },
        });

        if (!res.ok) return null;

        const data = await res.json();
        const firstHit = data.results && data.results[0];
        const posterUrl = firstHit && firstHit.poster_path
            ? `${TMDB_IMG_BASE}${firstHit.poster_path}`
            : null;

        posterCache.set(movieId, posterUrl);
        return posterUrl;
    } catch {
        // TMDB hatası ana akışı bozmamalı, sessizce fallback'e düş
        return null;
    }
}

/**
 * FastAPI backend istekleri için ortak sarmalayıcı.
 * Yanıt verisiyle birlikte X-Process-Time-ms süresini de döner.
 */
async function fetchFromBackend(endpoint) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`);
    const processTimeMs = response.headers.get("X-Process-Time-ms");

    if (!response.ok) {
        let errorMsg = `HTTP ${response.status} hatası`;
        try {
            const errBody = await response.json();
            if (errBody.detail) errorMsg = errBody.detail;
        } catch {
            // JSON parse edilemezse varsayılan mesaj kalır
        }
        throw new Error(errorMsg);
    }

    const data = await response.json();
    return { data, processTimeMs };
}

export const getHealth = () => fetchFromBackend("/health");
export const getModels = () => fetchFromBackend("/models");
export const getMetrics = () => fetchFromBackend("/metrics");
export const getRecommendations = (userId, model) =>
    fetchFromBackend(`/recommendations/${userId}?model=${encodeURIComponent(model)}`);
export const getUserLiked = (userId, limit = 10) =>
    fetchFromBackend(`/users/${userId}/liked?limit=${limit}`);