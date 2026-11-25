// =========================================
// 1. YAPILANDIRMA, API FALLBACK & TMDB TOKEN
// =========================================
const FALLBACK_API_BASE_URL = "http://127.0.0.1:8000";
const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_IMG_BASE = "https://image.tmdb.org/t/p/w342";

// İsteğe bağlı sabit token:
const DEFAULT_TMDB_TOKEN = "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiI0NDZiYjU0NTEzZGYzZWUwYmI4ZTIzMGJhODNlMjIzNyIsIm5iZiI6MTc5NTExNjI4OS41MzYsInN1YiI6IjZhZmY0ZDAxYjM5MDRjYzY0YTgxZGVjZSIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.hFlrrF_ggnwuUHIcj-GNX923eATmUbd66ujSy3XMchI";

let resolvedApiBaseUrl = null;

function getCandidateApiUrls() {
    const candidates = [];
    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
        candidates.push(window.location.origin);
        if (window.location.hostname === "localhost") {
            candidates.push("http://127.0.0.1:8000");
        }
    }
    if (!candidates.includes(FALLBACK_API_BASE_URL)) {
        candidates.push(FALLBACK_API_BASE_URL);
    }
    return candidates;
}

async function resolveApiBaseUrl(forceRefresh = false) {
    if (resolvedApiBaseUrl && !forceRefresh) {
        return resolvedApiBaseUrl;
    }

    const candidates = getCandidateApiUrls();
    for (const baseUrl of candidates) {
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 1400);
            const res = await fetch(`${baseUrl}/health`, { signal: controller.signal });
            clearTimeout(timer);
            if (res.ok) {
                resolvedApiBaseUrl = baseUrl;
                return resolvedApiBaseUrl;
            }
        } catch {
            // Sıradaki adaya geç
        }
    }

    resolvedApiBaseUrl = FALLBACK_API_BASE_URL;
    return resolvedApiBaseUrl;
}

function getActiveTmdbToken() {
    const saved = localStorage.getItem("tmdb_v4_token");
    if (saved && saved.trim().startsWith("ey")) return saved.trim();
    return DEFAULT_TMDB_TOKEN;
}

function refreshTokenIndicator() {
    const token = getActiveTmdbToken();
    const dot = document.getElementById("token-dot");
    dot.classList.toggle("active", Boolean(token && token.startsWith("ey")));
}

const posterCache = new Map();

// =========================================
// 2. VERİ & API KATMANI
// =========================================
function parsePositiveIntId(value) {
    if (typeof value === "number") {
        return Number.isInteger(value) && value > 0 ? value : null;
    }
    const str = String(value ?? "").trim();
    if (!/^\d+$/.test(str)) return null;
    const num = Number.parseInt(str, 10);
    return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function parseMovieLensTitle(rawTitle) {
    const safeRaw = String(rawTitle || "").trim();
    let title = safeRaw;
    let year = null;

    const yearMatch = title.match(/\((\d{4})\)$/);
    if (yearMatch) {
        year = yearMatch[1];
        title = title.replace(/\(\d{4}\)$/, "").trim();
    }

    title = title.replace(/\s*\([^)]*\)\s*/g, " ").trim();

    const articleMatch = title.match(/^(.*),\s*(The|A|An)$/i);
    if (articleMatch) {
        title = `${articleMatch[2]} ${articleMatch[1]}`.trim();
    }

    return { cleanTitle: title || safeRaw, year };
}

function getFallbackGradient(title) {
    let hash = 0;
    for (let i = 0; i < title.length; i++) {
        hash = title.charCodeAt(i) + ((hash << 5) - hash);
    }
    const palettes = [
        "linear-gradient(155deg, #1e293b 0%, #0f172a 100%)",
        "linear-gradient(155deg, #1e1b4b 0%, #0f172a 100%)",
        "linear-gradient(155deg, #27272a 0%, #09090b 100%)",
        "linear-gradient(155deg, #172554 0%, #090d16 100%)",
        "linear-gradient(155deg, #291d18 0%, #0c0a09 100%)"
    ];
    return palettes[Math.abs(hash) % palettes.length];
}

const DB_GENRE_LABELS = {
    "Action": "Aksiyon",
    "Adventure": "Macera",
    "Animation": "Animasyon",
    "Children's": "Çocuk",
    "Comedy": "Komedi",
    "Crime": "Suç",
    "Documentary": "Belgesel",
    "Drama": "Dram",
    "Fantasy": "Fantastik",
    "Film-Noir": "Kara Film",
    "Horror": "Korku",
    "Musical": "Müzikal",
    "Mystery": "Gizem",
    "Romance": "Romantik",
    "Sci-Fi": "Bilim Kurgu",
    "Thriller": "Gerilim",
    "War": "Savaş",
    "Western": "Western"
};

function formatGenres(genres, maxCount = 2) {
    if (!Array.isArray(genres) || genres.length === 0) return "";
    return genres
        .map((g) => DB_GENRE_LABELS[String(g).trim()] || String(g).trim())
        .filter(Boolean)
        .slice(0, maxCount)
        .join(", ");
}

function formatRatedDate(ratedAt) {
    if (!ratedAt) return "";
    const date = typeof ratedAt === "number"
        ? new Date(ratedAt * 1000)
        : new Date(ratedAt);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("tr-TR", { year: "numeric", month: "short" });
}

function formatErrorMessage(err) {
    if (!err) return "Bilinmeyen bir hata oluştu.";

    const raw = err instanceof Error ? err.message : err;

    if (typeof raw === "string") {
        if (raw === "[object Object]") {
            return "Sunucudan yapılandırılmış bir hata nesnesi döndü (detay konsolda).";
        }
        return raw;
    }

    if (Array.isArray(raw)) {
        return raw
            .map((item) =>
                typeof item === "string"
                    ? item
                    : item?.msg || JSON.stringify(item)
            )
            .join(" | ");
    }

    if (typeof raw === "object") {
        if (raw.detail) return formatErrorMessage(raw.detail);
        if (raw.message) return String(raw.message);
        try {
            return JSON.stringify(raw);
        } catch {
            return "Hata detayı okunamadı.";
        }
    }

    return String(raw);
}

async function fetchPosterUrl(movieId, rawTitle) {
    if (posterCache.has(movieId)) {
        return posterCache.get(movieId);
    }

    const token = getActiveTmdbToken();
    if (!token || token.startsWith("BURAYA")) {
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
                Authorization: `Bearer ${token}`,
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
        return null;
    }
}

async function fetchFromBackend(endpoint) {
    let baseUrl = await resolveApiBaseUrl();
    let response;
    try {
        response = await fetch(`${baseUrl}${endpoint}`);
    } catch {
        // Önbelleğe alınan origin kapanmışsa fallback'e düşerek bir kez daha dene
        resolvedApiBaseUrl = null;
        baseUrl = await resolveApiBaseUrl(true);
        response = await fetch(`${baseUrl}${endpoint}`);
    }

    const processTimeMs = response.headers.get("X-Process-Time-ms");

    if (!response.ok) {
        let errorMsg = `HTTP ${response.status} hatası`;
        try {
            const errBody = await response.json();
            if (errBody && errBody.detail !== undefined) {
                errorMsg = formatErrorMessage(errBody.detail);
            }
        } catch {
            // Varsayılan hata mesajı korunur
        }
        throw new Error(errorMsg);
    }

    const data = await response.json();
    return { data, processTimeMs };
}

const api = {
    getHealth: () => fetchFromBackend("/health"),
    getModels: () => fetchFromBackend("/models"),
    getMetrics: () => fetchFromBackend("/metrics"),
    getRecommendations: (userId, model) => {
        const safeId = parsePositiveIntId(userId);
        if (!safeId) {
            return Promise.reject(new Error("Geçersiz Kullanıcı ID."));
        }
        return fetchFromBackend(`/recommendations/${safeId}?model=${encodeURIComponent(model)}`);
    },
    getUserLiked: (userId, limit = 10) => {
        const safeId = parsePositiveIntId(userId);
        if (!safeId) {
            return Promise.reject(new Error("Geçersiz Kullanıcı ID."));
        }
        return fetchFromBackend(`/users/${safeId}/liked?limit=${limit}`);
    },
};

// =========================================
// 3. DOM REFERANSLARI & DURUM (STATE)
// =========================================
const els = {
    queryForm: document.getElementById("query-form"),
    userIdInput: document.getElementById("user-id-input"),
    modelSelect: document.getElementById("model-select"),
    fetchBtn: document.getElementById("fetch-btn"),
    fetchBtnLabel: document.getElementById("fetch-btn-label"),
    healthBadge: document.getElementById("health-badge"),
    healthText: document.getElementById("health-text"),
    latencyBadge: document.getElementById("latency-badge"),
    statusBanner: document.getElementById("status-banner"),
    activeRunInfo: document.getElementById("active-run-info"),
    avgRatingBadge: document.getElementById("avg-rating-badge"),
    recommendationsGrid: document.getElementById("recommendations-grid"),
    likedList: document.getElementById("liked-list"),
    kpiSummary: document.getElementById("kpi-summary"),
    metricsTbody: document.getElementById("metrics-tbody"),
    tabBtns: document.querySelectorAll(".tab-btn"),
    views: document.querySelectorAll(".view"),
    toggleTokenBtn: document.getElementById("toggle-token-btn"),
    tokenDrawer: document.getElementById("token-drawer"),
    tmdbTokenInput: document.getElementById("tmdb-token-input"),
    saveTokenBtn: document.getElementById("save-token-btn"),
    quickUserBtns: document.querySelectorAll(".quick-user-btn"),
    randomUserBtn: document.getElementById("random-user-btn"),
};

const state = {
    currentUserId: null,
    metricsCache: null,
};

// =========================================
// 4. GÜVENLİ DOM YARDIMCILARI (NO innerHTML)
// =========================================
function createEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
}

function createSvgAlertIcon() {
    const svgNs = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNs, "svg");
    svg.setAttribute("width", "16");
    svg.setAttribute("height", "16");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2.2");

    const circle = document.createElementNS(svgNs, "circle");
    circle.setAttribute("cx", "12");
    circle.setAttribute("cy", "12");
    circle.setAttribute("r", "10");

    const line1 = document.createElementNS(svgNs, "line");
    line1.setAttribute("x1", "12");
    line1.setAttribute("y1", "8");
    line1.setAttribute("x2", "12");
    line1.setAttribute("y2", "12");

    const line2 = document.createElementNS(svgNs, "line");
    line2.setAttribute("x1", "12");
    line2.setAttribute("y1", "16");
    line2.setAttribute("x2", "12.01");
    line2.setAttribute("y2", "16");

    svg.append(circle, line1, line2);
    return svg;
}

function createSearchEmptyIcon() {
    const svgNs = "http://www.w3.org/2000/svg";
    const iconBox = createEl("div", "empty-icon");
    const svg = document.createElementNS(svgNs, "svg");
    svg.setAttribute("width", "22");
    svg.setAttribute("height", "22");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");

    const circle = document.createElementNS(svgNs, "circle");
    circle.setAttribute("cx", "11");
    circle.setAttribute("cy", "11");
    circle.setAttribute("r", "8");

    const line = document.createElementNS(svgNs, "line");
    line.setAttribute("x1", "21");
    line.setAttribute("y1", "21");
    line.setAttribute("x2", "16.65");
    line.setAttribute("y2", "16.65");

    svg.append(circle, line);
    iconBox.appendChild(svg);
    return iconBox;
}

function buildEmptyStateNode(message, { withIcon = false, compact = false, prefixText = null, strongText = null, suffixText = null } = {}) {
    const box = createEl("div", compact ? "empty-state compact" : "empty-state");
    if (withIcon) {
        box.appendChild(createSearchEmptyIcon());
    }
    const p = createEl("p");
    if (prefixText || strongText || suffixText) {
        if (prefixText) p.appendChild(document.createTextNode(prefixText));
        if (strongText) p.appendChild(createEl("strong", null, strongText));
        if (suffixText) p.appendChild(document.createTextNode(suffixText));
    } else {
        p.textContent = message;
    }
    box.appendChild(p);
    return box;
}

function showBanner(message) {
    const text = formatErrorMessage(message);
    console.warn("Arayüz bildirimi:", message);
    const span = createEl("span", null, text);
    els.statusBanner.replaceChildren(createSvgAlertIcon(), span);
    els.statusBanner.classList.remove("hidden");
}

function hideBanner() {
    els.statusBanner.replaceChildren();
    els.statusBanner.classList.add("hidden");
}

function updateLatency(ms) {
    if (ms) {
        els.latencyBadge.textContent = `${ms} ms`;
    }
}

function setLoading(isLoading) {
    els.fetchBtn.disabled = isLoading;
    els.fetchBtnLabel.textContent = isLoading ? "Hesaplanıyor..." : "Analiz Et";
}

function switchTab(targetId) {
    closeDriverInfo();

    els.tabBtns.forEach((b) => {
        b.classList.toggle("active", b.dataset.target === targetId);
    });

    els.views.forEach((view) => {
        const isMatch = view.id === targetId;
        view.classList.toggle("hidden", !isMatch);
        view.classList.toggle("active", isMatch);
    });

    if (targetId === "metrics-view") {
        loadMetricsTable();
    }
}

function renderInitialEmptyStates() {
    els.recommendationsGrid.replaceChildren(
        buildEmptyStateNode(null, {
            withIcon: true,
            prefixText: "Model tahminlerini ve poster kürasyonunu başlatmak için yukarıdan bir ",
            strongText: "Kullanıcı ID",
            suffixText: " seçin."
        })
    );

    const li = createEl("li");
    li.appendChild(
        buildEmptyStateNode("Kullanıcı seçildiğinde geçmiş yüksek puanlı filmleri burada listelenir.", {
            compact: true
        })
    );
    els.likedList.replaceChildren(li);
}

function renderSkeletonCards(count = 10) {
    const cards = Array.from({ length: count }, () => {
        const card = createEl("div", "skeleton-card");
        const poster = createEl("div", "skeleton-poster");
        const lines = createEl("div", "skeleton-lines");
        lines.append(
            createEl("div", "skeleton-line w-82"),
            createEl("div", "skeleton-line w-48")
        );
        card.append(poster, lines);
        return card;
    });
    els.recommendationsGrid.replaceChildren(...cards);
}

// =========================================
// 5. BAŞLANGIÇ & RENDERING
// =========================================
async function initHealthCheck() {
    try {
        const { processTimeMs } = await api.getHealth();
        els.healthText.textContent = "API Aktif";
        els.healthBadge.className = "telemetry-pill ok";
        updateLatency(processTimeMs);
    } catch {
        els.healthText.textContent = "API Kapalı";
        els.healthBadge.className = "telemetry-pill error";
    }
}

async function initModelsDropdown() {
    try {
        const { data: models } = await api.getModels();
        if (!Array.isArray(models) || models.length === 0) return;

        const uniqueAlgorithms = [...new Set(models.map((m) => m.algorithm))];
        const options = uniqueAlgorithms.map((algo) => {
            const opt = createEl("option", null, algo);
            opt.value = algo;
            if (algo === "item_knn_50") opt.selected = true;
            return opt;
        });
        els.modelSelect.replaceChildren(...options);
    } catch (err) {
        const fallbackOpt = createEl("option", null, "item_knn_50");
        fallbackOpt.value = "item_knn_50";
        els.modelSelect.replaceChildren(fallbackOpt);
        console.warn("Modeller çekilemedi:", err.message);
    }
}

function buildPosterContent(posterUrl, cleanTitle, movieId) {
    if (posterUrl) {
        const img = document.createElement("img");
        img.src = posterUrl;
        img.alt = cleanTitle;
        img.loading = "lazy";
        return img;
    }

    const fallback = createEl("div", "poster-fallback");
    fallback.style.background = getFallbackGradient(cleanTitle);
    fallback.append(
        createEl("span", "fallback-tag", `MovieLens #${movieId}`),
        createEl("span", "fallback-title", cleanTitle)
    );
    return fallback;
}

async function renderRecommendations(recPayload) {
    const { recommendations = [], model, run_id } = recPayload;
    els.activeRunInfo.textContent = `${model} · run #${run_id}`;
    els.activeRunInfo.classList.remove("hidden");

    const posterUrls = await Promise.all(
        recommendations.map((item) => fetchPosterUrl(item.movie_id, item.title))
    );

    const maxScore = Math.max(...recommendations.map((r) => Number(r.score) || 0), 0.0001);

    const cards = recommendations.map((item, index) => {
        const posterUrl = posterUrls[index];
        const { cleanTitle, year } = parseMovieLensTitle(item.title);
        const rankNum = Number(item.rank) || (index + 1);
        const scoreNum = Number(item.score) || 0;
        const isTopThree = rankNum <= 3;
        const rankFormatted = String(rankNum).padStart(2, "0");
        const affinityPct = Math.max(14, Math.min(100, (scoreNum / maxScore) * 100));

        const genreText = formatGenres(item.genres, 2);

        const card = createEl("article", `movie-card ${isTopThree ? "top-rank" : ""}`);

        const posterWrapper = createEl("div", "poster-wrapper");
        const rankBadge = createEl("span", `rank-badge ${isTopThree ? "gold" : ""}`, `#${rankFormatted}`);
        posterWrapper.append(rankBadge, buildPosterContent(posterUrl, cleanTitle, item.movie_id));

        const cardBody = createEl("div", "card-body");
        const infoBlock = createEl("div");
        const titleEl = createEl("h3", "movie-title", cleanTitle);
        titleEl.title = String(item.title || cleanTitle);

        const metaEl = createEl("div", "movie-meta");
        metaEl.append(createEl("span", null, year || "N/A"));
        if (genreText) {
            metaEl.append(
                createEl("span", null, "•"),
                createEl("span", "genre-tag", genreText)
            );
        }
        metaEl.append(
            createEl("span", null, "•"),
            createEl("span", null, `ID ${item.movie_id}`)
        );
        infoBlock.append(titleEl, metaEl);

        const scoreSection = createEl("div", "score-section");
        const scoreRow = createEl("div", "score-row");
        scoreRow.append(
            createEl("span", "score-label", "Tahmin Skoru"),
            createEl("span", "score-value", scoreNum.toFixed(4))
        );

        const track = createEl("div", "affinity-track");
        const fill = createEl("div", "affinity-fill");
        fill.style.width = `${affinityPct.toFixed(1)}%`;
        track.appendChild(fill);

        scoreSection.append(scoreRow, track);
        cardBody.append(infoBlock, scoreSection);
        card.append(posterWrapper, cardBody);
        return card;
    });

    els.recommendationsGrid.replaceChildren(...cards);
}

async function renderLikedMovies(likedPayload) {
    const { liked = [] } = likedPayload;

    if (!Array.isArray(liked) || liked.length === 0) {
        els.avgRatingBadge.classList.add("hidden");
        const li = createEl("li");
        li.appendChild(
            buildEmptyStateNode("Bu kullanıcının yüksek puanlı filmi bulunamadı.", { compact: true })
        );
        els.likedList.replaceChildren(li);
        return;
    }

    const avgScore = liked.reduce((acc, cur) => acc + Number(cur.rating || 0), 0) / liked.length;
    els.avgRatingBadge.textContent = `Ort. ★ ${avgScore.toFixed(1)}`;
    els.avgRatingBadge.classList.remove("hidden");

    const posterUrls = await Promise.all(
        liked.map((item) => fetchPosterUrl(item.movie_id, item.title))
    );

    const items = liked.map((item, index) => {
        const posterUrl = posterUrls[index];
        const { cleanTitle, year } = parseMovieLensTitle(item.title);
        const ratedDateStr = formatRatedDate(item.rated_at);
        const ratingNum = Number(item.rating || 0);

        const li = createEl("li", "liked-item");

        let thumbNode;
        if (posterUrl) {
            const img = document.createElement("img");
            img.className = "liked-thumb";
            img.src = posterUrl;
            img.alt = cleanTitle;
            img.loading = "lazy";
            thumbNode = img;
        } else {
            thumbNode = createEl("div", "liked-thumb", `#${item.movie_id}`);
        }

        const info = createEl("div", "liked-info");
        const titleEl = createEl("div", "liked-title", cleanTitle);
        titleEl.title = String(item.title || cleanTitle);

        // 1. Satır: Film yılı + Puanlama tarihi (sol) | Yıldız puanı (sağ)
        const metaRow = createEl("div", "liked-meta-row");
        const datesSpan = createEl("span", "liked-dates");

        const releaseYearText = year || "Yıl yok";
        datesSpan.append(createEl("span", null, releaseYearText));

        if (ratedDateStr) {
            datesSpan.append(
                createEl("span", null, "·"),
                createEl("span", null, `Oylama Tarihi: ${ratedDateStr}`)
            );
        }
        datesSpan.title = `Yapım: ${releaseYearText}${ratedDateStr ? ` | Puanlanma: ${ratedDateStr}` : ""}`;

        metaRow.append(
            datesSpan,
            createEl("span", "rating-pill", `★ ${ratingNum.toFixed(1)}`)
        );

        info.append(titleEl, metaRow);

        // 2. Satır: Tür etiketleri
        const rawGenres = Array.isArray(item.genres) ? item.genres : [];
        const formattedGenreList = rawGenres
            .map((g) => DB_GENRE_LABELS[String(g).trim()] || String(g).trim())
            .filter(Boolean)
            .slice(0, 3);

        if (formattedGenreList.length > 0) {
            const genresRow = createEl("div", "liked-genres-row");
            formattedGenreList.forEach((genreLabel) => {
                genresRow.appendChild(createEl("span", "liked-genre-chip", genreLabel));
            });
            info.appendChild(genresRow);
        }

        li.append(thumbNode, info);
        return li;
    });

    els.likedList.replaceChildren(...items);
}

async function loadUserDashboard(rawUserId, model) {
    const userId = parsePositiveIntId(rawUserId);
    if (!userId) {
        showBanner("Geçerli bir Kullanıcı ID girin.");
        return;
    }

    const activeModel = String(model || els.modelSelect.value || "item_knn_50").trim();

    if (document.getElementById("metrics-view")?.classList.contains("active")) {
        switchTab("dashboard-view");
    }

    hideBanner();
    setLoading(true);
    renderSkeletonCards(10);

    const loadingLi = createEl("li");
    loadingLi.appendChild(
        buildEmptyStateNode("Kullanıcı geçmişi yükleniyor...", { compact: true })
    );
    els.likedList.replaceChildren(loadingLi);

    try {
        const [recSettled, likedSettled] = await Promise.allSettled([
            api.getRecommendations(userId, activeModel),
            api.getUserLiked(userId, 10),
        ]);

        state.currentUserId = userId;
        els.userIdInput.value = String(userId);

        const latency =
            (recSettled.status === "fulfilled" && recSettled.value.processTimeMs) ||
            (likedSettled.status === "fulfilled" && likedSettled.value.processTimeMs) ||
            null;
        updateLatency(latency);

        const renderTasks = [];

        if (recSettled.status === "fulfilled") {
            renderTasks.push(renderRecommendations(recSettled.value.data));
        } else {
            els.activeRunInfo.classList.add("hidden");
            els.recommendationsGrid.replaceChildren(
                buildEmptyStateNode(formatErrorMessage(recSettled.reason))
            );
        }

        if (likedSettled.status === "fulfilled") {
            renderTasks.push(renderLikedMovies(likedSettled.value.data));
        } else {
            els.avgRatingBadge.classList.add("hidden");
            const li = createEl("li");
            li.appendChild(
                buildEmptyStateNode(formatErrorMessage(likedSettled.reason), { compact: true })
            );
            els.likedList.replaceChildren(li);
        }

        await Promise.all(renderTasks);

        if (recSettled.status === "rejected" && likedSettled.status === "rejected") {
            showBanner(recSettled.reason);
        }

        if (state.metricsCache) {
            renderMetricsView(state.metricsCache);
        }
    } catch (err) {
        showBanner(err);
    } finally {
        setLoading(false);
    }
}

// =========================================
// 6. METRİKLER & KPI RENDERING
// =========================================
function createKpiCard(label, value, sub) {
    const card = createEl("div", "kpi-card");
    card.append(
        createEl("span", "kpi-label", label),
        createEl("span", "kpi-value", value),
        createEl("span", "kpi-sub", sub)
    );
    return card;
}

// =========================================
// DRIVER.JS METRİK & ALGORİTMA BİLGİ KUTUSU
// =========================================
const METRIC_DOCS = {
    run_id: {
        title: "Run ID",
        desc: "Model eğitimi veya değerlendirme çalıştırmasının PostgreSQL model_runs tablosundaki benzersiz kimliğidir. Aynı algoritmanın farklı parametrelerle yapılan denemelerini ayırt eder."
    },
    algorithm: {
        title: "Algoritma",
        desc: "Önerileri üreten model veya baz çizgi (baseline) yöntemidir. Satırdaki algoritma adına tıklayarak çalışma mantığı hakkında kısa bilgi görebilirsin."
    },
    k: {
        title: "K (Top-K Kesme Eşiği)",
        desc: "Değerlendirmede dikkate alınan ilk K öneri sayısıdır (örneğin K=10). Metrikler yalnızca listenin ilk K sırasındaki filmlere göre hesaplanır."
    },
    precision_at_k: {
        title: "Precision@K",
        desc: "Kullanıcıya önerilen ilk K filmin ne kadarının gerçekten isabetli (ilgili/beğenilen) olduğunu gösterir. Yüksek olması, gereksiz/alakasız önerilerin az olduğu anlamına gelir."
    },
    recall_at_k: {
        title: "Recall@K",
        desc: "Kullanıcının test setindeki ilgili filmlerinin yüzde kaçının ilk K öneri listesine yakalanabildiğini ölçer. Kapsama (coverage) gücünü yansıtır."
    },
    f1_at_k: {
        title: "F1@K",
        desc: "Precision@K ve Recall@K değerlerinin harmonik ortalamasıdır. İki metrik arasında dengeli bir performans arandığında tek başına özet gösterge olarak kullanılır."
    },
    ndcg_at_k: {
        title: "NDCG@K",
        desc: "Normalized Discounted Cumulative Gain: İlgili filmlerin yalnızca listede yer almasını değil, üst sıralarda (1, 2, 3...) konumlanmasını ödüllendirir. Sıralama kalitesini ölçer."
    },
    train_time_sec: {
        title: "Eğitim Süresi",
        desc: "İlgili modelin eğitim ve değerlendirme sürecinin ne kadar sürdüğünü saniye cinsinden gösterir. Doğruluk metrikleriyle birlikte üretim/deney maliyetini değerlendirmeye yarar."
    }
};

const ALGORITHM_DOCS = {
    item_knn_10: {
        title: "item_knn_10",
        desc: "Öğe tabanlı k-En Yakın Komşu (k=10). Kullanıcının etkileşimde bulunduğu filmlere benzerlik skoru en yüksek 10 komşu öğe üzerinden tahmin üretir."
    },
    item_knn_20: {
        title: "item_knn_20",
        desc: "Öğe tabanlı k-En Yakın Komşu (k=20). Kullanıcının etkileşimde bulunduğu filmlere benzerlik skoru en yüksek 20 komşu öğe üzerinden tahmin üretir."
    },
    item_knn_50: {
        title: "item_knn_50",
        desc: "Öğe tabanlı k-En Yakın Komşu (k=50). Kullanıcının etkileşimde bulunduğu filmlere benzerlik skoru en yüksek 50 komşu öğe üzerinden tahmin üretir."
    },
    item_knn_100: {
        title: "item_knn_100",
        desc: "Öğe tabanlı k-En Yakın Komşu (k=100). Kullanıcının etkileşimde bulunduğu filmlere benzerlik skoru en yüksek 100 komşu öğe üzerinden tahmin üretir."
    },
    user_knn: {
        title: "User-KNN",
        desc: "Kullanıcı tabanlı işbirlikçi filtreleme. Benzer puanlama geçmişine sahip komşu kullanıcıların beğendiği filmleri öne çıkarır."
    },
    als: {
        title: "ALS (Alternating Least Squares)",
        desc: "Kullanıcı-öğelerin gizli özellik (latent factor) matrislerini dönüşümlü en küçük karelerle çarpanlara ayırır; örtük/açık geri bildirimlerde ölçeklenebilir bir matris çarpanlara ayırma yaklaşımıdır."
    },
    svd: {
        title: "SVD / Matrix Factorization",
        desc: "Kullanıcı ve filmleri ortak gizli uzayda (latent space) vektörlerle temsil ederek etkileşim örüntülerini yakalar."
    },
    most_popular: {
        title: "Most Popular (Popülerlik)",
        desc: "Kişiselleştirme yapmadan en çok etkileşim/puan alan filmleri öneren temel referans (baseline) modeldir; diğer modellerin kattığı değeri ölçmek için kullanılır."
    }
};

function describeAlgorithm(algoName) {
    const key = String(algoName || "").trim();
    const lower = key.toLowerCase();

    if (ALGORITHM_DOCS[key]) return ALGORITHM_DOCS[key];
    if (ALGORITHM_DOCS[lower]) return ALGORITHM_DOCS[lower];

    const itemKnnMatch = lower.match(/^item_knn_(\d+)$/);
    if (itemKnnMatch) {
        const k = itemKnnMatch[1];
        return {
            title: key,
            desc: `Öğe tabanlı k-En Yakın Komşu (k=${k}). Kullanıcının etkileşimde bulunduğu filmlere benzerlik skoru en yüksek ${k} komşu öğe üzerinden tahmin üretir.`
        };
    }
    if (lower.includes("als") || lower.includes("svd") || lower.includes("mf") || lower.includes("bpr")) {
        return {
            title: key,
            desc: "Matris çarpanlara ayırma (latent factor) tabanlı öneri modeli. Kullanıcı ve filmleri gizli vektör uzayında eşleştirir."
        };
    }
    if (lower.includes("pop")) {
        return {
            title: key,
            desc: "Popülerlik tabanlı referans (baseline) model. Genel etkileşim hacmi yüksek filmleri sıralar."
        };
    }

    return {
        title: key || "Algoritma",
        desc: "MovieLens veri seti üzerinde eğitilmiş öneri modeli çalıştırması. Metrik sütunlarıyla birlikte isabet, sıralama ve eğitim süresini kıyaslayabilirsin."
    };
}

const COLUMN_LEADER_DOCS = {
    precision_at_k: {
        title: "Precision@K Lideri",
        desc: "Bu sütundaki en yüksek Precision@K değeri yeşil ile vurgulanır. Önerilen ilk K film arasında ilgili/isabetli öneri oranının en yüksek olduğu çalıştırmayı gösterir."
    },
    recall_at_k: {
        title: "Recall@K Lideri",
        desc: "Bu sütundaki en yüksek Recall@K değeri yeşil ile vurgulanır. Kullanıcının ilgili filmlerinin ilk K öneride yakalanma oranında en geniş kapsama sağlayan modeli gösterir."
    },
    f1_at_k: {
        title: "F1@K Lideri",
        desc: "Bu sütundaki en yüksek F1@K değeri yeşil ile vurgulanır. Precision@K ve Recall@K dengesini en iyi kuran çalıştırmayı öne çıkarır."
    },
    ndcg_at_k: {
        title: "NDCG@K Lideri",
        desc: "Bu sütundaki en yüksek NDCG@K değeri yeşil ile vurgulanır. İlgili filmleri listenin en üst sıralarına yerleştirme kalitesinde en başarılı modeli gösterir."
    }
};

let driverInstance = null;

function closeDriverInfo() {
    if (driverInstance) {
        try {
            driverInstance.destroy();
        } catch {
            // Zaten kapalıysa yoksay
        }
    }
}

function getDriverInstance() {
    if (driverInstance) return driverInstance;
    const driverFactory = window.driver?.js?.driver;
    if (typeof driverFactory !== "function") return null;

    driverInstance = driverFactory({
        popoverClass: "recsys-driver-popover",
        allowClose: true,
        overlayClickBehavior: "close",
        smoothScroll: false,
        stagePadding: 4,
        stageRadius: 6
    });
    return driverInstance;
}

function showDriverInfo(targetEl, title, desc, side = "top") {
    if (!targetEl || !targetEl.isConnected) return;
    const drv = getDriverInstance();
    if (!drv) return;

    closeDriverInfo();

    drv.highlight({
        element: targetEl,
        popover: {
            title,
            description: desc,
            side,
            align: "center",
            showButtons: ["close"],
            closeBtnText: "Kapat"
        }
    });
}

function bindMetricsTableGuides() {
    const metricKeys = [
        "run_id",
        "algorithm",
        "k",
        "precision_at_k",
        "recall_at_k",
        "f1_at_k",
        "ndcg_at_k",
        "train_time_sec"
    ];

    const metricColIndexMap = {
        3: "precision_at_k",
        4: "recall_at_k",
        5: "f1_at_k",
        6: "ndcg_at_k"
    };

    const headers = document.querySelectorAll("#metrics-table thead th");
    headers.forEach((th, idx) => {
        const key = metricKeys[idx];
        const doc = key ? METRIC_DOCS[key] : null;
        if (!doc) return;

        th.classList.add("metric-info-th");
        th.title = `${doc.title} açıklaması için tıkla`;
        th.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            showDriverInfo(th, doc.title, doc.desc, "top");
        };
    });

    els.metricsTbody.onclick = (e) => {
        const bestBadge = e.target.closest("span.best-metric");
        if (bestBadge && els.metricsTbody.contains(bestBadge)) {
            e.preventDefault();
            e.stopPropagation();

            const td = bestBadge.closest("td");
            const colIdx = td ? td.cellIndex : -1;
            const key = metricColIndexMap[colIdx];
            const leaderDoc = key ? COLUMN_LEADER_DOCS[key] : null;
            const metricDoc = key ? METRIC_DOCS[key] : null;

            const title = leaderDoc?.title || `${metricDoc?.title || "Metrik"} Lideri`;
            const desc = leaderDoc?.desc
                || `Bu sütundaki en yüksek ${metricDoc?.title || "değer"} yeşil ile vurgulanır.`;

            showDriverInfo(bestBadge, title, desc, "top");
            return;
        }

        const algoCell = e.target.closest("td.algo-name");
        if (algoCell && els.metricsTbody.contains(algoCell)) {
            e.preventDefault();
            e.stopPropagation();

            const algoName = algoCell.textContent.trim();
            const doc = describeAlgorithm(algoName);
            showDriverInfo(algoCell, doc.title, doc.desc, "right");
        }
    };

    els.metricsTbody.querySelectorAll("span.best-metric").forEach((badge) => {
        const td = badge.closest("td");
        const key = td ? metricColIndexMap[td.cellIndex] : null;
        const title = COLUMN_LEADER_DOCS[key]?.title || "Sütun Lideri";
        badge.title = `${title} açıklaması için tıkla`;
    });

    els.metricsTbody.querySelectorAll("td.algo-name").forEach((td) => {
        const doc = describeAlgorithm(td.textContent.trim());
        td.title = `${doc.title} hakkında bilgi için tıkla`;
    });
}

function renderMetricsView(metrics) {
    if (!Array.isArray(metrics) || metrics.length === 0) {
        els.kpiSummary.replaceChildren();
        const tr = document.createElement("tr");
        const td = createEl("td", "empty-cell", "Kayıtlı model metriği bulunamadı.");
        td.colSpan = 8;
        tr.appendChild(td);
        els.metricsTbody.replaceChildren(tr);
        bindMetricsTableGuides();
        return;
    }

    const maxPrecision = Math.max(...metrics.map((m) => Number(m.precision_at_k ?? -1)));
    const maxRecall = Math.max(...metrics.map((m) => Number(m.recall_at_k ?? -1)));
    const maxF1 = Math.max(...metrics.map((m) => Number(m.f1_at_k ?? -1)));
    const maxNdcg = Math.max(...metrics.map((m) => Number(m.ndcg_at_k ?? -1)));

    const bestNdcgRun = metrics.reduce((best, cur) =>
        Number(cur.ndcg_at_k ?? -1) > Number(best.ndcg_at_k ?? -1) ? cur : best, metrics[0]);
    const bestPrecRun = metrics.reduce((best, cur) =>
        Number(cur.precision_at_k ?? -1) > Number(best.precision_at_k ?? -1) ? cur : best, metrics[0]);
    const validTimes = metrics.filter((m) => m.train_time_sec != null);
    const fastestRun = validTimes.length
        ? validTimes.reduce((fast, cur) => Number(cur.train_time_sec) < Number(fast.train_time_sec) ? cur : fast, validTimes[0])
        : null;

    els.kpiSummary.replaceChildren(
        createKpiCard(
            "En Yüksek NDCG@K",
            bestNdcgRun.ndcg_at_k != null ? Number(bestNdcgRun.ndcg_at_k).toFixed(4) : "-",
            `${bestNdcgRun.algorithm} (#${bestNdcgRun.run_id})`
        ),
        createKpiCard(
            "En Yüksek Precision@K",
            bestPrecRun.precision_at_k != null ? Number(bestPrecRun.precision_at_k).toFixed(4) : "-",
            `${bestPrecRun.algorithm} (#${bestPrecRun.run_id})`
        ),
        createKpiCard(
            "En Hızlı Eğitim",
            fastestRun ? `${Number(fastestRun.train_time_sec).toFixed(2)}s` : "-",
            fastestRun ? String(fastestRun.algorithm) : "-"
        ),
        createKpiCard(
            "Kayıtlı Deney Sayısı",
            String(metrics.length),
            "PostgreSQL model_runs"
        )
    );

    const activeModel = els.modelSelect.value;

    const rows = metrics.map((m) => {
        const tr = document.createElement("tr");
        if (m.algorithm === activeModel) {
            tr.className = "selected-algo-row";
        }

        const buildMetricCell = (val, maxVal) => {
            const td = document.createElement("td");
            if (val == null) {
                td.textContent = "-";
                return td;
            }
            const num = Number(val);
            const formatted = num.toFixed(4);
            if (num === maxVal && maxVal > 0) {
                td.appendChild(createEl("span", "best-metric", formatted));
            } else {
                td.textContent = formatted;
            }
            return td;
        };

        tr.append(
            createEl("td", null, `#${m.run_id}`),
            createEl("td", "algo-name", m.algorithm),
            createEl("td", null, m.k ?? "-"),
            buildMetricCell(m.precision_at_k, maxPrecision),
            buildMetricCell(m.recall_at_k, maxRecall),
            buildMetricCell(m.f1_at_k, maxF1),
            buildMetricCell(m.ndcg_at_k, maxNdcg),
            createEl("td", null, m.train_time_sec != null ? `${Number(m.train_time_sec).toFixed(2)} sn` : "-")
        );
        return tr;
    });

    els.metricsTbody.replaceChildren(...rows);
    bindMetricsTableGuides();
}

async function loadMetricsTable() {
    if (state.metricsCache) {
        renderMetricsView(state.metricsCache);
        return;
    }

    try {
        const { data: metrics, processTimeMs } = await api.getMetrics();
        updateLatency(processTimeMs);
        state.metricsCache = metrics;
        renderMetricsView(metrics);
    } catch (err) {
        showBanner(`Metrikler yüklenirken hata: ${err.message}`);
    }
}

// =========================================
// 7. OLAY DİNLEYİCİLERİ (EVENT LISTENERS)
// =========================================
els.randomUserBtn?.addEventListener("click", () => {
    const maxUserId = 6036;
    const currentId = parsePositiveIntId(els.userIdInput.value);
    let randomId = Math.floor(Math.random() * maxUserId) + 1;
    if (currentId === randomId) {
        randomId = (randomId % maxUserId) + 1;
    }
    els.userIdInput.value = String(randomId);
    loadUserDashboard(randomId, els.modelSelect.value);
});

els.queryForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const userId = parsePositiveIntId(els.userIdInput.value);
    const model = els.modelSelect.value;
    if (!userId) {
        showBanner("Geçerli bir Kullanıcı ID girin.");
        return;
    }

    loadUserDashboard(userId, model);
});

els.modelSelect.addEventListener("change", () => {
    if (state.currentUserId) {
        loadUserDashboard(state.currentUserId, els.modelSelect.value);
    } else if (state.metricsCache) {
        renderMetricsView(state.metricsCache);
    }
});

els.quickUserBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
        const uid = parsePositiveIntId(btn.dataset.uid);
        if (!uid) return;
        loadUserDashboard(uid, els.modelSelect.value);
    });
});

els.tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
        switchTab(btn.dataset.target);
    });
});

els.toggleTokenBtn.addEventListener("click", () => {
    els.tokenDrawer.classList.toggle("hidden");
    const current = localStorage.getItem("tmdb_v4_token");
    if (current) els.tmdbTokenInput.value = current;
});

els.saveTokenBtn.addEventListener("click", () => {
    const val = els.tmdbTokenInput.value.trim();
    if (val) {
        localStorage.setItem("tmdb_v4_token", val);
        posterCache.clear();
        refreshTokenIndicator();
        els.tokenDrawer.classList.add("hidden");
        if (state.currentUserId) {
            loadUserDashboard(state.currentUserId, els.modelSelect.value);
        }
    }
});

// Uygulamayı Başlat
renderInitialEmptyStates();
refreshTokenIndicator();
initHealthCheck();
initModelsDropdown();