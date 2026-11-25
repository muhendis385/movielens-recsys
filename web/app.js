const DEFAULT_MODEL = "item_knn_50";
const $ = (id) => document.getElementById(id);

// Güvenli öğe oluşturma: metin textContent ile yazılır, HTML olarak yorumlanmaz.
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

// cells: dize veya { text, cls }. rows: [{ cells: [...], cls }]
function buildTable(headers, rows) {
  const table = el("table");
  const head = el("tr");
  headers.forEach((h) => head.appendChild(el("th", h)));
  table.appendChild(el("thead")).appendChild(head);
  const body = el("tbody");
  rows.forEach((row) => {
    const tr = el("tr", null, row.cls);
    row.cells.forEach((c) => {
      tr.appendChild(typeof c === "object" ? el("td", c.text, c.cls) : el("td", c));
    });
    body.appendChild(tr);
  });
  table.appendChild(body);
  return table;
}

function setMessage(text, isError = false) {
  const box = $("message");
  box.textContent = text || "";
  box.className = text ? (isError ? "message error" : "message info") : "message";
}

function clearResults() {
  ["recs-card", "liked-card", "compare-card"].forEach((id) => ($(id).hidden = true));
  ["recs", "liked", "compare"].forEach((id) => $(id).replaceChildren());
  setMessage("");
}

async function api(path) {
  let res;
  try {
    res = await fetch(path);
  } catch {
    throw new Error("API'ye ulaşılamıyor. Sunucunun çalıştığından emin olun (uvicorn api.main:app).");
  }
  if (!res.ok) {
    let detail = `Hata ${res.status}`;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") detail = body.detail;
      else if (res.status === 422) detail = "Geçersiz giriş. Kullanıcı numarası tam sayı olmalı.";
    } catch { /* gövde JSON değilse varsayılan mesaj kalır */ }
    throw new Error(detail);
  }
  return res.json();
}

function getUserId() {
  const raw = $("user-id").value.trim();
  if (!/^\d+$/.test(raw)) throw new Error("Lütfen geçerli bir kullanıcı numarası (tam sayı) girin.");
  return Number(raw);
}

const recPath = (userId, model) =>
  `/recommendations/${userId}?model=${encodeURIComponent(model)}`;

// ---------- Öneriler ----------
function renderRecs(data) {
  $("recs-meta").textContent = `Kullanıcı ${data.user_id}, model: ${data.model}`;
  const rows = data.recommendations.map((r) => ({
    cells: [String(r.rank), r.title, r.score.toFixed(3)],
  }));
  $("recs").replaceChildren(buildTable(["#", "Film", "Skor"], rows));
  $("recs-card").hidden = false;
}

function renderLiked(data) {
  const rows = data.liked.map((m) => ({
    cells: [m.title, String(m.rating), String(m.rated_at).slice(0, 10)],
  }));
  $("liked").replaceChildren(buildTable(["Film", "Puan", "Tarih"], rows));
  $("liked-card").hidden = false;
}

async function onRecommend(event) {
  event.preventDefault();
  clearResults();
  try {
    const userId = getUserId();
    setMessage("Yükleniyor...");
    const [recs, liked] = await Promise.allSettled([
      api(recPath(userId, $("model").value)),
      api(`/users/${userId}/liked?limit=10`),
    ]);
    setMessage("");
    if (recs.status === "fulfilled") renderRecs(recs.value);
    else setMessage(recs.reason.message, true);
    if (liked.status === "fulfilled") renderLiked(liked.value);
  } catch (err) {
    setMessage(err.message, true);
  }
}

// ---------- Karşılaştırma ----------
async function onCompare() {
  clearResults();
  try {
    const userId = getUserId();
    const a = $("model").value;
    const b = a === "popularity" ? DEFAULT_MODEL : "popularity";
    setMessage("Yükleniyor...");
    const [ra, rb] = await Promise.all([api(recPath(userId, a)), api(recPath(userId, b))]);
    setMessage("");

    const titlesA = new Set(ra.recommendations.map((r) => r.title));
    const titlesB = new Set(rb.recommendations.map((r) => r.title));
    const common = [...titlesA].filter((t) => titlesB.has(t)).length;

    const rows = ra.recommendations.map((r, i) => {
      const other = rb.recommendations[i];
      const shared = titlesB.has(r.title) || titlesA.has(other.title);
      return { cells: [String(r.rank), r.title, other.title], cls: shared ? "both" : "" };
    });
    $("compare-meta").textContent =
      `Kullanıcı ${userId}: ${a} ve ${b} listelerinde ortak film sayısı ${common}/10 ` +
      `(sarı satırlar diğer listede de geçen filmleri içerir).`;
    $("compare").replaceChildren(buildTable(["#", a, b], rows));
    $("compare-card").hidden = false;
  } catch (err) {
    setMessage(err.message, true);
  }
}

// ---------- Metrikler ----------
const METRIC_COLS = [
  { key: "precision_at_k", label: "Precision", best: "max", digits: 4 },
  { key: "recall_at_k", label: "Recall", best: "max", digits: 4 },
  { key: "f1_at_k", label: "F1", best: "max", digits: 4 },
  { key: "ndcg_at_k", label: "NDCG", best: "max", digits: 4 },
  { key: "train_time_sec", label: "Eğitim (sn)", best: "min", digits: 2 },
];

async function loadMetrics() {
  try {
    const data = await api("/metrics");
    const k = data.length ? data[0].k : 10;
    const best = {};
    METRIC_COLS.forEach((c) => {
      const values = data.map((d) => Number(d[c.key]));
      best[c.key] = c.best === "max" ? Math.max(...values) : Math.min(...values);
    });
    const rows = data.map((d) => ({
      cells: [
        d.algorithm,
        ...METRIC_COLS.map((c) => {
          const v = Number(d[c.key]);
          return { text: v.toFixed(c.digits), cls: v === best[c.key] ? "best" : "" };
        }),
      ],
    }));
    const headers = ["Model", ...METRIC_COLS.map((c) => (c.key === "train_time_sec" ? c.label : `${c.label}@${k}`))];
    const table = buildTable(headers, rows);
    // İlk sütun genişlik kuralı (3rem) model adı sütununu sıkıştırmasın
    table.querySelectorAll("th:first-child, td:first-child").forEach((n) => (n.style.width = "auto"));
    $("metrics").replaceChildren(table);
  } catch (err) {
    $("metrics").replaceChildren(el("p", err.message, "message error"));
  }
}

// ---------- Başlangıç ----------
async function loadModels() {
  const select = $("model");
  try {
    const models = await api("/models");
    models.forEach((m) => select.appendChild(el("option", m.algorithm)));
    if (models.some((m) => m.algorithm === DEFAULT_MODEL)) select.value = DEFAULT_MODEL;
  } catch (err) {
    setMessage(err.message, true);
  }
}

async function checkHealth() {
  const badge = $("status");
  try {
    await api("/health");
    badge.textContent = "API çalışıyor";
    badge.className = "badge ok";
  } catch {
    badge.textContent = "API'ye ulaşılamıyor";
    badge.className = "badge down";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  $("rec-form").addEventListener("submit", onRecommend);
  $("compare-btn").addEventListener("click", onCompare);
  checkHealth();
  loadModels();
  loadMetrics();
});