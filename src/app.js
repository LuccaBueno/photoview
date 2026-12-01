"use strict";
/* PhotoView - Galeria · https://github.com/LuccaBueno/photoview */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
/* ícones Lucide (CDN): ic("map-pin") devolve o SVG como texto, para usar em qualquer HTML gerado */
const LUC = (window.lucide && (window.lucide.icons || window.lucide)) || {};
const ICN = new Map();
function ic(name, cls = "") {
  const k = name + "|" + cls; let s = ICN.get(k); if (s) return s;
  const node = LUC[name.replace(/(^|-)(\w)/g, (m, a, b) => b.toUpperCase())];
  const body = Array.isArray(node) ? node.map(([t, a]) => `<${t} ${Object.entries(a || {}).map(([x, y]) => `${x}="${y}"`).join(" ")}/>`).join("") : "";
  s = `<svg class="i${cls ? " " + cls : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
  ICN.set(k, s); return s;
}
function fillIcons(root = document) { root.querySelectorAll("i[data-ic]").forEach(el => { el.outerHTML = ic(el.dataset.ic, el.className); }); }
const emptyHTML = (icon, title, text = "", act = "", cls = "") => `<div class="empty ${cls}"><span class="ei">${ic(icon)}</span><b>${title}</b>${text ? `<p>${text}</p>` : ""}${act}</div>`;
const openDirBtn = (cls = "primary") => `<button class="btn ${cls}" type="button" data-open-dir>${ic("folder-open")}Abrir pasta</button>`;
const clearFiltersBtn = () => `<button class="btn" type="button" data-clear-filters>${ic("x")}Limpar filtros</button>`;

/* tema: Automático (segue o sistema), Claro ou Escuro, salvo em pv-tema */
const Theme = {
  mq: matchMedia("(prefers-color-scheme: dark)"),
  pref: LS.get("pv-tema", "auto"),
  NAMES: { auto: "Automático", claro: "Claro", escuro: "Escuro" },
  init() {
    if (!this.NAMES[this.pref]) this.pref = "auto";
    const f = () => { if (this.pref === "auto") this.apply(); };
    this.mq.addEventListener ? this.mq.addEventListener("change", f) : this.mq.addListener(f);
    this.apply();
  },
  dark() { return this.pref === "escuro" || (this.pref === "auto" && this.mq.matches); },
  set(p) { this.pref = p; LS.set("pv-tema", p); this.apply(); },
  cycle() { const o = ["auto", "claro", "escuro"]; this.set(o[(o.indexOf(this.pref) + 1) % 3]); toast("Tema: " + this.NAMES[this.pref] + "."); },
  apply() {
    const d = this.dark(), r = document.documentElement, t = d ? "dark" : "light";
    if (r.getAttribute("data-theme") !== t) r.setAttribute("data-theme", t);
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.content = d ? "#0e1116" : "#ffffff");
    document.querySelectorAll("[data-theme-set]").forEach(b => b.setAttribute("aria-checked", b.dataset.themeSet === this.pref));
    const b = document.getElementById("btnTheme");
    if (b) { b.innerHTML = ic(this.pref === "auto" ? "sun-moon" : this.pref === "escuro" ? "moon" : "sun"); b.title = `Tema: ${this.NAMES[this.pref]} (tecla T)`; }
  }
};

/* menus suspensos (tema, "mais opções") e o painel de filtros: abre um por vez, fecha com Esc ou clique fora */
const Menu = {
  cur: null,
  toggle(btn, el, on = el.hidden) {
    if (this.cur && this.cur.el !== el) this.close();
    el.hidden = !on; btn.setAttribute("aria-expanded", on);
    this.cur = on ? { btn, el } : null;
    if (on && el.getAttribute("role") === "menu") { const f = el.querySelector('.mi[aria-checked="true"]:not([hidden])') || this.items(el)[0]; f && f.focus({ preventScroll: true }); }
  },
  items(el) { return [...el.querySelectorAll(".mi")].filter(b => !b.hidden && !b.disabled); },
  close(refocus) { const c = this.cur; if (!c) return; c.el.hidden = true; c.btn.setAttribute("aria-expanded", false); this.cur = null; if (refocus) c.btn.focus(); },
  key(e) {
    const c = this.cur; if (!c) return false;
    if (e.key === "Escape") { if (c.el.contains(document.activeElement) && document.activeElement.tagName === "SELECT") return false; this.close(true); return true; }
    if (c.el.getAttribute("role") !== "menu") return false;
    const it = this.items(c.el), i = it.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = it[(i + (e.key === "ArrowDown" ? 1 : -1) + it.length) % it.length]; n && n.focus(); return true; }
    if (e.key === "Home" || e.key === "End") { e.preventDefault(); const n = e.key === "Home" ? it[0] : it[it.length - 1]; n && n.focus(); return true; }
    if (e.key === "Tab") this.close();
    return false;
  }
};
const TS = [0, 64, 92, 124, 164, 220], TS_M = [0, 56, 72, 92, 150, 240];   /* tamanho base das miniaturas no computador e no celular */
const state = {
  photos: [], byId: new Map(), V: [], moments: [], trips: [], allTrips: [], sample: true, view: "linha", nextId: 1,
  filter: null,
  selecting: false, sel: new Set(),
  group: LS.get("pv-grupo", "dia"), size: LS.get("pv-tamanho", 3), order: LS.get("pv-ordem", "desc")
};

const FILTER_DEF = () => ({ q: "", type: "", places: [], cam: "", trip: "", from: "", to: "", per: [], wd: [], orient: "", size: "", noGps: false, est: false, noExif: false, dups: false, area: null, fav: false, album: "" });
state.filter = FILTER_DEF();

/* ---------- formatos ---------- */
const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const fMonth = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
const fMonthOnly = new Intl.DateTimeFormat("pt-BR", { month: "long" });
const fLong = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const fDayHead = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "numeric", month: "short" });
const fTime = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const fDay = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" });
const fFull = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const fNum = new Intl.NumberFormat("pt-BR");
const dShort = d => `${d.getDate()} ${MES[d.getMonth()]} ${d.getFullYear()}`;
function dRange(a, b) {
  if (a.toDateString() === b.toDateString()) return dShort(a);
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${MES[a.getMonth()]} ${a.getFullYear()}`;
  if (a.getFullYear() === b.getFullYear()) return `${a.getDate()} ${MES[a.getMonth()]} – ${b.getDate()} ${MES[b.getMonth()]} ${a.getFullYear()}`;
  return `${dShort(a)} – ${dShort(b)}`;
}
const PER = h => h < 6 ? "madrugada" : h < 12 ? "manhã" : h < 18 ? "tarde" : "noite";
const stamp = d => d ? `'${String(d.getFullYear()).slice(2)} ${String(d.getMonth() + 1).padStart(2, " ")} ${String(d.getDate()).padStart(2, " ")}` : "";
const fmtSize = b => b >= 1073741824 ? (b / 1073741824).toFixed(2).replace(".", ",") + " GB" : b > 1048576 ? (b / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.round(b / 1024) + " KB";
const fmtDur = s => s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}` : "";
const fmtK = n => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(".", ",") + " mil" : String(n);
const fmtETA = ms => { const s = ms / 1000; if (s < 60) return "menos de 1 min"; if (s < 3600) return `${Math.round(s / 60)} min`; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return `${h} h${m ? " " + m + " min" : ""}`; };
const toLocalInput = d => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const plural = (n, a, b) => `${fNum.format(n)} ${n === 1 ? a : b}`;
const joinPt = a => a.length <= 1 ? (a[0] || "") : a.slice(0, -1).join(", ") + " e " + a[a.length - 1];
const dayKey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const dayNum = d => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const norm = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function pickEven(arr, k) {
  if (arr.length <= k) return arr.slice();
  const out = []; for (let i = 0; i < k; i++) out.push(arr[Math.floor((i + .5) * arr.length / k)]); return out;
}
const hav = (a, b, c, d) => { const r = Math.PI / 180, dLa = (c - a) * r, dLo = (d - b) * r;
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLo / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };

/* ---------- geografia: países e cidades ---------- */
const DN = (() => { try { return new Intl.DisplayNames(["pt-BR"], { type: "region" }); } catch (e) { return null; } })();
const ccName = cc => { if (!cc) return null; try { return DN ? DN.of(cc) : cc; } catch (e) { return cc; } };
const UF = { "01": "AC", "02": "AL", "03": "AP", "04": "AM", "05": "BA", "06": "CE", "07": "DF", "08": "ES", "11": "MS", "13": "MA", "14": "MT", "15": "MG", "16": "PA", "17": "PB", "18": "PR", "20": "PI", "21": "RJ", "22": "RN", "23": "RS", "24": "RO", "25": "RR", "26": "SC", "27": "SP", "28": "SE", "29": "GO", "30": "PE", "31": "TO" };
let countries = [], landFC = null, CLBL = [];
const readJSON = id => { try { return JSON.parse(document.getElementById(id).textContent); } catch (e) { return null; } };
const NUM2A2 = readJSON("num-data") || {};
const CDB = readJSON("cities-data") || [];   // [nome, país, uf, população, lat, lon, nomeOriginal?] em ordem de população
const CGRID = new Map();
CDB.forEach((c, i) => { const k = Math.floor(c[4]) * 1000 + Math.floor(c[5]); let a = CGRID.get(k); if (!a) CGRID.set(k, a = []); a.push(i); });
try {
  const world = readJSON("world-data");
  countries = topojson.feature(world, world.objects.countries).features.filter(f => f.id !== "010");
  for (const f of countries) { f.a2 = NUM2A2[f.id] || null; f.pt = ccName(f.a2) || f.properties.name; }
  landFC = { type: "FeatureCollection", features: countries };
  CLBL = countries.map(f => {
    const polys = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates.map(c => ({ type: "Polygon", coordinates: c })) : [f.geometry];
    let big = polys[0], ba = 0; for (const p of polys) { const a = d3.geoArea(p); if (a > ba) { ba = a; big = p; } }
    const [lon, lat] = d3.geoCentroid(big), b = d3.geoBounds(big);
    return { name: f.pt, lat, lon, b };
  }).filter(c => c.name && isFinite(c.lat));
} catch (e) { console.warn("Mapa simples indisponível", e); }

function nearestCity(lat, lon) {
  const la = Math.floor(lat), lo = Math.floor(lon); let best = null, bs = -1, bd = 0, near = null, nd = 1e9;
  for (let a = la - 1; a <= la + 1; a++) for (let b = lo - 1; b <= lo + 1; b++) {
    const arr = CGRID.get(a * 1000 + b); if (!arr) continue;
    for (const i of arr) { const c = CDB[i], d = hav(lat, lon, c[4], c[5]); if (d < nd) { nd = d; near = c; }
      if (d < 25) { const s = c[3] / ((d + 2) * (d + 2)); if (s > bs) { bs = s; best = c; bd = d; } } }
  }
  if (best) return { c: best, d: bd };
  return near ? { c: near, d: nd } : null;
}
const placeCache = new Map();
function placeOf(lat, lon) {
  const key = lat.toFixed(3) + "," + lon.toFixed(3);
  if (placeCache.has(key)) return placeCache.get(key);
  const n = nearestCity(lat, lon);
  let cc = n && n.d < 150 ? n.c[1] : null;
  if (!cc && typeof d3 !== "undefined") for (const f of countries) if (d3.geoContains(f, [lon, lat])) { cc = f.a2; break; }
  const country = ccName(cc), uf = cc === "BR" && n ? UF[n.c[2]] : null;
  const tail = uf ? ", " + uf : country ? ", " + country : "";
  let city = null, label;
  if (n && n.d < 25) { city = n.c[0]; label = city + tail; }
  else if (n && n.d < 70) label = "perto de " + n.c[0] + tail;
  else label = country || `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
  const r = { label, city, country, cc, uf, clat: n ? n.c[4] : lat, clon: n ? n.c[5] : lon };
  placeCache.set(key, r); return r;
}
function loc(p) {
  if (p.lat != null) return { lat: p.lat, lon: p.lon, place: p.place, est: false };
  if (p.est) return { lat: p.est.lat, lon: p.est.lon, place: p.est.place, est: true };
  return null;
}
const placeName = l => l ? (l.place.city || l.place.label) : null;
const camName = p => p.video && !p.model ? "Vídeo (sem modelo)" : p.model ? (p.make && !p.model.toLowerCase().startsWith(p.make.toLowerCase().split(" ")[0]) ? `${p.make} ${p.model}` : p.model) : "Desconhecida";

/* ---------- ajustes de data salvos ---------- */
const ADJ_KEY = "photoview-ajustes";
let adj = LS.get(ADJ_KEY, {}) || {};
const saveAdj = () => LS.set(ADJ_KEY, adj);
const adjKey = p => p.path + "|" + p.size;

/* ---------- fotos de exemplo ---------- */
const SAMPLE_CITIES = { "Pindamonhangaba": [-22.9246, -45.4613, "cidade"], "Taubaté": [-23.0264, -45.5553, "cidade"], "Campos do Jordão": [-22.7396, -45.5912, "serra"],
  "Ubatuba": [-23.4336, -45.0838, "mar"], "Paraty": [-23.2178, -44.7131, "mar"], "São Luiz do Paraitinga": [-23.2219, -45.3103, "campo"], "Rio de Janeiro": [-22.9068, -43.1729, "mar"],
  "Foz do Iguaçu": [-25.5163, -54.5854, "campo"], "Buenos Aires": [-34.6037, -58.3816, "cidade"], "Florianópolis": [-27.5954, -48.548, "mar"], "São Paulo": [-23.5505, -46.6333, "cidade"],
  "Lisboa": [38.7223, -9.1393, "cidade"], "Porto": [41.1579, -8.6291, "cidade"], "Ilhabela": [-23.7781, -45.3581, "mar"], "Roma": [41.8902, 12.4922, "cidade"], "Florença": [43.7696, 11.2558, "cidade"], "Veneza": [45.4371, 12.3326, "mar"] };
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
function drawScene(type, hour, seed, W, H) {
  const R = rng(seed), cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  const night = hour < 6 || hour >= 19, gold = (hour >= 17 && hour < 19) || (hour >= 6 && hour < 8);
  const sky = g.createLinearGradient(0, 0, 0, H * .7);
  if (night) { sky.addColorStop(0, "#0b1430"); sky.addColorStop(1, "#2a2f5a"); }
  else if (gold) { sky.addColorStop(0, "#5b7cc4"); sky.addColorStop(.6, "#f2a46b"); sky.addColorStop(1, "#f7d29a"); }
  else { sky.addColorStop(0, "#3f86d6"); sky.addColorStop(1, "#bfe0f6"); }
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  if (type === "tela") {
    g.fillStyle = "#f4f6fa"; g.fillRect(W * .3, 0, W * .4, H);
    for (let i = 0; i < 9; i++) { g.fillStyle = i % 3 ? "#dfe5ee" : "#4f86d9"; g.fillRect(W * .33, 20 + i * 50, W * (.18 + R() * .16), 30); }
    return new Promise(res => cv.toBlob(b => res(URL.createObjectURL(b)), "image/jpeg", .82));
  }
  g.fillStyle = night ? "#f3f1e2" : gold ? "#ffd27a" : "#fff7d6";
  g.beginPath(); g.arc(W * (.2 + R() * .6), H * (gold ? .5 : .18 + R() * .1), night ? 22 : 34, 0, 7); g.fill();
  if (night) for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${.3 + R() * .6})`; g.fillRect(R() * W, R() * H * .6, 2, 2); }
  else for (let i = 0; i < 4; i++) { g.fillStyle = "rgba(255,255,255,.75)"; const cx = R() * W, cy = H * (.1 + R() * .25);
    for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(cx + k * 26, cy + (k % 2) * 6, 34, 16, 0, 0, 7); g.fill(); } }
  if (type === "mar") {
    const hz = H * .58, sea = g.createLinearGradient(0, hz, 0, H);
    sea.addColorStop(0, night ? "#1a2550" : gold ? "#c98a6e" : "#2a78b8"); sea.addColorStop(1, night ? "#0d1430" : "#1d5d94");
    g.fillStyle = sea; g.fillRect(0, hz, W, H - hz);
    g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 2;
    for (let i = 0; i < 18; i++) { const y = hz + 8 + R() * (H * .25), x = R() * W; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 + R() * 50, y); g.stroke(); }
    g.fillStyle = night ? "rgba(10,14,30,.9)" : "#3d6b3a"; g.beginPath(); g.moveTo(0, hz); g.quadraticCurveTo(W * .15, hz - 70 - R() * 50, W * .35, hz); g.fill();
    g.fillStyle = night ? "#2b2a3a" : "#e9d3a3"; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * .86); g.quadraticCurveTo(W * .5, H * .78, W, H * .9); g.lineTo(W, H); g.fill();
  } else if (type === "serra") {
    (night ? ["#1c2440", "#151b33", "#0e1326"] : ["#7e9cb8", "#4f7a5a", "#2f5a3c"]).forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, H);
      g.lineTo(0, H * (.45 + i * .1)); for (let x = 0; x <= W; x += W / 8) g.lineTo(x, H * (.38 + i * .12) + (R() - .5) * 70); g.lineTo(W, H); g.fill(); });
    for (let i = 0; i < 9; i++) { const x = R() * W, base = H * (.8 + R() * .15), h = 70 + R() * 70;
      g.fillStyle = night ? "#05070f" : "#1f3a28"; g.fillRect(x - 2, base - h, 4, h);
      for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(x, base - h + k * 9, 30 - k * 6, 8, 0, 0, 7); g.fill(); } }
  } else if (type === "cidade") {
    let x = 0; while (x < W) { const bw = 40 + R() * 70, bh = H * (.25 + R() * .45);
      g.fillStyle = night ? "#141a30" : ["#8e9bb0", "#a7b2c2", "#6f7d96", "#c4b8a6"][Math.floor(R() * 4)];
      g.fillRect(x, H - bh, bw - 4, bh);
      for (let wy = H - bh + 10; wy < H - 14; wy += 16) for (let wx = x + 6; wx < x + bw - 12; wx += 12)
        if (R() > (night ? .55 : .3)) { g.fillStyle = night ? "#ffd773" : "rgba(30,50,80,.45)"; g.fillRect(wx, wy, 6, 8); }
      x += bw; }
  } else {
    (night ? ["#1a2a24", "#0f1a16"] : ["#8fbf5a", "#5d9a3f"]).forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 20) g.lineTo(x, H * (.6 + i * .12) + Math.sin(x / 90 + seed + i) * 26); g.lineTo(W, H); g.fill(); });
  }
  const img = g.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (R() - .5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  return new Promise(res => cv.toBlob(b => res(URL.createObjectURL(b)), "image/jpeg", .82));
}
async function loadSamples() {
  const EV = [["2019-02-16", "Ubatuba", 6], ["2019-07-13", "Campos do Jordão", 7], ["2019-11-07", "Pindamonhangaba", 3], ["2020-01-04", "Paraty", 6], ["2020-01-05", "Paraty", 4],
    ["2020-08-22", "São Luiz do Paraitinga", 4], ["2021-04-03", "Taubaté", 3], ["2021-11-10", "Pindamonhangaba", 4], ["2022-01-15", "Rio de Janeiro", 7], ["2022-01-15", null, 2],
    ["2022-07-09", "Foz do Iguaçu", 6], ["2022-07-11", "Buenos Aires", 5], ["2022-07-12", "Buenos Aires", 4], ["2023-02-18", "Florianópolis", 6], ["2023-02-18", null, 2],
    ["2023-05-20", "Pindamonhangaba", 3], ["2023-11-07", "São Paulo", 4], ["2024-03-02", "Taubaté", 4], ["2024-08-10", "Pindamonhangaba", 3], ["2024-12-21", "Ubatuba", 5],
    ["2025-06-14", "Campos do Jordão", 5], ["2025-09-20", "Lisboa", 6], ["2025-09-21", "Lisboa", 4], ["2025-09-23", "Porto", 5], ["2025-10-18", "Pindamonhangaba", 3],
    ["2026-01-04", "Roma", 8], ["2026-01-05", "Roma", 6], ["2026-01-07", "Florença", 6], ["2026-01-09", "Veneza", 7], ["2026-01-09", null, 2],
    ["2026-04-05", "Pindamonhangaba", 4], ["2026-10-10", "Ilhabela", 4], ["2020-05-09", null, 2], ["2021-09-18", null, 2], ["2025-01-25", null, 1]];
  const R = rng(42), list = [];
  for (const [ds, place, n] of EV) {
    const city = place && SAMPLE_CITIES[place], [y, m, d] = ds.split("-").map(Number);
    let hour = 9 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      hour = Math.min(21, hour + Math.floor(R() * 2)); const min = Math.floor(R() * 60);
      const date = new Date(y, m - 1, d, hour, min, Math.floor(R() * 60));
      const cam = y < 2022 ? ["Motorola", "moto g(8)"] : y < 2025 ? ["Samsung", "Galaxy A52"] : ["Samsung", "Galaxy M54 5G"];
      const stampN = `${ds.replace(/-/g, "")}_${String(hour).padStart(2, "0")}${String(min).padStart(2, "0")}${String(i).padStart(2, "0")}`;
      const name = city ? `${stampN}.jpg` : `Screenshot_${stampN}.jpg`;
      const p = { id: state.nextId++, name, path: (city ? "Celular/DCIM/Camera/" : "Celular/Pictures/Screenshots/") + name,
        size: 2100000 + Math.floor(R() * 2600000), date, origDate: date, exifDate: !!city,
        dateSource: city ? "EXIF da câmera" : "nome do arquivo", make: city ? cam[0] : null, model: city ? cam[1] : null, w: city ? 4000 : 1080, h: city ? 3000 : 2400,
        exp: city ? { t: 1 / (60 + Math.floor(R() * 900)), f: [1.8, 2.2, 2.8][Math.floor(R() * 3)], iso: [50, 100, 200, 400][Math.floor(R() * 4)], fl: 4.7 } : {},
        sample: true, type: city ? city[2] : "tela", hour, seed: Math.floor(R() * 1e6), viewable: true };
      if (city) { p.lat = city[0] + (R() - .5) * .03; p.lon = city[1] + (R() - .5) * .03; p.place = placeOf(p.lat, p.lon); }
      list.push(p);
    }
  }
  for (const k of [2, 9, 30, 31, 55]) { const o = list[k]; if (o) list.push({ ...o, id: state.nextId++, path: `HD Backup/${o.date.getFullYear()}/${o.name}`, copyOf: o }); }
  for (const p of list) { state.photos.push(p); state.byId.set(p.id, p); }
  derive(); renderAll();
  for (const p of list) {
    if (p.copyOf || !state.sample) continue;
    p.thumb = await drawScene(p.type, p.hour, p.seed, p.type === "tela" ? 360 : 640, p.type === "tela" ? 640 : 480); p.full = p.thumb; updateThumb(p);
  }
  for (const p of list) if (p.copyOf) { p.thumb = p.copyOf.thumb; p.full = p.copyOf.full; }
  if (state.view === "viagem") Trip.show(Trip.i, true);
}

/* ---------- leitura de arquivos ---------- */
const IMG_EXT = /\.(jpe?g|png|heic|heif|webp|tiff?|gif|avif|dng)$/i;
const VID_EXT = /\.(mp4|mov|m4v|3gp|webm|mkv|avi)$/i;
const isVideo = f => (f.type && f.type.startsWith("video/")) || VID_EXT.test(f.name);
const isMedia = f => (f.type && (f.type.startsWith("image/") || f.type.startsWith("video/"))) || IMG_EXT.test(f.name) || VID_EXT.test(f.name);
const pathOf = new WeakMap();
const fpath = f => pathOf.get(f) || f.webkitRelativePath || f.name;

function dateFromName(n) {
  const m = n.match(/(19\d{2}|20\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?:[-_ T]?([01]\d|2[0-3])[-_.:h]?([0-5]\d)[-_.:m]?([0-5]\d)?)?/);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 12), +(m[5] || 0), +(m[6] || 0));
  return isNaN(d) ? null : d;
}
async function readMp4(file) {
  let off = 0, guard = 0;
  while (off + 8 <= file.size && guard++ < 64) {
    const h = new DataView(await file.slice(off, off + 16).arrayBuffer());
    let size = h.getUint32(0); const type = String.fromCharCode(h.getUint8(4), h.getUint8(5), h.getUint8(6), h.getUint8(7));
    if (size === 1) size = Number(h.getBigUint64(8)); else if (size === 0) size = file.size - off;
    if (size < 8) break;
    if (type === "moov") {
      const buf = new Uint8Array(await file.slice(off, off + Math.min(size, 32 * 1048576)).arrayBuffer());
      const dv = new DataView(buf.buffer), out = {};
      let mv = -1; for (let i = 0; i < buf.length - 4; i++) if (buf[i] === 0x6d && buf[i + 1] === 0x76 && buf[i + 2] === 0x68 && buf[i + 3] === 0x64) { mv = i; break; }
      if (mv > 0) {
        const v = buf[mv + 4]; let ct, ts, du;
        if (v === 1) { ct = Number(dv.getBigUint64(mv + 8)); ts = dv.getUint32(mv + 24); du = Number(dv.getBigUint64(mv + 28)); }
        else { ct = dv.getUint32(mv + 8); ts = dv.getUint32(mv + 16); du = dv.getUint32(mv + 20); }
        if (ct > 2082844800) { const d = new Date((ct - 2082844800) * 1000); if (d.getFullYear() > 1995 && d < new Date(Date.now() + 864e5)) out.date = d; }
        if (ts) out.dur = du / ts;
      }
      const text = new TextDecoder("latin1").decode(buf);
      const g = text.match(/([+-]\d{1,2}\.\d{3,})([+-]\d{1,3}\.\d{3,})/);
      if (g) { const la = parseFloat(g[1]), lo = parseFloat(g[2]); if (Math.abs(la) <= 90 && Math.abs(lo) <= 180 && !(la === 0 && lo === 0)) { out.lat = la; out.lon = lo; } }
      for (let i = 0; i < buf.length - 100; i++) {
        if (buf[i] !== 0x74 || buf[i + 1] !== 0x6b || buf[i + 2] !== 0x68 || buf[i + 3] !== 0x64) continue;
        const o = i + 4, mo = o + 4 + (buf[o] === 1 ? 32 : 20) + 16, wo = mo + 36;
        if (wo + 8 > buf.length) break;
        const w = dv.getUint32(wo) / 65536, h = dv.getUint32(wo + 4) / 65536;
        if (w > 0 && h > 0) { out.w = Math.round(w); out.h = Math.round(h); out.rot = dv.getInt32(mo) === 0 && dv.getInt32(mo + 4) !== 0 ? 6 : 1; break; }
      }
      const mk = text.match(/com\.apple\.quicktime\.model[\s\S]{0,400}?data[\s\S]{8}([ -~]{3,40})/);
      if (mk) out.model = mk[1].trim();
      return out;
    }
    off += size;
  }
  return {};
}
/* largura e altura de um JPEG sem EXIF, lidas do cabeçalho (SOF) */
async function jpegSize(file) {
  const b = new Uint8Array(await file.slice(0, 524288).arrayBuffer());
  if (b[0] !== 0xFF || b[1] !== 0xD8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xFF) { i++; continue; }
    const m = b[i + 1];
    if (m === 0xFF) { i++; continue; }
    if (m === 0x01 || (m >= 0xD0 && m <= 0xD8)) { i += 2; continue; }
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}
async function rotateBlob(blob, rot) {
  const bmp = await createImageBitmap(blob), sw = rot === 6 || rot === 8;
  const cv = document.createElement("canvas"); cv.width = sw ? bmp.height : bmp.width; cv.height = sw ? bmp.width : bmp.height;
  const g = cv.getContext("2d"); g.translate(cv.width / 2, cv.height / 2);
  g.rotate(rot === 3 ? Math.PI : rot === 6 ? Math.PI / 2 : -Math.PI / 2);
  g.drawImage(bmp, -bmp.width / 2, -bmp.height / 2); bmp.close && bmp.close();
  return new Promise(r => cv.toBlob(r, "image/jpeg", .82));
}
async function readMedia(file) {
  const p = { id: state.nextId++, name: file.name, path: fpath(file), size: file.size, mod: file.lastModified, file, exp: {} };
  let date = null, src = null;
  if (isVideo(file)) {
    p.video = true; p.viewable = true; p.needThumb = true;
    let mv = {}; try { mv = await readMp4(file); } catch (e) {}
    if (mv.date) { date = mv.date; src = "metadados do vídeo"; }
    if (mv.dur) p.dur = mv.dur;
    if (mv.model) p.model = mv.model;
    if (mv.w) { p.w = mv.w; p.h = mv.h; p.rot = mv.rot; }
    if (mv.lat != null) { p.lat = mv.lat; p.lon = mv.lon; }
  } else {
    let m = {};
    try { m = await exifr.parse(file, { tiff: true, exif: true, gps: true, xmp: false, iptc: false, icc: false, jfif: false, ihdr: true, interop: false, translateValues: false }) || {}; } catch (e) {}
    const ed = m.DateTimeOriginal || m.CreateDate || m.DateTimeDigitized;
    if (ed instanceof Date && !isNaN(ed) && ed.getFullYear() >= 1980) { date = ed; src = "EXIF da câmera"; }
    p.make = m.Make; p.model = m.Model; p.lens = m.LensModel;
    p.exp = { t: m.ExposureTime, f: m.FNumber, iso: m.ISO, fl: m.FocalLength };
    p.w = m.ExifImageWidth || m.ImageWidth; p.h = m.ExifImageHeight || m.ImageHeight; p.rot = +m.Orientation || 1;
    if (!p.w && /\.jpe?g$/i.test(file.name)) { try { const d = await jpegSize(file); if (d) { p.w = d.w; p.h = d.h; } } catch (e) {} }
    const lat = m.latitude, lon = m.longitude;
    if (Number.isFinite(lat) && Number.isFinite(lon) && !(lat === 0 && lon === 0) && Math.abs(lat) <= 90) { p.lat = lat; p.lon = lon; p.alt = m.GPSAltitude; }
    p.viewable = !/\.(heic|heif|dng|tiff?)$/i.test(file.name);
    const rot = [3, 6, 8].includes(+m.Orientation) ? +m.Orientation : 0;
    try {
      const tb = await exifr.thumbnail(file);
      if (tb && tb.byteLength > 1500) {
        let blob = new Blob([tb], { type: "image/jpeg" });
        if (rot) { try { blob = await rotateBlob(blob, rot) || blob; } catch (e) {} }
        p.thumb = URL.createObjectURL(blob); p.tb = blob;
      }
    } catch (e) {}
    if (!p.thumb) p.needThumb = true;
  }
  if (!date) { date = dateFromName(file.name); if (date) src = "nome do arquivo"; }
  if (!date) { date = new Date(file.lastModified); src = "data de modificação do arquivo"; }
  p.date = date; p.origDate = date; p.dateSource = src; p.exifDate = src === "EXIF da câmera" || src === "metadados do vídeo";
  if (p.lat != null) p.place = placeOf(p.lat, p.lon);
  const a = adj[adjKey(p)]; if (a != null) { p.date = new Date(a); p.edited = true; }
  return p;
}
async function makeThumb(file) {
  if (isVideo(file)) return makeVideoThumb(file);
  try {
    const bmp = await createImageBitmap(file, { resizeWidth: 320, resizeQuality: "low", imageOrientation: "from-image" });
    const cv = document.createElement("canvas"); cv.width = bmp.width; cv.height = bmp.height;
    cv.getContext("2d").drawImage(bmp, 0, 0); bmp.close && bmp.close();
    const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", .78));
    return { thumb: URL.createObjectURL(blob), blob, viewable: true, w: cv.width, h: cv.height };
  } catch (e) {}
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const s = Math.min(1, 420 / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement("canvas"); cv.width = Math.round(img.naturalWidth * s); cv.height = Math.round(img.naturalHeight * s);
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", .8));
    return { thumb: URL.createObjectURL(blob), blob, viewable: true, w: img.naturalWidth, h: img.naturalHeight };
  } catch (e) {
    try { const t = await exifr.thumbnailUrl(file); if (t) return { thumb: t, viewable: false }; } catch (_) {}
    return { thumb: null, viewable: false };
  } finally { URL.revokeObjectURL(url); }
}
async function makeVideoThumb(file) {
  const url = URL.createObjectURL(file), v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
  try {
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; setTimeout(() => rej(new Error("tempo")), 10000); });
    await new Promise((res, rej) => { v.onseeked = res; v.onerror = rej; v.currentTime = Math.min(1, (v.duration || 2) / 3); setTimeout(res, 3000); });
    const s = Math.min(1, 320 / Math.max(v.videoWidth, v.videoHeight));
    const cv = document.createElement("canvas"); cv.width = Math.round(v.videoWidth * s); cv.height = Math.round(v.videoHeight * s);
    cv.getContext("2d").drawImage(v, 0, 0, cv.width, cv.height);
    const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", .78));
    return { thumb: blob ? URL.createObjectURL(blob) : null, blob, viewable: true, dur: v.duration, w: v.videoWidth, h: v.videoHeight };
  } catch (e) { return { thumb: null, viewable: false }; }
  finally { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); }
}
/* arquivo de uma foto: já aberto ou pedido à pasta lembrada só quando precisa */
async function getFile(p) {
  if (p.file) return p.file;
  if (!p.fh) return null;
  try { p.file = await p.fh.getFile(); return p.file; } catch (e) { return null; }
}
const ThumbQ = {
  stack: [], busy: 0,
  push(id) { this.stack.push(id); if (this.stack.length > 800) this.stack.splice(0, this.stack.length - 800); this.run(); },
  run() {
    while (this.busy < 3 && this.stack.length) {
      const p = state.byId.get(this.stack.pop());
      if (!p || p.thumb || p.loading || !(p.file || p.fh)) continue;
      p.loading = true; this.busy++;
      getFile(p).then(f => f ? makeThumb(f) : { thumb: null, viewable: p.viewable }).then(t => {
        p.loading = false; p.needThumb = false;
        if (t.dur && !p.dur) p.dur = t.dur;
        if (t.w && !p.w) { p.w = t.w; p.h = t.h; p.rot = 1; }
        if (t.thumb) { p.thumb = t.thumb; if (t.blob) p.tb = t.blob; if (t.viewable === false && !p.video) p.viewable = false; updateThumb(p); }
        else { if (!p.video && p.file) p.viewable = false; document.querySelectorAll(`[data-ph="${p.id}"]`).forEach(s => { s.classList.add("fail"); s.textContent = p.video ? "vídeo" : "sem prévia"; }); }
        Idx.put(p);
      }).finally(() => { this.busy--; this.run(); });
    }
  }
};
const thumbIO = "IntersectionObserver" in window ? new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) { thumbIO.unobserve(e.target); ThumbQ.push(+e.target.dataset.ph); }
}, { rootMargin: "800px 0px" }) : null;
function observeThumbs(root = document) {
  root.querySelectorAll("[data-ph]").forEach(el => {
    const p = state.byId.get(+el.dataset.ph); if (!p || !p.needThumb) return;
    if (thumbIO) thumbIO.observe(el); else ThumbQ.push(p.id);
  });
}
function clearAll() {
  ThumbQ.stack = []; FS.gen++;
  const seen = new Set();
  for (const p of state.photos) if (p.thumb && !seen.has(p.thumb)) { seen.add(p.thumb); URL.revokeObjectURL(p.thumb); }
  state.photos = []; state.byId.clear(); placeCache.clear(); state.sel.clear();
}
function leaveSamples() {
  if (!state.sample) return;
  Trip.stop(); clearAll(); state.sample = false; Intro.render(); $("#btnClear").hidden = false;
}
/* estado inicial: cartão convidativo → faixa discreta → nada (salvo em pv-inicio) */
const Intro = {
  st() { const s = LS.get("pv-inicio", "cartao"); return ["cartao", "faixa", "oculto"].includes(s) ? s : "cartao"; },
  render() { const s = state.sample ? this.st() : ""; $("#welcome").hidden = s !== "cartao"; $("#notice").hidden = s !== "faixa"; },
  set(v) { LS.set("pv-inicio", v); this.render(); }
};
const openDir = () => FS.ok ? FS.pick() : $("#dirInput").click();
function addPhoto(p) { state.photos.push(p); state.byId.set(p.id, p); }
/* files: File[] ou handles de arquivo (pasta lembrada) com o caminho em pathOf e a pasta em dirOf */
async function importFiles(files, opts = {}) {
  files = files.filter(isMedia);
  if (!files.length) { if (!opts.quiet) toast("Nenhuma foto ou vídeo encontrado nos arquivos escolhidos."); return 0; }
  leaveSamples();
  const seen = new Set(state.photos.map(p => p.path + "|" + p.size)), gen = FS.gen;
  let done = 0, skip = 0; const total = files.length, queue = files.slice();
  $("#progress").hidden = false;
  const upd = () => { $("#progressText").textContent = `${opts.what || "Lendo"} ${fNum.format(done + skip)} de ${fNum.format(total)} arquivos…`; $("#progressBar").style.width = ((done + skip) / total * 100) + "%"; };
  upd(); let lastRender = performance.now(), firstShown = !!opts.shown;
  async function worker() {
    while (queue.length && gen === FS.gen) {
      const f0 = queue.shift(); let f = f0;
      if (f0.kind === "file" && f0.getFile) { try { f = await f0.getFile(); pathOf.set(f, pathOf.get(f0)); } catch (e) { skip++; upd(); continue; } }
      const key = fpath(f) + "|" + f.size;
      if (seen.has(key)) { skip++; upd(); continue; } seen.add(key);
      try {
        const p = await readMedia(f);
        if (gen !== FS.gen) break;
        if (f0 !== f) { p.fh = f0; p.dirKey = dirOf.get(f0); Idx.put(p); }
        addPhoto(p);
      } catch (e) { console.warn(e); }
      done++; upd();
      if ((!firstShown && done >= 40) || performance.now() - lastRender > 5000) { firstShown = true; lastRender = performance.now(); derive(); renderAll(); }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (gen !== FS.gen) return done;
  $("#progress").hidden = true; derive(); renderAll();
  const dups = state.photos.filter(p => p.dupOf).length;
  toast(`${opts.prefix || ""}${plural(done, opts.prefix ? "arquivo novo lido" : "arquivo lido", opts.prefix ? "arquivos novos lidos" : "arquivos lidos")}${skip ? `, ${skip} já estavam na lista` : ""}${dups ? `, ${plural(dups, "cópia encontrada", "cópias encontradas")}` : ""}.`);
  return done;
}
async function walkEntry(entry, out) {
  if (entry.isFile) { await new Promise(r => entry.file(f => { pathOf.set(f, entry.fullPath.replace(/^\//, "")); out.push(f); r(); }, r)); }
  else if (entry.isDirectory) {
    const rd = entry.createReader();
    let batch; do { batch = await new Promise(r => rd.readEntries(r, () => r([]))); for (const e of batch) await walkEntry(e, out); } while (batch.length);
  }
}

/* ---------- índice salvo no navegador (IndexedDB) ----------
   Para cada pasta lembrada guarda data, GPS, câmera e miniatura de cada arquivo.
   Na próxima vez a pasta abre na hora e só os arquivos novos ou alterados são lidos. */
const dirOf = new WeakMap();
let dbP = null;
function openDB() {
  if (!dbP) dbP = new Promise((res, rej) => {
    const r = indexedDB.open("photoview", 2);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains("dirs")) db.createObjectStore("dirs");
      if (!db.objectStoreNames.contains("idx")) db.createObjectStore("idx", { keyPath: ["dir", "path"] }).createIndex("dir", "dir");
    };
    r.onsuccess = () => res(r.result); r.onerror = () => { dbP = null; rej(r.error); };
    r.onblocked = () => toast("Feche outras abas do PhotoView para atualizar o índice salvo.");
  });
  return dbP;
}
const idbDone = t => new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
const Idx = {
  pending: new Map(), noThumbs: false, timer: null,
  rec(p) {
    return { dir: p.dirKey, path: p.path, name: p.name, size: p.size, mod: p.mod, date: +p.origDate, src: p.dateSource, exifDate: p.exifDate, make: p.make, model: p.model, lens: p.lens,
      exp: p.exp, w: p.w, h: p.h, rot: p.rot, lat: p.lat, lon: p.lon, alt: p.alt, video: !!p.video, dur: p.dur, viewable: p.viewable, noThumb: !p.thumb && !p.needThumb, tb: this.noThumbs ? null : (p.tb || null) };
  },
  fromRec(r) {
    const p = { id: state.nextId++, name: r.name, path: r.path, size: r.size, mod: r.mod, exp: r.exp || {}, make: r.make, model: r.model, lens: r.lens, w: r.w, h: r.h, rot: r.rot,
      alt: r.alt, dur: r.dur, viewable: r.viewable, dirKey: r.dir, cached: true };
    if (r.video) p.video = true;
    if (r.lat != null) { p.lat = r.lat; p.lon = r.lon; p.place = placeOf(p.lat, p.lon); }
    p.date = p.origDate = new Date(r.date); p.dateSource = r.src; p.exifDate = r.exifDate;
    if (r.tb) { p.tb = r.tb; p.thumb = URL.createObjectURL(r.tb); } else if (!r.noThumb) p.needThumb = true;
    const a = adj[adjKey(p)]; if (a != null) { p.date = new Date(a); p.edited = true; }
    return p;
  },
  put(p) {
    if (!p.dirKey || p.sample) return;
    this.pending.set(p.dirKey + "\n" + p.path, p);
    clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), this.pending.size > 2000 ? 0 : 1500);
  },
  async flush() {
    if (!this.pending.size) return;
    const ps = [...this.pending.values()]; this.pending.clear();
    try {
      const db = await openDB(), t = db.transaction("idx", "readwrite"), st = t.objectStore("idx");
      for (const p of ps) st.put(this.rec(p));
      await idbDone(t);
      if (!this.asked && navigator.storage && navigator.storage.persist) { this.asked = true; navigator.storage.persist().catch(() => {}); }
    } catch (e) {
      if (e && e.name === "QuotaExceededError" && !this.noThumbs) {
        this.noThumbs = true; toast("Pouco espaço no navegador: o índice vai guardar só datas e locais, sem miniaturas.");
        ps.forEach(p => this.pending.set(p.dirKey + "\n" + p.path, p)); return this.flush();
      }
      console.warn("Índice não salvo", e);
    }
  },
  async load(dir) {
    try { const db = await openDB(); return await new Promise((res, rej) => { const r = db.transaction("idx").objectStore("idx").index("dir").getAll(dir); r.onsuccess = () => res(r.result || []); r.onerror = () => rej(r.error); }); }
    catch (e) { return []; }
  },
  async count(dir) {
    try { const db = await openDB(); return await new Promise(res => { const r = db.transaction("idx").objectStore("idx").index("dir").count(dir); r.onsuccess = () => res(r.result); r.onerror = () => res(0); }); }
    catch (e) { return 0; }
  },
  async remove(dir, paths) {
    try { const db = await openDB(), t = db.transaction("idx", "readwrite"), st = t.objectStore("idx"); for (const p of paths) st.delete([dir, p]); await idbDone(t); } catch (e) {}
  },
  async clearDir(dir) {
    try { const db = await openDB(), t = db.transaction("idx", "readwrite"), st = t.objectStore("idx");
      st.index("dir").openKeyCursor(IDBKeyRange.only(dir)).onsuccess = e => { const c = e.target.result; if (c) { st.delete(c.primaryKey); c.continue(); } };
      await idbDone(t); } catch (e) {}
  }
};

/* ---------- pastas lembradas (Chrome, Edge, Opera) ---------- */
const FS = {
  ok: "showDirectoryPicker" in window && (() => { try { return window.self === window.top; } catch (e) { return false; } })(),
  gen: 0,
  async list() {
    try { const db = await openDB(); return await new Promise(res => { const out = [], c = db.transaction("dirs").objectStore("dirs").openCursor();
      c.onsuccess = () => { const cur = c.result; if (cur) { out.push({ key: cur.key, h: cur.value }); cur.continue(); } else res(out); }; c.onerror = () => res([]); }); }
    catch (e) { return []; }
  },
  async add(h) {
    for (const x of await this.list()) { try { if (await x.h.isSameEntry(h)) return x.key; } catch (e) {} }
    const key = h.name + "·" + Date.now();
    try { const db = await openDB(), t = db.transaction("dirs", "readwrite"); t.objectStore("dirs").put(h, key); await idbDone(t); } catch (e) { return null; }
    return key;
  },
  async remove(key) {
    try { const db = await openDB(), t = db.transaction("dirs", "readwrite"); t.objectStore("dirs").delete(key); await idbDone(t); } catch (e) {}
    await Idx.clearDir(key);
  },
  async walk(dir, prefix, out, key) {
    for await (const [name, e] of dir.entries()) {
      if (e.kind === "file") {
        if (IMG_EXT.test(name) || VID_EXT.test(name)) { pathOf.set(e, prefix + name); dirOf.set(e, key); out.push(e);
          if (out.length % 500 === 0) $("#progressText").textContent = `Procurando arquivos em ${dir.name}… ${fNum.format(out.length)} encontrados`; }
      } else if (!name.startsWith(".")) await this.walk(e, prefix + name + "/", out, key);
    }
  },
  /* list: [{key, h}] — abre do índice salvo, lê só o que é novo e confere o resto em segundo plano */
  async openHandles(list, auto) {
    const cached = [], fresh = [], names = [];
    for (const { key, h } of list) {
      try {
        let perm = await h.queryPermission({ mode: "read" });
        if (perm !== "granted" && !auto) perm = await h.requestPermission({ mode: "read" });
        if (perm !== "granted") { if (!auto) toast(`Sem permissão para ler “${h.name}”.`); continue; }
        $("#progress").hidden = false; $("#progressText").textContent = `Procurando arquivos em ${h.name}…`;
        const found = [], recs = await Idx.load(key);
        await this.walk(h, h.name + "/", found, key);
        const byPath = new Map(recs.map(r => [r.path, r])), here = new Set();
        for (const fh of found) { const path = pathOf.get(fh), r = byPath.get(path); here.add(path); if (r) cached.push([r, fh]); else fresh.push(fh); }
        const gone = recs.filter(r => !here.has(r.path)).map(r => r.path);
        if (gone.length) Idx.remove(key, gone);
        names.push(h.name);
      } catch (e) { console.warn(e); if (!auto) toast(`Não foi possível abrir “${h.name}”. Ela pode ter sido movida ou o disco está desconectado.`); }
    }
    $("#progress").hidden = true;
    if (!cached.length && !fresh.length) { if (names.length) toast("Nenhuma foto ou vídeo encontrado nessa pasta."); return; }
    leaveSamples();
    const have = new Set(state.photos.map(p => p.path + "|" + p.size)), mine = [];
    for (const [r, fh] of cached) { if (have.has(r.path + "|" + r.size)) continue; const p = Idx.fromRec(r); p.fh = fh; addPhoto(p); mine.push(p); }
    const where = names.length === 1 ? `“${names[0]}”` : plural(names.length, "pasta", "pastas");
    if (mine.length) { derive(); renderAll(); }
    if (fresh.length) await importFiles(fresh, { prefix: mine.length ? `${where}: ${plural(mine.length, "item aberto", "itens abertos")} do índice salvo e ` : "", shown: mine.length > 0, what: mine.length ? "Lendo arquivos novos:" : "Lendo" });
    else if (mine.length) toast(`${cap(where)} aberta${names.length > 1 ? "s" : ""}: ${plural(mine.length, "item", "itens")} do índice salvo. Nenhum arquivo novo.`);
    if (mine.length) this.verify(mine);
  },
  /* confere em segundo plano se algum arquivo do índice mudou (tamanho ou data de modificação) */
  async verify(ps) {
    const q = ps.slice(), gen = this.gen; let changed = 0;
    const w = async () => {
      while (q.length && gen === this.gen) {
        const p = q.pop(); if (!state.byId.has(p.id)) continue;
        try {
          const f = await p.fh.getFile(); pathOf.set(f, p.path);
          if (f.size !== p.size || f.lastModified !== p.mod) {
            const np = await readMedia(f); if (gen !== this.gen) return;
            np.fh = p.fh; np.dirKey = p.dirKey;
            const i = state.photos.indexOf(p); if (i < 0) continue;
            state.photos[i] = np; state.byId.delete(p.id); state.byId.set(np.id, np); Idx.put(np); changed++;
          } else if (!p.file) p.file = f;
        } catch (e) {}
      }
    };
    await Promise.all([w(), w(), w(), w(), w(), w()]);
    if (changed && gen === this.gen) { derive(); renderAll(); toast(`${plural(changed, "arquivo tinha mudado e foi lido", "arquivos tinham mudado e foram lidos")} de novo.`); }
  },
  async pick() {
    let h;
    try { h = await window.showDirectoryPicker({ mode: "read", id: "photoview" }); }
    catch (e) { if (e.name !== "AbortError") { this.ok = false; $("#dirInput").click(); } return; }
    const key = await this.add(h); renderRemember();
    await this.openHandles([{ key, h }]);
    renderRemember();
  },
  /* ao abrir a página: se o navegador já deu permissão permanente, abre as pastas sozinho */
  async autoOpen() {
    if (!this.ok) return;
    const list = await this.list(), ok = [];
    for (const x of list) { try { if (await x.h.queryPermission({ mode: "read" }) === "granted") ok.push(x); } catch (e) {} }
    if (ok.length) await this.openHandles(ok, true);
  }
};
async function renderRemember() {
  const el = $("#remember");
  if (!FS.ok) { el.hidden = true; return; }
  const list = await FS.list();
  if (!list.length) { el.hidden = true; return; }
  const counts = await Promise.all(list.map(x => Idx.count(x.key)));
  el.hidden = false;
  el.innerHTML = `${ic("history")}<b>Pastas lembradas</b>` + list.map((x, i) => `<span class="fchip" title="${counts[i] ? `Índice salvo com ${fNum.format(counts[i])} itens` : "Ainda sem índice salvo"}">${esc(x.h.name)}${counts[i] ? ` <small>${fmtK(counts[i])}</small>` : ""}<button type="button" class="open" data-dir="${esc(x.key)}">Abrir</button><button type="button" data-forget="${esc(x.key)}" aria-label="Esquecer ${esc(x.h.name)}" title="Esquecer esta pasta e apagar o índice salvo (as fotos não são apagadas)">${ic("x")}</button></span>`).join("") +
    (list.length > 1 ? `<button class="btn mini primary" type="button" id="openAll">Abrir todas</button>` : "") +
    `<span class="note" style="flex-basis:100%">Só leitura. O índice (datas, locais e miniaturas) fica guardado só neste navegador: da próxima vez a pasta abre em segundos e só os arquivos novos são lidos.</span>`;
  el.querySelectorAll("[data-dir]").forEach(b => b.onclick = () => { const x = list.find(y => y.key === b.dataset.dir); x && FS.openHandles([x]).then(renderRemember); });
  el.querySelectorAll("[data-forget]").forEach(b => b.onclick = async () => { await FS.remove(b.dataset.forget); renderRemember(); });
  const all = $("#openAll"); if (all) all.onclick = () => FS.openHandles(list).then(renderRemember);
}

/* ---------- derivados: cópias, local estimado, filtros ---------- */
function derive() {
  state.photos.sort((a, b) => a.date - b.date || a.id - b.id);
  const seen = new Map();
  for (const p of state.photos) { p.copies = []; p.dupOf = null; }
  for (const p of state.photos) {
    const k = (+p.origDate) + "|" + p.size + "|" + (p.video ? "v" : "f"), q = seen.get(k);
    if (q) { p.dupOf = q.id; q.copies.push(p); } else seen.set(k, p);
  }
  const prim = state.photos.filter(p => !p.dupOf), gi = [];
  prim.forEach((p, i) => { p.est = null; if (p.lat != null) gi.push(i); });
  for (let i = 0; i < prim.length; i++) {
    const p = prim[i]; if (p.lat != null) continue;
    let lo = 0, hi = gi.length; while (lo < hi) { const m = (lo + hi) >> 1; if (gi[m] < i) lo = m + 1; else hi = m; }
    let best = null, bd = 6 * 3600e3;
    for (const j of [gi[lo - 1], gi[lo]]) { if (j == null) continue; const q = prim[j], d = Math.abs(q.date - p.date); if (d < bd) { bd = d; best = q; } }
    if (best) p.est = { lat: best.lat, lon: best.lon, place: best.place, from: best.id, gap: bd };
  }
  for (const p of state.photos) p._h = null;
  state.allTrips = detectTrips(prim);
  buildFilterOptions(prim);
}
const NONE = "__none";
const WD = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const SIZES = { p: ["Arquivos pequenos (até 1 MB)", 0, 1048576], m: ["Arquivos médios (1 a 5 MB)", 1048576, 5242880], g: ["Arquivos grandes (5 a 20 MB)", 5242880, 20971520], gg: ["Arquivos enormes (mais de 20 MB)", 20971520, Infinity] };
const ORIENT = { retrato: "Em pé (retrato)", paisagem: "Deitadas (paisagem)", quadrada: "Quadradas" };
function orientOf(p) {
  let w = p.w, h = p.h; if (!w || !h) return null;
  if (p.rot >= 5) [w, h] = [h, w];
  return w > h * 1.05 ? "paisagem" : h > w * 1.05 ? "retrato" : "quadrada";
}
const placeKey = p => placeName(loc(p)) || NONE;
let placeOpts = [];
function buildFilterOptions(prim) {
  const f = state.filter;
  placeOpts = d3.rollups(prim, v => v.length, placeKey).sort((a, b) => b[1] - a[1]);
  const pk = new Set(placeOpts.map(x => x[0])); f.places = f.places.filter(x => pk.has(x));
  renderPlaceOpts();
  const cams = d3.rollups(prim, v => v.length, camName).sort((a, b) => b[1] - a[1]);
  $("#fCam").innerHTML = `<option value="">Todas as câmeras</option>` + cams.map(([n, c]) => `<option value="${esc(n)}">${esc(n)} (${c})</option>`).join("");
  if (!cams.some(x => x[0] === f.cam)) f.cam = "";
  const ts = state.allTrips.slice().reverse();
  $("#fTrip").innerHTML = `<option value="">Todas as viagens e dias em casa</option>` + ts.map(t => `<option value="${t.key}">${esc(t.name)} · ${esc(t.when)} (${t.ps.length})</option>`).join("");
  $("#fTrip").hidden = !ts.length;
  if (!ts.some(t => t.key === f.trip)) f.trip = "";
  buildAlbumOpts();
}
function renderPlaceOpts() {
  const q = norm($("#fPlacesQ").value.trim()), sel = new Set(state.filter.places);
  const list = placeOpts.filter(([n]) => !q || norm(n === NONE ? "sem localização" : n).includes(q)).slice(0, 400);
  $("#fPlacesOpts").innerHTML = list.length ? list.map(([n, c]) => `<label><input type="checkbox" data-place="${esc(n)}"${sel.has(n) ? " checked" : ""}>${n === NONE ? "<i>Sem localização</i>" : esc(n)}<span>${fNum.format(c)}</span></label>`).join("") : '<p class="note" style="padding:4px 6px">Nenhum lugar com esse nome.</p>';
}
/* texto onde a busca procura: lugar, país, câmera, nome e pasta do arquivo, mês e ano */
function hay(p) {
  if (p._h) return p._h;
  const l = loc(p), d = p.date, mm = String(d.getMonth() + 1).padStart(2, "0");
  return p._h = norm([l ? [l.place.label, l.place.city, l.place.country, l.place.uf].join(" ") : "sem localização", camName(p), p.make || "", p.path,
    fMonth.format(d), MES[d.getMonth()], `${mm}/${d.getFullYear()}`, `${d.getMonth() + 1}/${d.getFullYear()}`, p.video ? "vídeo video" : "foto"].join(" | "));
}
function matchQ(p, toks) {
  for (const t of toks) {
    if (/^(19|20)\d\d$/.test(t)) { if (p.date.getFullYear() !== +t) return false; }
    else if (!hay(p).includes(t)) return false;
  }
  return true;
}
function visible() {
  const f = state.filter, from = f.from ? new Date(f.from + "T00:00") : null, to = f.to ? new Date(f.to + "T23:59:59") : null;
  const toks = norm(f.q.trim()).split(/\s+/).filter(t => t && !["de", "do", "da", "em"].includes(t)), places = f.places.length ? new Set(f.places) : null;
  const trip = f.trip ? state.allTrips.find(t => t.key === f.trip) : null, per = f.per.length ? new Set(f.per) : null, wd = f.wd.length ? new Set(f.wd.map(Number)) : null;
  const sz = f.size && SIZES[f.size], alb = f.album && Lib.get(f.album), albK = alb ? new Set(alb.keys) : null;
  return state.photos.filter(p => {
    if (f.fav && !Lib.fav.has(adjKey(p))) return false;
    if (albK && !albK.has(adjKey(p))) return false;
    if (p.dupOf) return false;
    if (f.type === "foto" && p.video) return false;
    if (f.type === "video" && !p.video) return false;
    if (places && !places.has(placeKey(p))) return false;
    if (f.cam && camName(p) !== f.cam) return false;
    if (f.trip && (!trip || !trip.ids.has(p.id))) return false;
    if (per && !per.has(PER(p.date.getHours()))) return false;
    if (wd && !wd.has(p.date.getDay())) return false;
    if (f.orient && orientOf(p) !== f.orient) return false;
    if (sz && !(p.size >= sz[1] && p.size < sz[2])) return false;
    if (toks.length && !matchQ(p, toks)) return false;
    if (from && p.date < from) return false;
    if (to && p.date > to) return false;
    if (f.noGps && p.lat != null) return false;
    if (f.est && !p.est) return false;
    if (f.noExif && p.exifDate) return false;
    if (f.dups && !p.copies.length) return false;
    if (f.area) { const l = loc(p); if (!l || !inBox(f.area, l.lat, l.lon)) return false; }
    return true;
  });
}
/* retângulo {s,w,n,e}; a longitude pode passar de ±180 quando o mapa dá a volta no mundo */
function inBox(b, lat, lon) {
  if (lat < b.s || lat > b.n) return false;
  if (b.e - b.w >= 360) return true;
  return ((lon - b.w) % 360 + 360) % 360 <= b.e - b.w;
}
/* filtros ativos como etiquetas removíveis */
const fDate = s => s.split("-").reverse().join("/");
function activeFilters() {
  const f = state.filter, out = [], add = (label, rm) => out.push({ label, rm });
  if (f.q.trim()) add(`Busca: “${f.q.trim()}”`, () => { f.q = ""; });
  if (f.type) add(f.type === "foto" ? "Só fotos" : "Só vídeos", () => { f.type = ""; });
  for (const n of f.places) add(n === NONE ? "Sem localização" : "Lugar: " + n, () => { f.places = f.places.filter(x => x !== n); });
  if (f.trip) { const t = state.allTrips.find(t => t.key === f.trip); add("Viagem: " + (t ? t.name + " · " + t.when : "?"), () => { f.trip = ""; }); }
  if (f.area) add("Área do mapa: " + f.area.label, () => { f.area = null; MapView.keepView = true; });
  if (f.cam) add("Câmera: " + f.cam, () => { f.cam = ""; });
  if (f.from || f.to) add(f.from && f.to ? `De ${fDate(f.from)} até ${fDate(f.to)}` : f.from ? `A partir de ${fDate(f.from)}` : `Até ${fDate(f.to)}`, () => { f.from = f.to = ""; });
  for (const x of f.per) add(cap(x), () => { f.per = f.per.filter(y => y !== x); });
  for (const x of f.wd) add(cap(WD[+x]), () => { f.wd = f.wd.filter(y => y !== x); });
  if (f.orient) add(ORIENT[f.orient], () => { f.orient = ""; });
  if (f.size) add(SIZES[f.size][0], () => { f.size = ""; });
  if (f.noGps) add("Sem GPS", () => { f.noGps = false; });
  if (f.est) add("Local estimado", () => { f.est = false; });
  if (f.noExif) add("Data sem EXIF", () => { f.noExif = false; });
  if (f.dups) add("Com cópias", () => { f.dups = false; });
  if (f.fav) add("★ Só favoritos", () => { f.fav = false; });
  if (f.album) { const a = Lib.get(f.album); add("Álbum: " + (a ? a.name : "?"), () => { f.album = ""; }); }
  return out;
}
const filterCount = () => activeFilters().length;
let chipFns = [];
function renderChips() {
  const a = activeFilters(), el = $("#fChips"); chipFns = a.map(x => x.rm);
  el.hidden = !a.length;
  el.innerHTML = `<span class="lbl">Filtrando por:</span>` + a.map((x, i) => `<span class="fchip">${esc(x.label)}<button type="button" data-rmf="${i}" aria-label="Tirar o filtro ${esc(x.label)}" title="Tirar este filtro">×</button></span>`).join("") +
    (a.length > 1 ? `<button class="btn mini ghost" type="button" data-rmf="all">Limpar todos</button>` : "");
}
function syncFilterUI() {
  const f = state.filter;
  if (document.activeElement !== $("#fQ")) $("#fQ").value = f.q;
  for (const [id, k] of Object.entries(FMAP)) { const el = $("#" + id); if (el.type === "checkbox") el.checked = !!f[k]; else el.value = f[k] || ""; }
  document.querySelectorAll("[data-per]").forEach(c => c.checked = f.per.includes(c.dataset.per));
  document.querySelectorAll("#filters [data-wd]").forEach(c => c.checked = f.wd.includes(c.dataset.wd));
  document.querySelectorAll("#fPlacesOpts [data-place]").forEach(c => c.checked = f.places.includes(c.dataset.place));
  const n = f.places.length;
  $("#fPlacesSum").textContent = !n ? "Todos os lugares" : n === 1 ? (f.places[0] === NONE ? "Sem localização" : f.places[0]) : `${n} lugares`;
}
function applyFilters() { Trip.stop(); Trip.i = 0; renderAll(); }
const geoV = () => state.V.filter(p => loc(p));

/* ---------- momentos e viagens ---------- */
function topPlaces(list, n = 3) {
  return d3.rollups(list.map(loc).filter(Boolean), v => v.length, placeName).sort((a, b) => b[1] - a[1]).slice(0, n).map(d => d[0]);
}
function computeMoments(list) {
  const out = []; let cur = null, last = null;
  for (const p of list) {
    const l = loc(p);
    let brk = !cur || p.date - last.date > 3 * 3600e3;
    if (!brk && l && cur.lastLoc && hav(l.lat, l.lon, cur.lastLoc.lat, cur.lastLoc.lon) > 25) brk = true;
    if (brk) { cur = { ps: [], idx: out.length }; out.push(cur); }
    cur.ps.push(p); if (l) cur.lastLoc = l; last = p; p.mom = cur;
  }
  for (const m of out) {
    const a = m.ps[0].date, b = m.ps[m.ps.length - 1].date, pl = topPlaces(m.ps, 1)[0];
    m.place = pl || "Sem local"; m.allEst = m.ps.every(p => p.lat == null) && !!pl;
    const same = a.toDateString() === b.toDateString();
    m.when = same ? `${PER(a.getHours())} de ${dShort(a)}` : dRange(a, b);
    m.range = same ? (m.ps.length > 1 ? `${fTime.format(a)}–${fTime.format(b)}` : fTime.format(a)) : `${dayNum(b) - dayNum(a) + 1} dias`;
    m.title = `${m.place} · ${m.when}`;
  }
  return out;
}
/* viagens do conjunto filtrado: recorte das viagens achadas em todas as fotos */
function tripsIn(V) {
  const ids = new Set(V.map(p => p.id)), out = [];
  for (const t of state.allTrips) {
    const ps = t.ps.filter(p => ids.has(p.id)); if (!ps.length) continue;
    if (ps.length === t.ps.length) { out.push({ ...t, i: out.length }); continue; }
    const a = ps[0].date, b = ps[ps.length - 1].date;
    out.push({ ...t, i: out.length, ps, a, b, when: dRange(a, b), ids: new Set(ps.map(p => p.id)) });
  }
  return out;
}
function detectTrips(list) {
  const withLoc = list.filter(p => { const l = loc(p); return l && l.place.city; });
  if (withLoc.length < 3) return [];
  const months = new Map(), days = new Map(), coord = new Map();
  for (const p of withLoc) {
    const l = loc(p), c = placeName(l), mk = p.date.getFullYear() * 12 + p.date.getMonth();
    if (!months.has(c)) { months.set(c, new Set()); days.set(c, new Set()); coord.set(c, l); }
    months.get(c).add(mk); days.get(c).add(dayKey(p.date));
  }
  let home = null, bm = -1, bd = -1;
  for (const [c, s] of months) { const d = days.get(c).size; if (s.size > bm || (s.size === bm && d > bd)) { home = c; bm = s.size; bd = d; } }
  const H = coord.get(home), trips = []; let cur = null;
  for (const [, ps] of d3.groups(list, p => dayKey(p.date))) {
    const ls = ps.map(loc).filter(Boolean), dn = dayNum(ps[0].date);
    let st = "unk";
    if (ls.length) st = ls.filter(l => hav(l.lat, l.lon, H.lat, H.lon) > 60).length / ls.length > .5 ? "away" : "home";
    if (st === "away") { if (cur && dn - cur.last <= 3) { cur.ps.push(...ps); cur.last = dn; } else { cur = { ps: [...ps], last: dn }; trips.push(cur); } }
    else if (st === "home") cur = null;
    else if (cur && dn - cur.last <= 1) { cur.ps.push(...ps); cur.last = dn; }
  }
  return trips.filter(t => t.ps.length >= 3).map((t, i) => {
    const ls = t.ps.map(loc).filter(Boolean);
    const ccs = d3.rollups(ls, v => v.length, l => l.place.country).filter(x => x[0]).sort((a, b) => b[1] - a[1]);
    const foreign = ccs.filter(x => x[0] !== H.place.country);
    const name = foreign.length ? joinPt(foreign.slice(0, 3).map(x => x[0])) + (foreign.length > 3 ? " e mais" : "") : joinPt(topPlaces(t.ps, 2));
    const a = t.ps[0].date, b = t.ps[t.ps.length - 1].date;
    return { i, key: String(+a), name: name || "Viagem", ps: t.ps, a, b, when: dRange(a, b), ids: new Set(t.ps.map(p => p.id)) };
  });
}

/* ---------- miniaturas ---------- */
function thumbEl(p) {
  return p.thumb ? `<img src="${p.thumb}" data-id="${p.id}" alt="" loading="lazy" decoding="async">`
    : `<span class="ph${p.needThumb || p.sample ? "" : " fail"}" data-ph="${p.id}">${p.needThumb || p.sample ? "" : (p.video ? "vídeo" : "sem prévia")}</span>`;
}
/* miniatura: ao passar o mouse aparece um degradê com data, hora e local; na linha do tempo, também o círculo de seleção */
const favIco = () => `<span class="fv" title="Favorita">${ic("star")}</span>`;
function tileHTML(p, small, selectable) {
  const l = loc(p), fav = Lib.isFav(p), d = p.date;
  const pl = l ? `<span class="pl"><span class="pin${l.est ? " est" : ""}">${ic("map-pin")}</span>${esc(placeName(l))}</span>` : "";
  const bd = (p.video ? `<span>${ic("play")}${fmtDur(p.dur)}</span>` : "") + (p.copies && p.copies.length ? `<span title="${p.copies.length + 1} arquivos iguais">×${p.copies.length + 1}</span>` : "");
  const lbl = `${cap(fLong.format(d))}, ${fTime.format(d)}${l ? ", " + l.place.label + (l.est ? " (local estimado)" : "") : ""}${p.video ? ", vídeo" : ""}${fav ? ", favorita" : ""}`;
  return `<button class="tile${small ? " sm" : ""}${state.sel.has(p.id) ? " sel" : ""}${fav ? " isfav" : ""}" type="button" data-open="${p.id}" aria-label="${esc(lbl)}">${thumbEl(p)}` +
    `<span class="ov" aria-hidden="true"><b>${dShort(d)}</b><span>${fTime.format(d)}</span>${small ? "" : pl}</span>` +
    (p.edited ? `<span class="d" title="Data ajustada por você">${d.getDate()}</span>` : "") + (bd ? `<span class="bdg">${bd}</span>` : "") + (fav ? favIco() : "") +
    (selectable ? `<span class="ck" data-check="${p.id}" aria-hidden="true">${ic("check")}</span>` : "") + `</button>`;
}
function updateThumb(p) {
  document.querySelectorAll(`img[data-id="${p.id}"]`).forEach(i => { i.src = p.thumb; });
  document.querySelectorAll(`[data-ph="${p.id}"]`).forEach(s => { const i = document.createElement("img"); i.src = p.thumb; i.dataset.id = p.id; i.alt = ""; s.replaceWith(i); });
}
function collage(ps, k) {
  const photos = ps.filter(p => !p.video), pool = photos.length >= Math.min(k, ps.length) ? photos : ps;
  const items = pickEven(pool, k), cls = items.length >= 5 ? "k5" : items.length >= 3 ? "k3" : items.length === 2 ? "k2" : "k1";
  return `<div class="collage ${cls}">${items.slice(0, cls === "k5" ? 5 : cls === "k3" ? 3 : items.length).map(thumbEl).join("")}</div>`;
}

/* ---------- linha do tempo ---------- */
const ord = a => state.order === "desc" ? a.slice().reverse() : a;
const selBtn = key => state.selecting ? `<button class="btn mini" type="button" data-selgroup="${key}">Selecionar</button>` : "";
/* listas de fotos por grupo (dia, momento, lista do mapa): o visualizador navega dentro do grupo */
const GL = new Map();
function renderTimeline() {
  const list = state.V, host = $("#timeline"), g = state.group;
  host.style.setProperty("--ts", TS[state.size] + "px"); host.className = "ts" + state.size;
  document.querySelectorAll("#grpSeg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.g === g));
  $("#sizer").hidden = state.view !== "linha" || !(g === "dia" || g === "momento");
  $("#zoomOut").disabled = state.size <= 1; $("#zoomIn").disabled = state.size >= TS.length - 1;
  document.querySelectorAll("[data-ord]").forEach(b => b.setAttribute("aria-checked", b.dataset.ord === state.order));
  VT.reset();
  if (!list.length) {
    host.innerHTML = state.photos.length ? emptyHTML("search-x", "Nada com esses filtros", "Tente outra busca ou tire alguns filtros.", clearFiltersBtn())
      : emptyHTML("images", "Nenhuma foto ainda", "Abra a pasta das suas fotos para vê-las aqui, em ordem de data.", openDirBtn());
    $("#histSvg").innerHTML = ""; $("#hist").hidden = true; Scrub.build(); return;
  }
  syncHist();
  const years = ord(d3.groups(list, p => p.date.getFullYear()));
  if (g === "ano") host.innerHTML = renderYears(years);
  else if (g === "mes") host.innerHTML = years.map(([y, ps]) => yearHead(y, ps) + `<div class="mcards">${ord(d3.groups(ps, p => p.date.getMonth())).map(([m, mp]) => monthCard(y, m, mp)).join("")}</div></div>`).join("");
  else { host.innerHTML = ""; VT.build(years); VT.paint(); }
  renderHist();
  requestAnimationFrame(() => Scrub.build());
}
function yearHead(y, ps) {
  const trips = state.trips.filter(t => t.a.getFullYear() === y || t.b.getFullYear() === y);
  return `<div class="yblock" id="y${y}"><div class="ybig">${y}<small>${plural(ps.length, "item", "itens")}${trips.length ? " · " + plural(trips.length, "viagem", "viagens") : ""}</small></div>`;
}
/* grade virtual (lista ao lado do mapa): só cria as miniaturas que aparecem na rolagem */
function vgrid(el, ps, key) {
  GL.set(key, ps); el.dataset.gl = key; el.onscroll = null;
  if (ps.length <= 240) { el.classList.remove("virt"); el.innerHTML = ps.map(p => tileHTML(p, true)).join(""); observeThumbs(el); return; }
  el.classList.add("virt"); el.innerHTML = '<div class="vg"><div class="vgin"></div></div>';
  const sp = el.firstChild, inn = sp.firstChild; let last = "", raf = 0;
  const paint = () => {
    raf = 0; if (!el.isConnected) return;
    const cols = innerWidth <= 900 ? 4 : 3, w = el.clientWidth || 280, tw = (w - (cols - 1) * 4) / cols, rh = tw + 4, rows = Math.ceil(ps.length / cols);
    sp.style.height = rows * rh + "px";
    const r0 = Math.max(0, Math.floor(el.scrollTop / rh) - 3), r1 = Math.min(rows, Math.ceil((el.scrollTop + (el.clientHeight || 600)) / rh) + 3), k = r0 + ":" + r1 + ":" + cols;
    if (k === last) return; last = k;
    inn.style.transform = `translateY(${r0 * rh}px)`; inn.style.gridTemplateColumns = `repeat(${cols},1fr)`;
    inn.innerHTML = ps.slice(r0 * cols, r1 * cols).map(p => tileHTML(p, true)).join(""); observeThumbs(inn);
  };
  el.onscroll = () => { if (!raf) raf = requestAnimationFrame(paint); };
  paint();
}
/* ---------- linha do tempo virtual: calcula a posição de tudo e só cria na página o que está perto da tela ---------- */
const VT = {
  on: false, segs: [], marks: [], anchors: new Map(), H: 0, shown: new Map(), W: 0, raf: 0,
  YH: 78, MH: 54, DH: 32, GAP: 4, DX: 24, LG: 18, CH: 8,
  reset() {
    for (const el of this.shown.values()) if (thumbIO) el.querySelectorAll("[data-ph]").forEach(x => thumbIO.unobserve(x));
    this.on = false; this.segs = []; this.marks = []; this.anchors.clear(); this.shown.clear();
    for (const k of GL.keys()) if (k[0] !== "x") GL.delete(k);
    $("#timeline").style.height = "";
  },
  build(years) {
    const host = $("#timeline"), G = this.GAP, mom = state.group === "momento";
    const W = this.W = Math.max(200, host.clientWidth || 900), base = (W < 600 ? TS_M : TS)[state.size];
    /* as miniaturas crescem um pouco para preencher a linha inteira, sem sobra à direita */
    const cols = Math.max(1, Math.floor((W + G) / (base + G))), s = Math.floor((W - (cols - 1) * G) / cols);
    host.style.setProperty("--ts", s + "px");
    const dmin = Math.min(W, state.selecting ? 250 : 150);
    const segs = this.segs = [], push = (h, o) => { o.y = y; o.h = h; segs.push(o); y += h; };
    let y = 0;
    for (const [Y, ps] of years) {
      this.anchors.set("y" + Y, y);
      push(this.YH, { k: "yr", Y, n: ps.length, nt: state.trips.filter(t => t.a.getFullYear() === Y || t.b.getFullYear() === Y).length });
      for (const [M, mp] of ord(d3.groups(ps, p => p.date.getMonth()))) {
        this.anchors.set(`m${Y}-${M}`, y); this.marks.push({ top: y, label: `${MES[M]} ${Y}`, yr: Y });
        const groups = mom
          ? ord([...new Set(mp.map(p => p.mom))]).map(mo => ({ key: `o${mo.idx}-${Y}-${M}`, mo, ps: ord(mo.ps.filter(p => p.date.getFullYear() === Y && p.date.getMonth() === M)) }))
          : ord(d3.groups(mp, p => p.date.getDate())).map(([D, dp]) => ({ key: `d${Y}-${M}-${D}`, ps: ord(dp) }));
        push(this.MH, { k: "mo", Y, M, n: mp.length, extra: mom ? plural(groups.length, "momento", "momentos") : topPlaces(mp, 3).join(", ") });
        let line = [], lw = 0;
        const flush = () => { if (line.length) push(this.DH + s + this.LG, { k: "ln", gs: line }); line = []; lw = 0; };
        for (const gr of groups) {
          GL.set(gr.key, gr.ps);
          const n = gr.ps.length;
          if (!mom && n <= cols) {
            const w = Math.min(W, Math.max(n * (s + G) - G, dmin));
            if (line.length && lw + this.DX + w > W) flush();
            lw += (line.length ? this.DX : 0) + w; gr.w = w; line.push(gr);
          } else {
            flush();
            const rows = Math.ceil(n / cols);
            for (let r = 0; r < rows; r += this.CH) {
              const rr = Math.min(this.CH, rows - r), last = r + rr >= rows;
              push((r ? 0 : this.DH) + rr * (s + G) + (last ? this.LG - G : 0), { k: "ck", gr, head: !r, a: r * cols, b: Math.min(n, (r + rr) * cols) });
            }
          }
        }
        flush();
      }
    }
    this.H = y; host.style.height = y + "px"; this.on = true;
  },
  head(gr) {
    if (gr.mo) { const mo = gr.mo; return `<div class="dayhead"><b>${esc(mo.place)}</b><span>${esc(mo.when)} · ${mo.range} · ${gr.ps.length}</span>${mo.allEst ? '<span class="est">local estimado</span>' : ""}${selBtn(gr.key)}</div>`; }
    const top = topPlaces(gr.ps, 2), d = gr.ps[0].date;
    return `<div class="dayhead" title="${esc(cap(fLong.format(d)))}${top.length ? " · " + esc(top.join(", ")) : ""}"><b>${esc(cap(fDayHead.format(d)))}</b><span>${top.length ? esc(top.join(", ")) + " · " : ""}${gr.ps.length}</span>${selBtn(gr.key)}</div>`;
  },
  html(sg, i) {
    const st = `top:${sg.y}px;height:${sg.h}px`;
    if (sg.k === "yr") return `<div class="vseg yr" data-si="${i}" style="${st}"><div class="ybig">${sg.Y}<small>${plural(sg.n, "item", "itens")}${sg.nt ? " · " + plural(sg.nt, "viagem", "viagens") : ""}</small></div></div>`;
    if (sg.k === "mo") return `<div class="vseg mo" data-si="${i}" style="${st}"><div class="mtitle"><h3>${esc(cap(fMonth.format(new Date(sg.Y, sg.M, 1))))}</h3><span>${plural(sg.n, "item", "itens")}${sg.extra ? " · " + esc(sg.extra) : ""}</span></div></div>`;
    if (sg.k === "ln") return `<div class="vseg ln" data-si="${i}" style="${st}">${sg.gs.map(gr => `<div class="day" style="width:${gr.w}px">${this.head(gr)}<div class="dgrid" data-gl="${gr.key}">${gr.ps.map(p => tileHTML(p, false, true)).join("")}</div></div>`).join("")}</div>`;
    return `<div class="vseg ck" data-si="${i}" style="${st}"><div class="day">${sg.head ? this.head(sg.gr) : ""}<div class="dgrid" data-gl="${sg.gr.key}">${sg.gr.ps.slice(sg.a, sg.b).map(p => tileHTML(p, false, true)).join("")}</div></div></div>`;
  },
  paint() {
    if (!this.on || state.view !== "linha") return;
    const host = $("#timeline"), t0 = host.getBoundingClientRect().top + scrollY, segs = this.segs;
    const a = scrollY - t0 - innerHeight, b = scrollY - t0 + innerHeight * 2;
    let lo = 0, hi = segs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (segs[m].y + segs[m].h < a) lo = m + 1; else hi = m; }
    const want = new Set(); for (let i = lo; i < segs.length && segs[i].y <= b; i++) want.add(i);
    for (const [i, el] of this.shown) if (!want.has(i)) { if (thumbIO) el.querySelectorAll("[data-ph]").forEach(x => thumbIO.unobserve(x)); el.remove(); this.shown.delete(i); }
    let html = ""; for (const i of want) if (!this.shown.has(i)) html += this.html(segs[i], i);
    if (!html) return;
    const tpl = document.createElement("template"); tpl.innerHTML = html;
    for (const el of tpl.content.children) this.shown.set(+el.dataset.si, el);
    const added = [...tpl.content.children]; host.appendChild(tpl.content);
    for (const el of added) observeThumbs(el);
  },
  schedule() { if (this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.paint(); }); },
  /* refaz o layout (largura ou tamanho mudou) mantendo na tela o mesmo mês */
  relayout() {
    if (!this.on) return;
    const t0 = $("#timeline").getBoundingClientRect().top + scrollY, rel = scrollY - t0 + hdrH() + 12, ms = this.marks;
    let k = -1; for (let i = 0; i < ms.length && ms[i].top <= rel; i++) k = i;
    const frac = k >= 0 ? (rel - ms[k].top) / (((ms[k + 1] && ms[k + 1].top) || this.H) - ms[k].top) : 0, old = k;
    renderTimeline(); observeThumbs();
    if (old >= 0 && this.marks[old]) { const n = this.marks[old], nn = (this.marks[old + 1] && this.marks[old + 1].top) || this.H;
      scrollTo(0, t0 + n.top + frac * (nn - n.top) - hdrH() - 12); this.paint(); }
  }
};
function monthCard(y, m, ps) {
  const pl = topPlaces(ps, 2);
  return `<button class="mcard" type="button" id="m${y}-${m}" data-mark="${y}-${m}" data-label="${MES[m]} ${y}" data-goto="${y}-${m}">${collage(ps, 3)}
    <span class="cmeta"><b>${esc(cap(fMonthOnly.format(new Date(y, m, 1))))}</b><span>${plural(ps.length, "item", "itens")}${pl.length ? " · " + esc(pl.join(", ")) : ""}</span></span></button>`;
}
function renderYears(years) {
  return `<div class="ycards">${years.map(([y, ps]) => {
    const trips = state.trips.filter(t => t.a.getFullYear() === y), pl = topPlaces(ps, 3), nm = new Set(ps.map(p => p.date.getMonth())).size;
    return `<article class="ycard" id="y${y}" data-mark="${y}-0" data-label="${y}">
      <button class="open" type="button" data-goto-year="${y}">${collage(ps, 5)}
        <span class="cmeta"><h3>${y}</h3><span>${plural(ps.length, "item", "itens")} · ${plural(nm, "mês", "meses")}${pl.length ? " · " + esc(pl.join(", ")) : ""}</span></span></button>
      ${trips.length ? `<div class="trips"><span class="eyebrow">Viagens</span>${trips.map(t => `<button class="trip-chip" type="button" data-trip="${t.i}" title="Reproduzir na viagem no tempo">${ic("route")}${esc(t.name)} · ${esc(t.when.replace(" " + y, ""))}</button>`).join("")}</div>` : ""}
    </article>`;
  }).join("")}</div>`;
}
function renderHist() {
  const svg = d3.select("#histSvg"), list = state.V; svg.selectAll("*").remove();
  if (!list.length || $("#hist").hidden || state.view !== "linha") return;
  const W = $("#histSvg").clientWidth || 800, H = 64, pad = { t: 14, b: 18 };
  const first = d3.timeMonth.floor(list[0].date), last = d3.timeMonth.offset(d3.timeMonth.floor(list[list.length - 1].date), 1);
  const months = d3.timeMonth.range(first, last);
  const counts = d3.rollup(list, v => v.length, p => +d3.timeMonth.floor(p.date));
  const x = d3.scaleBand().domain(months.map(Number)).range([0, W]).paddingInner(months.length > 120 ? 0 : .15);
  const max = d3.max(counts.values()), y = d3.scaleLinear().domain([0, max]).range([H - pad.b, pad.t]);
  svg.attr("viewBox", `0 0 ${W} ${H}`);
  svg.append("line").attr("x1", 0).attr("x2", W).attr("y1", H - pad.b).attr("y2", H - pad.b);
  svg.append("g").attr("class", "bars").selectAll("rect").data(months.filter(m => counts.has(+m))).join("rect")
    .attr("x", m => x(+m)).attr("width", Math.max(2, x.bandwidth())).attr("y", m => y(counts.get(+m))).attr("height", m => H - pad.b - y(counts.get(+m)))
    .on("click", (e, m) => goMonth(m.getFullYear(), m.getMonth()))
    .append("title").text(m => `${fMonth.format(m)}: ${counts.get(+m)} itens`);
  const yrs = d3.timeYear.range(d3.timeYear.ceil(first), last), step = Math.ceil(yrs.length / Math.max(1, Math.floor(W / 56))), g = svg.append("g");
  yrs.forEach((yd, i) => { if (i % step) return; const xx = x(+yd); if (xx == null) return;
    g.append("line").attr("x1", xx).attr("x2", xx).attr("y1", H - pad.b).attr("y2", H - pad.b + 5);
    g.append("text").attr("x", xx + 3).attr("y", H - 4).text(yd.getFullYear()); });
  svg.append("text").attr("x", W).attr("y", 8).attr("text-anchor", "end").text(`máx. ${fNum.format(max)}/mês`);
}
/* gráfico por mês: pode ser recolhido (pv-histograma) */
const histOn = () => LS.get("pv-histograma", true) !== false;
function syncHist() { const on = histOn() && state.V.length > 0; $("#hist").hidden = !on; $("#histToggle").setAttribute("aria-expanded", histOn()); }
function setGroup(g) {
  if (g === state.group) return;
  state.group = g; LS.set("pv-grupo", g);
  if (state.selecting && !(g === "dia" || g === "momento")) setSelecting(false);
  renderTimeline(); observeThumbs();
}
function scrollToEl(id) {
  const go = () => {
    if (VT.on && VT.anchors.has(id)) { const t0 = $("#timeline").getBoundingClientRect().top + scrollY; scrollTo(0, t0 + VT.anchors.get(id) - hdrH() - 8); VT.paint(); return; }
    const el = document.getElementById(id); if (el) el.scrollIntoView({ block: "start" });
  };
  requestAnimationFrame(() => { go(); setTimeout(go, 120); });
}
function goMonth(y, m) { if (state.group === "ano") setGroup("mes"); scrollToEl(`m${y}-${m}`); }

/* barra de rolagem por data, como no Google Fotos */
const hdrH = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hdr")) || 0;
const Scrub = {
  el: null, marks: [],
  init() {
    const el = this.el = $("#scrub");
    el.addEventListener("pointerdown", e => { this.drag = true; el.setPointerCapture(e.pointerId); this.move(e); });
    el.addEventListener("pointermove", e => { if (this.drag) this.move(e); else this.hover(e); });
    const up = () => { this.drag = false; setTimeout(() => this.hideBub(), 700); };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", () => { if (!this.drag) this.hideBub(); });
    window.addEventListener("scroll", () => { VT.schedule(); this.onScroll(); clearTimeout(this.rt); this.rt = setTimeout(() => this.measure(), 400); }, { passive: true });
  },
  total() { return Math.max(1, document.documentElement.scrollHeight - innerHeight); },
  build() {
    const els = VT.on ? [] : [...document.querySelectorAll("#timeline [data-mark]")];
    if ((VT.on ? !VT.marks.length : !els.length) || state.view !== "linha") { this.el.hidden = true; return; }
    this.el.hidden = false; this.els = els; this.measure(true);
  },
  measure(force) {
    if (this.el.hidden || !this.els) return;
    const T = this.total(), H = this.el.clientHeight, off = hdrH() + 12, t0 = $("#timeline").getBoundingClientRect().top + scrollY;
    this.marks = VT.on ? VT.marks.map(m => ({ top: Math.max(0, t0 + m.top - off), label: m.label, yr: String(m.yr) })) : this.els.map(el => ({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - off), label: el.dataset.label, yr: el.dataset.mark.slice(0, 4) })).sort((a, b) => a.top - b.top);
    let html = "", lastY = -99, lastYear = null;
    for (const m of this.marks) {
      if (m.yr === lastYear) continue; lastYear = m.yr;
      const y = Math.min(1, m.top / T) * H; if (y - lastY < 16 || y > H - 6) continue; lastY = y;
      html += `<span class="yl" style="top:${y}px">${m.yr}</span>`;
    }
    if (force || html !== this.last) { this.last = html; this.el.innerHTML = html + '<i class="knob"></i><span class="bub"></span>'; this.knob = $(".knob", this.el); this.bub = $(".bub", this.el); }
    this.onScroll(true);
  },
  labelAt(sy) { let lo = 0, hi = this.marks.length - 1, r = 0; while (lo <= hi) { const m = (lo + hi) >> 1; if (this.marks[m].top <= sy + 2) { r = m; lo = m + 1; } else hi = m - 1; } return this.marks[r] && this.marks[r].label; },
  move(e) { const r = this.el.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)), T = this.total(); scrollTo(0, f * T); this.showBub(f * r.height, this.labelAt(f * T)); },
  hover(e) { const r = this.el.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)); this.showBub(f * r.height, this.labelAt(f * this.total())); },
  onScroll(silent) {
    if (this.el.hidden || !this.knob) return;
    const y = scrollY / this.total() * this.el.clientHeight; this.knob.style.top = y + "px";
    if (!silent && !this.drag) { this.showBub(y, this.labelAt(scrollY)); clearTimeout(this.ht); this.ht = setTimeout(() => this.hideBub(), 900); }
  },
  showBub(y, t) { if (!t || !this.bub) return; this.bub.textContent = t; this.bub.style.top = y + "px"; this.bub.classList.add("vis"); this.el.classList.add("act"); },
  hideBub() { this.bub && this.bub.classList.remove("vis"); this.el.classList.remove("act"); }
};

/* ---------- seleção e ajuste de datas ---------- */
function setSelecting(on) {
  if (on && !(state.group === "dia" || state.group === "momento")) { state.group = "dia"; LS.set("pv-grupo", "dia"); }
  state.selecting = on; document.body.classList.toggle("selecting", on);
  $("#btnSelect").setAttribute("aria-checked", on); $("#btnSelect span").textContent = on ? "Parar de selecionar" : "Selecionar fotos";
  $("#selbar").hidden = !on; if (!on) state.sel.clear();
  renderTimeline(); observeThumbs(); updSel();
}
function updSel() {
  const n = state.sel.size; $("#selN").textContent = plural(n, "selecionada", "selecionadas");
  const first = [...state.sel].map(id => state.byId.get(id)).filter(Boolean).sort((a, b) => a.date - b.date)[0];
  if (first) $("#adjAt").value = toLocalInput(first.date);
  ["adjApply", "adjSet", "adjReset", "selNone", "selFav", "selAlb"].forEach(id => $("#" + id).disabled = !n);
  const ps = [...state.sel].map(id => state.byId.get(id)).filter(Boolean);
  $("#selFav").innerHTML = ic("star") + (ps.length && ps.every(p => Lib.isFav(p)) ? "Tirar dos favoritos" : "Favoritar");
}
function markEdited(p) {
  for (const x of [p, ...(p.copies || [])]) {
    x.date = new Date(+p.date); x.edited = +x.date !== +x.origDate;
    if (!x.sample) { if (x.edited) adj[adjKey(x)] = +x.date; else delete adj[adjKey(x)]; }
  }
  saveAdj();
}
function shiftSel(ms) {
  if (!ms) return;
  for (const id of state.sel) { const p = state.byId.get(id); if (p) { p.date = new Date(+p.date + ms); markEdited(p); } }
  afterEdit(`Datas de ${plural(state.sel.size, "item ajustadas", "itens ajustadas")}.`);
}
function afterEdit(msg) { derive(); renderAll(); updSel(); toast(msg); }

/* ---------- mapas (Leaflet) ---------- */
const CFG_KEY = "pv-mapa";
const CFG_DEF = { style: "tema", mode: "agrupar", color: "ano", est: true, trail: false, labels: true, paises: true, miniaturas: true };
const THUMB_Z = 14, THUMB_MAX = 400;
const MapCfg = Object.assign({}, CFG_DEF, LS.get(CFG_KEY, {}));
/* mapas online da Esri: não pedem chave. Claro e Escuro têm os nomes numa camada separada, ligada pela opção "Nomes de países e cidades" */
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/", esriT = s => ESRI + s + "/MapServer/tile/{z}/{y}/{x}";
const ESRI_A = '<a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a>';
const OSM = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const TILE = {
  tema: { name: "Do tema", follow: true },
  ruas: { name: "Ruas", url: () => esriT("World_Street_Map"), attr: `Mapa © ${ESRI_A}, HERE, Garmin, USGS, ${OSM} e comunidade GIS`, max: 19 },
  claro: { name: "Claro", url: () => esriT("Canvas/World_Light_Gray_Base"), ref: esriT("Canvas/World_Light_Gray_Reference"), attr: `Mapa © ${ESRI_A}, HERE, Garmin, ${OSM} e comunidade GIS`, max: 16 },
  escuro: { name: "Escuro", url: () => esriT("Canvas/World_Dark_Gray_Base"), ref: esriT("Canvas/World_Dark_Gray_Reference"), attr: `Mapa © ${ESRI_A}, HERE, Garmin, ${OSM} e comunidade GIS`, max: 16 },
  satelite: { name: "Satélite", url: () => esriT("World_Imagery"), ref: esriT("Reference/World_Boundaries_and_Places"), attr: `Imagens © ${ESRI_A}, Maxar, Earthstar Geographics`, max: 19 },
  simples: { name: "Simples", offline: true }
};
let TILES_BLOCKED = false;
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const POPTHR = [8e6, 8e6, 8e6, 3e6, 1e6, 4e5, 1.5e5, 6e4, 2.5e4, 1e4, 3000, 0];
class GeoMap {
  constructor(el, mini) {
    this.mini = mini;
    this.map = L.map(el, { zoomControl: !mini, worldCopyJump: true, minZoom: 2, maxZoom: 19, zoomSnap: .5, attributionControl: true,
      dragging: !mini, scrollWheelZoom: !mini, doubleClickZoom: !mini, boxZoom: !mini, keyboard: !mini, touchZoom: !mini });
    this.map.attributionControl.setPrefix(false);
    this.map.setView([10, 0], 2);
    this.map.createPane("base").style.zIndex = 250;
    const lp = this.map.createPane("lbl"); lp.style.zIndex = 390; lp.style.pointerEvents = "none";
    this.map.createPane("visit").style.zIndex = 330;
    this.visitCanvas = L.canvas({ pane: "visit", padding: .3 });
    this.canvas = L.canvas({ padding: .3 });
    this.baseCanvas = L.canvas({ pane: "base", padding: .3 });
    this.labels = L.layerGroup().addTo(this.map);
    this.photoCities = [];
    this.map.on("moveend", () => this.updLabels());
  }
  cstyle() { return { fillColor: css("--land"), fillOpacity: 1, color: css("--line"), weight: .8 }; }
  setStyle() {
    for (const k of ["tile", "ref", "countries"]) if (this[k]) { this.map.removeLayer(this[k]); this[k] = null; }
    let key = TILES_BLOCKED ? "simples" : MapCfg.style;
    if (TILE[key] && TILE[key].follow) key = Theme.dark() ? "escuro" : "claro";
    if (!TILE[key]) key = "ruas";
    this.key = key;
    if (key === "simples") {
      if (landFC) this.countries = L.geoJSON(landFC, { pane: "base", renderer: this.baseCanvas, interactive: false, style: () => this.cstyle() }).addTo(this.map);
    } else {
      const t = TILE[key]; let ok = false, errs = 0;
      this.tile = L.tileLayer(t.url(MapCfg.labels), { maxNativeZoom: t.max, maxZoom: 19, attribution: t.attr }).addTo(this.map);
      this.tile.on("tileload", () => { ok = true; }).on("tileerror", () => { if (!ok && ++errs >= 3) tilesBlocked(); });
      if (t.ref && MapCfg.labels) this.ref = L.tileLayer(t.ref, { maxNativeZoom: t.max, maxZoom: 19 }).addTo(this.map);
    }
    this.updLabels();
  }
  recolor() { if (this.countries) this.countries.setStyle(this.cstyle()); }
  updLabels() {
    this.labels.clearLayers();
    if (this.key !== "simples" || !MapCfg.labels) return;
    const map = this.map, z = Math.round(map.getZoom()), b = map.getBounds().pad(.05), sz = map.getSize(), occ = new Set(), cell = 12;
    const place = (lat, lon, text, cls) => {
      const pt = map.latLngToContainerPoint([lat, lon]); if (cls.includes("has")) pt.y += 24; if (pt.x < 0 || pt.y < 0 || pt.x > sz.x || pt.y > sz.y) return false;
      const w = text.length * (cls === "ct" ? 8.5 : 7) + 14, x0 = Math.floor((pt.x - w / 2) / cell), x1 = Math.floor((pt.x + w / 2) / cell), y0 = Math.floor((pt.y - 10) / cell), y1 = Math.floor((pt.y + 10) / cell);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) if (occ.has(x + "," + y)) return false;
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) occ.add(x + "," + y);
      L.marker([lat, lon], { pane: "lbl", interactive: false, keyboard: false, icon: L.divIcon({ className: "", iconSize: [0, 0], html: `<span class="pv-lbl ${cls}">${esc(text)}</span>` }) }).addTo(this.labels);
      return true;
    };
    const named = new Set();
    for (const c of this.photoCities) if (b.contains([c.lat, c.lon]) && place(c.lat, c.lon, c.name, "city has")) named.add(c.name);
    if (z < 8) for (const c of CLBL) {
      if (!b.contains([c.lat, c.lon])) continue;
      const p1 = map.latLngToContainerPoint([c.b[0][1], c.b[0][0]]), p2 = map.latLngToContainerPoint([c.b[1][1], c.b[1][0]]);
      if (Math.abs(p2.x - p1.x) < 60 || Math.abs(p2.x - p1.x) > sz.x * 6) continue;
      place(c.lat, c.lon, c.name, "ct");
    }
    const thr = POPTHR[Math.min(POPTHR.length - 1, Math.max(0, z))] || 0; let n = 0;
    for (const c of CDB) { if (c[3] < thr || n > (this.mini ? 30 : 110)) break; if (named.has(c[0]) || !b.contains([c[4], c[5]])) continue; if (place(c[4], c[5], c[0], "city")) n++; }
  }
  fit(locs, opt = {}) {
    const lls = locs.map(l => [l.lat, l.lon]);
    if (!lls.length) { this.map.setView([10, 0], 2, { animate: false }); return; }
    if (lls.length === 1) { this.map.setView(lls[0], opt.maxZoom || 13, { animate: !!opt.animate }); return; }
    this.map.fitBounds(L.latLngBounds(lls), { padding: [40, 40], maxZoom: opt.maxZoom || 13, animate: !!opt.animate });
  }
}
function tilesBlocked() {
  if (TILES_BLOCKED) return; TILES_BLOCKED = true;
  toast("Os mapas online não carregaram (sem internet ou bloqueados aqui). Usando o mapa simples, que funciona offline.");
  MapView.gm && MapView.gm.setStyle(); Trip.gm && Trip.gm.setStyle(); MapView.renderCfg();
}
function yearColor() {
  const a = css("--accent") || "#1a64e0", b = css("--stamp") || "#e0561d";
  const ys = state.V.length ? state.V.map(p => p.date.getFullYear()) : [2020];
  const lo = d3.min(ys), hi = d3.max(ys), s = d3.scaleLinear().domain([lo, hi === lo ? lo + 1 : hi]).range([0, 1]).clamp(true), i = d3.interpolateHcl(a, b);
  return { fn: y => i(s(y)), lo, hi, a, b, mid: i(.5) };
}

/* paradas de uma viagem: fotos seguidas no mesmo lugar viram uma parada numerada */
function tripStops(t) {
  const out = [];
  for (const p of t.ps) {
    const l = loc(p); if (!l) continue;
    const name = placeName(l), last = out[out.length - 1];
    if (last && last.name === name) { last.ps.push(p); last.b = p.date; last.sl += l.lat; last.so += l.lon; continue; }
    out.push({ name, ps: [p], a: p.date, b: p.date, sl: l.lat, so: l.lon });
  }
  for (const s of out) { s.lat = s.sl / s.ps.length; s.lon = s.so / s.ps.length; }
  return out;
}
const tripKey = t => t.key;

/* período no mapa: controle deslizante com "passar o tempo" */
const MapTime = {
  mode: LS.get("pv-mapa-tempo", "mes"), pos: -1, keys: [], unit: "mes", timer: null,
  key(p) { return this.unit === "dia" ? dayNum(p.date) : p.date.getFullYear() * 12 + p.date.getMonth(); },
  build() {
    const b = MapView.base(), r = $("#mtRange");
    this.unit = b.length && b[b.length - 1].date - b[0].date < 62 * 864e5 ? "dia" : "mes";
    const m = new Map(); for (const p of b) { const k = this.key(p); if (!m.has(k)) m.set(k, p.date); }
    this.keys = [...m.entries()].sort((x, y) => x[0] - y[0]);
    if (this.pos >= this.keys.length) this.pos = -1;
    $("#mTime").hidden = this.keys.length < 2;
    r.max = this.keys.length; r.value = this.pos < 0 ? this.keys.length : this.pos;
    const tk = $("#mtTicks"); tk.innerHTML = "";
    const lab = d => this.unit === "dia" ? `${d.getDate()} ${MES[d.getMonth()]}` : String(d.getFullYear());
    const firsts = []; let last = null;
    this.keys.forEach(([, d], i) => { const t = lab(d); if (t !== last) { firsts.push([t, i]); last = t; } });
    const step = Math.ceil(firsts.length / 8);
    firsts.forEach(([t, i], k) => { if (k % step) return; const s = document.createElement("span"); s.style.left = (i / Math.max(1, this.keys.length) * 100) + "%"; s.textContent = t; tk.appendChild(s); });
    this.upd();
  },
  apply(b) {
    if (this.pos < 0 || !this.keys[this.pos]) return b;
    const k = this.keys[this.pos][0];
    return b.filter(p => this.mode === "acum" ? this.key(p) <= k : this.key(p) === k);
  },
  label() {
    if (this.pos < 0 || !this.keys[this.pos]) return "Todas as datas";
    const d = this.keys[this.pos][1], t = this.unit === "dia" ? fDay.format(d) + " de " + d.getFullYear() : fMonth.format(d);
    return (this.mode === "acum" ? "Até " : "") + (this.mode === "acum" ? t : cap(t));
  },
  upd() {
    const n = MapView.gm ? MapView.items().length : 0;
    $("#mtLbl").innerHTML = `${esc(this.label())}<small>${plural(n, "item no mapa", "itens no mapa")}</small>`;
    document.querySelectorAll("#mtMode button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === this.mode));
    $("#mtPlay").innerHTML = ic(this.timer ? "pause" : "play") + (this.timer ? "Pausar" : "Passar o tempo");
  },
  set(pos, keepTimer) {
    if (!keepTimer) this.stop();
    this.pos = pos >= this.keys.length || pos < 0 ? -1 : pos;
    $("#mtRange").value = this.pos < 0 ? this.keys.length : this.pos;
    if (MapView.gm) { MapView.sel = null; MapView.drawData(); MapView.legend(); MapView.side(null); }
    this.upd();
  },
  play() {
    if (this.timer) { this.stop(); return; }
    if (!this.keys.length) return;
    if (this.pos < 0 || this.pos >= this.keys.length - 1) this.pos = -1;
    const ms = Math.max(350, Math.min(1500, 60000 / this.keys.length));
    const tick = () => {
      if (this.pos + 1 >= this.keys.length) { this.stop(); return; }
      this.set(this.pos + 1, true); this.timer = setTimeout(tick, ms); this.upd();
    };
    this.timer = setTimeout(tick, 10); this.upd();
  },
  stop() { clearTimeout(this.timer); this.timer = null; this.upd(); },
  setMode(m) { this.mode = m; LS.set("pv-mapa-tempo", m); this.set(this.pos); }
};

const MapView = {
  gm: null, layer: null, trail: null, route: null, cl: null, sel: null, dirty: true, thumbs: false, trip: null, tab: "lugares", keepView: false, visited: new Map(),
  ensure() {
    if (typeof L === "undefined") { $("#mapEl").innerHTML = '<div class="mapnote">O mapa não carregou. Verifique a internet e recarregue a página.</div>'; return false; }
    if (!this.gm) {
      this.gm = new GeoMap($("#mapEl"), false); this.gm.setStyle();
      this.gm.map.on("click", e => { if (MapCfg.mode === "calor") this.pickNear(e.latlng); });
      this.gm.map.on("moveend", () => {
        const t = this.wantThumbs();
        if (t !== this.thumbs || (t && MapCfg.mode === "pontos")) this.drawData(); else if (t) setTimeout(observeThumbs, 50);
      });
    }
    this.gm.map.invalidateSize(); return true;
  },
  wantThumbs() { return MapCfg.miniaturas && MapCfg.mode !== "calor" && this.gm.map.getZoom() >= THUMB_Z; },
  base() { return geoV().filter(p => MapCfg.est || p.lat != null); },
  items() { return MapTime.apply(this.base()); },
  render(refit) {
    if (refit) this.dirty = true;
    if (state.view !== "mapa" || !this.ensure()) return;
    MapTime.build(); this.tripOptions();
    this.drawData();
    if (this.dirty) { if (this.keepView) this.keepView = false; else this.gm.fit(this.items().map(loc), { maxZoom: 12 }); this.dirty = false; }
    this.legend(); this.side(this.sel); this.updArea(); MapTime.upd();
  },
  colorFn() {
    const yc = yearColor(), c1 = css("--accent"), c2 = css("--stamp");
    if (MapCfg.color === "tipo") return p => p.video ? c2 : c1;
    if (MapCfg.color === "unica") return () => c2;
    return p => yc.fn(p.date.getFullYear());
  },
  inView(ps) { const b = this.gm.map.getBounds(), box = { s: b.getSouth(), n: b.getNorth(), w: b.getWest(), e: b.getEast() };
    return ps.filter(p => { const l = loc(p); return inBox(box, l.lat, l.lon); }); },
  openThumb(p) { LB.open(p.id, this.inView(this.items()).sort((a, b) => a.date - b.date)); },
  thumbIcon(p, est, color, n) {
    const s = n ? 56 : 46;
    return L.divIcon({ className: "", iconSize: [s, s], html: `<span class="pv-th${n ? " big" : ""}${est ? " est" : ""}" style="border-color:${color}">${thumbEl(p)}${n ? `<b>${fmtK(n)}</b>` : ""}</span>` });
  },
  drawData() {
    const map = this.gm.map;
    for (const k of ["layer", "trail", "route"]) if (this[k]) { map.removeLayer(this[k]); this[k] = null; }
    const ps = this.items(), col = this.colorFn(), th = this.thumbs = this.wantThumbs();
    const cities = new Map(); for (const p of ps) { const l = loc(p); if (l.place.city && !cities.has(l.place.city)) cities.set(l.place.city, { name: l.place.city, lat: l.place.clat, lon: l.place.clon }); }
    this.gm.photoCities = [...cities.values()];
    this.paintCountries(ps);
    if (MapCfg.mode === "calor" && L.heatLayer) {
      this.layer = L.heatLayer(ps.map(p => { const l = loc(p); return [l.lat, l.lon, .7]; }), { radius: 24, blur: 18, minOpacity: .35, maxZoom: 13 }).addTo(map);
    } else if (MapCfg.mode === "pontos") {
      const g = L.layerGroup();
      if (th) {
        const b = map.getBounds().pad(.3), box = { s: b.getSouth(), n: b.getNorth(), w: b.getWest(), e: b.getEast() };
        for (const p of ps.filter(p => { const l = loc(p); return inBox(box, l.lat, l.lon); }).slice(-THUMB_MAX)) { const l = loc(p);
          L.marker([l.lat, l.lon], { keyboard: false, icon: this.thumbIcon(p, l.est, col(p)) }).on("click", () => this.openThumb(p)).addTo(g); }
      } else for (const p of ps) { const l = loc(p);
        L.circleMarker([l.lat, l.lon], { renderer: this.gm.canvas, radius: 6, color: "#fff", weight: 1.5, fillColor: col(p), fillOpacity: l.est ? .5 : .95, dashArray: l.est ? "3 2" : null })
          .on("click", () => this.showPs([p])).addTo(g); }
      this.layer = g.addTo(map);
    } else {
      const g = L.markerClusterGroup({ showCoverageOnHover: false, chunkedLoading: true, spiderfyOnMaxZoom: true, maxClusterRadius: th ? 60 : 50,
        iconCreateFunction: cl => { const ch = cl.getAllChildMarkers(), n = ch.length, mid = ch[Math.floor(n / 2)].p, est = ch.every(m => m.est);
          if (th) { const cover = (ch.find(m => m.p.thumb && !m.p.video) || ch[Math.floor(n / 2)]).p; return this.thumbIcon(cover, est, col(mid), n); }
          const s = n < 10 ? 30 : n < 100 ? 38 : n < 1000 ? 46 : 54;
          return L.divIcon({ className: "", iconSize: [s, s], html: `<div class="pv-cl${est ? " est" : ""}" style="width:${s}px;height:${s}px;background:${col(mid)}">${fmtK(n)}</div>` }); } }).addTo(map);
      /* o grupo entra no mapa antes dos marcadores: assim o agrupamento roda em blocos e não trava com dezenas de milhares de fotos */
      const ms = ps.map(p => { const l = loc(p);
        const m = L.marker([l.lat, l.lon], { keyboard: false, icon: th ? this.thumbIcon(p, l.est, col(p)) : L.divIcon({ className: "", iconSize: [12, 12], html: `<i class="pv-dot${l.est ? " est" : ""}" style="background:${col(p)}"></i>` }) });
        m.p = p; m.est = l.est; m.on("click", () => th ? this.openThumb(p) : this.showPs([p])); return m; });
      g.addLayers(ms);
      g.on("clusterclick", e => this.showPs(e.layer.getAllChildMarkers().map(m => m.p)));
      if (th) g.on("animationend spiderfied", () => setTimeout(observeThumbs, 50));
      this.layer = g;
    }
    this.empty(ps.length);
    if (MapCfg.trail && ps.length > 1) this.trail = L.polyline(ps.map(p => { const l = loc(p); return [l.lat, l.lon]; }), { color: css("--stamp"), weight: 2, dashArray: "4 6", opacity: .85, interactive: false }).addTo(map);
    this.drawRoute();
    this.gm.updLabels();
    if (th) setTimeout(observeThumbs, 300);
  },
  empty(n) {
    const el = $("#mapEmpty"); el.hidden = n > 0; if (n) return;
    el.innerHTML = !state.photos.length ? emptyHTML("map", "Nenhuma foto ainda", "Abra a pasta das suas fotos para vê-las no mapa.", openDirBtn())
      : !state.V.length ? emptyHTML("search-x", "Nada com esses filtros", "Tente outra busca ou tire alguns filtros.", clearFiltersBtn())
      : emptyHTML("map-pin-off", "Nenhuma foto com local", "As fotos mostradas não têm GPS nem uma foto próxima no tempo com GPS. Elas continuam na linha do tempo.");
  },
  /* países visitados: pinta os países que têm fotos e guarda a primeira e a última visita */
  paintCountries(ps) {
    const map = this.gm.map, st = new Map();
    for (const p of ps) { const l = loc(p), cc = l.place.cc; if (!cc) continue;
      let s = st.get(cc); if (!s) st.set(cc, s = { cc, name: l.place.country || ccName(cc) || cc, n: 0, first: p.date, last: p.date, ps: [] });
      s.n++; s.ps.push(p); if (p.date < s.first) s.first = p.date; if (p.date > s.last) s.last = p.date; }
    this.visited = st;
    if (this.cl) { map.removeLayer(this.cl); this.cl = null; }
    if (!MapCfg.paises || !landFC) return;
    const c = css("--stamp"), feats = countries.filter(f => f.a2 && st.has(f.a2));
    if (!feats.length) return;
    this.cl = L.geoJSON({ type: "FeatureCollection", features: feats }, { pane: "visit", renderer: this.gm.visitCanvas,
      style: () => ({ fillColor: c, fillOpacity: .18, color: c, weight: 1.2, opacity: .7 }),
      onEachFeature: (f, lay) => lay.on("click", () => { if (MapCfg.mode === "calor") return; const s = this.visited.get(f.a2); if (s) { this.tab = "paises"; this.showPs(s.ps); } }) }).addTo(map);
  },
  curTrip() { return this.trip ? state.trips.find(t => tripKey(t) === this.trip) || null : null; },
  tripOptions() {
    const el = $("#mapTrip"), ts = state.trips.slice().reverse();
    if (this.trip && !this.curTrip()) this.trip = null;
    el.hidden = !ts.length;
    el.innerHTML = `<option value="">Rota de uma viagem…</option>` + ts.map(t => `<option value="${tripKey(t)}">${esc(t.name)} · ${esc(t.when)}</option>`).join("");
    el.value = this.trip || "";
  },
  setTrip(k) {
    this.trip = k || null; this.sel = null;
    this.drawData(); this.side(null); this.legend(); $("#mapTrip").value = this.trip || "";
    const t = this.curTrip(); if (t) this.gm.fit(tripStops(t), { maxZoom: 12, animate: true });
  },
  drawRoute() {
    const t = this.curTrip(); if (!t) return;
    const stops = tripStops(t), g = L.layerGroup(), c = css("--stamp");
    if (stops.length > 1) L.polyline(stops.map(s => [s.lat, s.lon]), { color: c, weight: 3, opacity: .9, interactive: false }).addTo(g);
    stops.forEach((s, i) => L.marker([s.lat, s.lon], { zIndexOffset: 2000, keyboard: false, title: `${i + 1}. ${s.name}`,
      icon: L.divIcon({ className: "", iconSize: [26, 26], html: `<b class="pv-stop">${i + 1}</b>` }) })
      .bindTooltip(`${i + 1}. ${esc(s.name)} · ${esc(dRange(s.a, s.b))} · ${plural(s.ps.length, "item", "itens")}`, { direction: "top", offset: [0, -12] })
      .on("click", () => this.showPs(s.ps)).addTo(g));
    this.route = g.addTo(this.gm.map);
  },
  pickNear(ll) {
    const map = this.gm.map, c = map.latLngToContainerPoint(ll);
    const ps = this.items().filter(p => { const l = loc(p); return map.latLngToContainerPoint([l.lat, l.lon]).distanceTo(c) < 30; });
    if (ps.length) this.showPs(ps);
  },
  showPs(ps) { this.sel = ps.slice().sort((a, b) => a.date - b.date); this.side(this.sel); },
  legend() {
    const el = $("#legend"), n = this.items().length; el.hidden = !n || MapCfg.mode === "calor"; if (el.hidden) return;
    const yc = yearColor(), est = MapCfg.est ? `<span><i class="k dash"></i>local estimado</span>` : "";
    const cty = MapCfg.paises && this.visited.size ? `<span><i class="k cty"></i>país visitado</span>` : "";
    const route = this.curTrip() ? `<span><i class="k" style="background:var(--stamp)"></i>paradas da viagem</span>` : "";
    if (MapCfg.color === "ano") el.innerHTML = `<span>Cor = ano da foto</span><div class="ramp" style="background:linear-gradient(90deg,${yc.a},${yc.mid},${yc.b})"></div><div class="ends"><span>${yc.lo}</span><span>${yc.hi}</span></div>${est}${cty}${route}`;
    else if (MapCfg.color === "tipo") el.innerHTML = `<span><i class="k" style="background:var(--cyan)"></i>foto</span><span><i class="k" style="background:var(--stamp)"></i>vídeo</span>${est}${cty}${route}`;
    else el.innerHTML = (est + cty + route) || "<span>Fotos</span>";
  },
  side(ps) {
    const el = $("#mapSide");
    if (!ps || !ps.length) { const t = this.curTrip(); return t ? this.sideTrip(el, t) : this.sideHome(el); }
    const pl = topPlaces(ps, 2), a = ps[0].date, b = ps[ps.length - 1].date;
    el.innerHTML = `<span class="eyebrow">${plural(ps.length, "item", "itens")} · ${esc(dRange(a, b))}</span>
      <h3>${esc(joinPt(pl) || "Neste ponto")}</h3>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn mini" type="button" id="selZoom">${ic("zoom-in")}Aproximar</button><button class="btn mini" type="button" id="selTrip">${ic("play")}Reproduzir</button><button class="btn mini ghost" type="button" id="selBack">${ic("arrow-left")}Voltar</button></div>
      <div class="list" id="sideList"></div>`;
    vgrid($("#sideList"), ps, "xmapa");
    $("#selZoom").onclick = () => this.gm.fit(ps.map(loc), { maxZoom: 16, animate: true });
    $("#selBack").onclick = () => { this.sel = null; this.side(null); };
    $("#selTrip").onclick = () => { Trip.customFrom(ps); };
    observeThumbs();
  },
  sideHome(el) {
    const geo = this.items(), real = geo.filter(p => p.lat != null).length, no = state.V.length - geoV().length, vs = [...this.visited.values()].sort((a, b) => a.first - b.first);
    const tabs = `<div class="seg" role="group" aria-label="Lista"><button type="button" data-tab="lugares" aria-pressed="${this.tab === "lugares"}">Lugares</button><button type="button" data-tab="paises" aria-pressed="${this.tab === "paises"}">Países (${vs.length})</button></div>`;
    let body;
    if (this.tab === "paises") {
      body = vs.length ? `<p class="note">Países com fotos, na ordem da primeira visita. Toque para ver as fotos.</p><div class="sidelist">${vs.map(s => `<button class="crow" type="button" data-cc="${esc(s.cc)}"><b>${esc(s.name)}</b><span class="val">${fNum.format(s.n)}</span>
        <small>${dayKey(s.first) === dayKey(s.last) ? "Visita em " + esc(dShort(s.first)) : `Primeira visita: ${esc(dShort(s.first))}<br>Última visita: ${esc(dShort(s.last))}`}</small></button>`).join("")}</div>` : emptyHTML("globe", "Nenhum país neste período", "", "", "sm");
    } else {
      const pl = d3.rollups(geo, v => v.length, p => placeName(loc(p))).sort((a, b) => b[1] - a[1]).slice(0, 12);
      body = `<p class="note">${fNum.format(real)} com GPS${geo.length - real ? ` e ${fNum.format(geo.length - real)} com local estimado pela foto mais próxima no tempo` : ""}. Clique num círculo ou num lugar abaixo.</p>
        <div class="hbars sidelist">${pl.map(([n, c]) => `<button class="prow" type="button" data-place="${esc(n)}"><span class="lab">${esc(n)}</span><span class="val">${fNum.format(c)}</span><span class="track"><i style="width:${c / pl[0][1] * 100}%"></i></span></button>`).join("")}</div>
        ${no ? `<p class="note">${plural(no, "item não tem", "itens não têm")} local e aparecem só na linha do tempo.</p>` : ""}`;
    }
    el.innerHTML = `<span class="eyebrow">${esc(MapTime.label())}</span><h3>${plural(geo.length, "item no mapa", "itens no mapa")}</h3>${tabs}${body}`;
    el.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { this.tab = b.dataset.tab; this.side(null); });
    el.querySelectorAll("[data-place]").forEach(b => b.onclick = () => this.focusPlace(b.dataset.place));
    el.querySelectorAll("[data-cc]").forEach(b => b.onclick = () => { const s = this.visited.get(b.dataset.cc); if (s) { this.gm.fit(s.ps.map(loc), { maxZoom: 10, animate: true }); this.showPs(s.ps); } });
  },
  sideTrip(el, t) {
    const stops = tripStops(t);
    el.innerHTML = `<span class="eyebrow">Rota da viagem · ${esc(t.when)}</span><h3>${esc(t.name)}</h3>
      <p class="note">${plural(stops.length, "parada", "paradas")} em ordem de data, ligadas pela linha laranja. Toque numa parada para ver as fotos.</p>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn mini" type="button" id="rtPlay">${ic("play")}Reproduzir viagem</button><button class="btn mini ghost" type="button" id="rtClose">${ic("x")}Fechar rota</button></div>
      <ol class="stops">${stops.map((s, i) => `<li><button type="button" data-stop="${i}"><span class="num">${i + 1}</span><b>${esc(s.name)}</b><span class="val">${s.ps.length}</span><small>${esc(dRange(s.a, s.b))}${s.ps.length > 1 && dayKey(s.a) === dayKey(s.b) ? ` · ${fTime.format(s.a)}–${fTime.format(s.b)}` : ""}</small></button></li>`).join("")}</ol>`;
    $("#rtPlay").onclick = () => Trip.playTrip(t.i);
    $("#rtClose").onclick = () => this.setTrip(null);
    el.querySelectorAll("[data-stop]").forEach(b => b.onclick = () => { const s = stops[+b.dataset.stop]; this.gm.fit(s.ps.map(loc), { maxZoom: 14, animate: true }); this.showPs(s.ps); });
  },
  /* filtro "Ver só as fotos desta área" */
  updArea() {
    const on = !!state.filter.area, b = $("#btnArea");
    b.setAttribute("aria-pressed", on); $("span", b).textContent = on ? "Mostrar todas as áreas" : "Ver só as fotos desta área";
  },
  toggleArea() {
    if (state.filter.area) { state.filter.area = null; this.keepView = true; renderAll(); toast("Mostrando fotos de todos os lugares de novo."); return; }
    if (!this.gm) return;
    const b = this.gm.map.getBounds(), area = { s: b.getSouth(), n: b.getNorth(), w: b.getWest(), e: b.getEast() };
    const inside = this.base().filter(p => { const l = loc(p); return inBox(area, l.lat, l.lon); });
    if (!inside.length) { toast("Não há fotos nesta parte do mapa. Afaste o mapa ou mova para outro lugar."); return; }
    area.label = joinPt(topPlaces(inside, 2)) || "área do mapa";
    state.filter.area = area; this.keepView = true; Trip.stop(); Trip.i = 0; renderAll();
    toast(`Mostrando só ${plural(state.V.length, "item", "itens")} desta área em todo o app. Toque de novo no botão para voltar.`);
  },
  focusPlace(name) {
    const ps = this.items().filter(p => placeName(loc(p)) === name);
    if (!ps.length) return;
    this.gm.fit(ps.map(loc), { maxZoom: 14, animate: true }); this.showPs(ps);
  },
  focus(p) {
    this.sel = [p]; this.dirty = false; go("mapa");
    requestAnimationFrame(() => { if (!this.ensure()) return; const l = loc(p); this.gm.map.setView([l.lat, l.lon], 15); this.side(this.sel); });
  },
  applyCfg(styleChanged) {
    LS.set(CFG_KEY, MapCfg);
    if (styleChanged) { this.gm && this.gm.setStyle(); Trip.gm && Trip.gm.setStyle(); }
    if (this.gm) { this.drawData(); this.legend(); this.side(this.sel); }
    this.renderCfg();
  },
  renderCfg() {
    const el = $("#mapCfg"); if (el.hidden) return;
    const segB = (k, v, t, dis) => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${MapCfg[k] === v}"${dis ? " disabled" : ""}>${t}</button>`;
    const chk = (k, t, s) => `<label class="check"><input type="checkbox" data-c="${k}"${MapCfg[k] ? " checked" : ""}><span>${t}${s ? `<small>${s}</small>` : ""}</span></label>`;
    el.innerHTML = `<div class="hd"><b>Configurar mapa</b><button class="btn mini ghost icon" type="button" id="cfgClose" aria-label="Fechar" title="Fechar (Esc)">${ic("x")}</button></div>
      <div class="grpc"><span class="eyebrow">Estilo</span><div class="stylepick">${Object.entries(TILE).map(([k, t]) => `<button type="button" data-style="${k}" aria-pressed="${(TILES_BLOCKED ? "simples" : MapCfg.style) === k}"${TILES_BLOCKED && !t.offline ? " disabled" : ""}><span class="sw ${k}"></span>${t.name}</button>`).join("")}</div>
        <p class="note">${TILES_BLOCKED ? "Os estilos online não carregaram aqui. Eles precisam de internet e funcionam no arquivo baixado ou no site do GitHub." : "“Do tema” usa o mapa Claro ou o Escuro, igual ao tema do app. Os estilos online precisam de internet; o Simples funciona offline."}</p></div>
      <div class="grpc"><span class="eyebrow">Como mostrar as fotos</span><div class="seg">${segB("mode", "agrupar", "Agrupadas")}${segB("mode", "pontos", "Pontos")}${segB("mode", "calor", "Mapa de calor", !L.heatLayer)}</div></div>
      <div class="grpc"><span class="eyebrow">Cor dos pontos</span><div class="seg">${segB("color", "ano", "Por ano", MapCfg.mode === "calor")}${segB("color", "tipo", "Foto / vídeo", MapCfg.mode === "calor")}${segB("color", "unica", "Uma cor", MapCfg.mode === "calor")}</div></div>
      <div class="grpc"><span class="eyebrow">Mostrar</span>
        ${chk("labels", "Nomes de países e cidades")}
        ${chk("paises", "Pintar os países visitados", "Países onde você tem fotos ficam coloridos")}
        ${chk("miniaturas", "Miniaturas das fotos de perto", "Com o mapa bem aproximado, as fotos aparecem no lugar dos pontos")}
        ${chk("est", "Fotos com local estimado", "Fotos sem GPS ganham o local da foto mais próxima no tempo")}
        ${chk("trail", "Trajeto entre as fotos", "Linha tracejada ligando as fotos em ordem de data")}</div>
      <button class="btn mini ghost" type="button" id="cfgReset">Restaurar padrão</button>`;
    el.querySelectorAll("[data-style]").forEach(b => b.onclick = () => { MapCfg.style = b.dataset.style; this.applyCfg(true); });
    el.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { MapCfg[b.dataset.k] = b.dataset.v; this.applyCfg(false); });
    el.querySelectorAll("[data-c]").forEach(c => c.onchange = () => { MapCfg[c.dataset.c] = c.checked; if (c.dataset.c === "est") MapTime.build(); this.applyCfg(c.dataset.c === "labels"); });
    $("#cfgClose").onclick = () => toggleCfg(false);
    $("#cfgReset").onclick = () => { Object.assign(MapCfg, CFG_DEF); this.applyCfg(true); };
  }
};
function toggleCfg(on) { const el = $("#mapCfg"); el.hidden = !on; $("#btnCfg").setAttribute("aria-expanded", on); if (on) MapView.renderCfg(); }

/* busca de lugares */
let CDB_N = null;
const Search = {
  act: -1, res: [],
  run(q) {
    const box = $("#sres"); q = norm(q.trim());
    if (q.length < 2) { box.hidden = true; return; }
    if (!CDB_N) CDB_N = CDB.map(c => norm(c[0]) + (c[6] ? "|" + norm(c[6]) : ""));
    const mine = d3.rollups(MapView.items(), v => v, p => placeName(loc(p))).filter(([n]) => norm(n).includes(q)).sort((a, b) => b[1].length - a[1].length).slice(0, 4)
      .map(([n, ps]) => ({ name: n, sub: plural(ps.length, "foto", "fotos"), ps }));
    const seen = new Set(mine.map(m => norm(m.name))), others = [];
    for (let i = 0; i < CDB.length && others.length < 7; i++) {
      const s = CDB_N[i]; if (!(s.startsWith(q) || s.includes("|" + q) || (q.length >= 4 && s.includes(q)))) continue;
      const c = CDB[i]; if (seen.has(norm(c[0]))) continue; seen.add(norm(c[0]));
      others.push({ name: c[0], sub: c[1] === "BR" ? (UF[c[2]] || "Brasil") : ccName(c[1]), lat: c[4], lon: c[5] });
    }
    this.res = [...mine, ...others]; this.act = -1;
    if (!this.res.length) { box.innerHTML = '<div class="h note">Nenhum lugar encontrado.</div>'; box.hidden = false; return; }
    box.innerHTML = (mine.length ? '<div class="h eyebrow">Com suas fotos</div>' : "") + mine.map((r, i) => `<button type="button" data-i="${i}">${esc(r.name)}<small>${esc(r.sub)}</small></button>`).join("") +
      (others.length ? '<div class="h eyebrow">Cidades</div>' : "") + others.map((r, i) => `<button type="button" data-i="${i + mine.length}">${esc(r.name)}<small>${esc(r.sub || "")}</small></button>`).join("");
    box.querySelectorAll("[data-i]").forEach(b => b.onmousedown = e => { e.preventDefault(); this.pick(+b.dataset.i); });
    box.hidden = false;
  },
  pick(i) {
    const r = this.res[i]; if (!r || !MapView.gm) return;
    $("#sres").hidden = true; $("#mapSearch").value = r.name;
    if (r.ps) { MapView.gm.fit(r.ps.map(loc), { maxZoom: 14, animate: true }); MapView.showPs(r.ps); }
    else MapView.gm.map.flyTo([r.lat, r.lon], 11, { duration: .8 });
  },
  key(e) {
    const bs = [...$("#sres").querySelectorAll("[data-i]")]; if (!bs.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); this.act = (this.act + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length; bs.forEach((b, i) => b.classList.toggle("act", i === this.act)); }
    else if (e.key === "Enter") { e.preventDefault(); this.pick(this.act >= 0 ? +bs[this.act].dataset.i : +bs[0].dataset.i); }
    else if (e.key === "Escape") $("#sres").hidden = true;
  }
};

/* ---------- viagem no tempo ---------- */
const Trip = {
  i: 0, timer: null, gm: null, front: "stA", urls: [], L: [], scope: null, startAt: null, customIds: null,
  delay() { return +$("#pSpeed").value; },
  buildScope() {
    const V = state.V, sel = $("#scSel");
    const years = d3.groups(V, p => p.date.getFullYear()).reverse(), months = d3.groups(V, p => p.date.getFullYear() * 12 + p.date.getMonth()).reverse();
    const valid = new Set(["all", "custom"]); let html = `<option value="all">Tudo (${fNum.format(V.length)} itens)</option>`;
    if (this.customIds) { html += `<option value="pick">Lugar escolhido no mapa (${this.customIds.size})</option>`; valid.add("pick"); }
    if (state.trips.length) html += `<optgroup label="Viagens">${state.trips.slice().reverse().map(t => { valid.add("trip:" + t.i); return `<option value="trip:${t.i}">${esc(t.name)} · ${esc(t.when)} (${t.ps.length})</option>`; }).join("")}</optgroup>`;
    html += `<optgroup label="Anos">${years.map(([y, ps]) => { valid.add("year:" + y); return `<option value="year:${y}">${y} (${ps.length})</option>`; }).join("")}</optgroup>`;
    html += `<optgroup label="Meses">${months.map(([k, ps]) => { valid.add("month:" + k); return `<option value="month:${k}">${esc(cap(fMonth.format(new Date(Math.floor(k / 12), k % 12, 1))))} (${ps.length})</option>`; }).join("")}</optgroup>`;
    html += `<option value="custom">Escolher período…</option>`;
    sel.innerHTML = html;
    if (!this.scope || !valid.has(this.scope)) {
      const multi = state.trips.filter(t => dayNum(t.b) > dayNum(t.a)), t = multi[multi.length - 1] || state.trips[state.trips.length - 1];
      this.scope = t ? "trip:" + t.i : months.length ? "month:" + months[0][0] : "all";
    }
    sel.value = this.scope; $("#scCustom").hidden = this.scope !== "custom";
    $("#scPace").value = LS.get("pv-ritmo", "h3");
  },
  compute() {
    const [kind, val] = this.scope.split(":"); let base = state.V;
    if (kind === "trip") { const t = state.trips.find(t => t.i === +val); base = t ? t.ps : []; }
    else if (kind === "year") base = base.filter(p => p.date.getFullYear() === +val);
    else if (kind === "month") base = base.filter(p => p.date.getFullYear() * 12 + p.date.getMonth() === +val);
    else if (kind === "pick" && this.customIds) base = base.filter(p => this.customIds.has(p.id));
    else if (kind === "custom") { const a = $("#scFrom").value, b = $("#scTo").value;
      base = base.filter(p => (!a || p.date >= new Date(a + "T00:00")) && (!b || p.date <= new Date(b + "T23:59:59"))); }
    if (!$("#scVid").checked) base = base.filter(p => !p.video);
    const pace = $("#scPace").value; let out = base;
    if (pace === "h1" || pace === "h3") {
      const k = pace === "h1" ? 1 : 3; out = [];
      for (const [, ps] of d3.groups(base, p => p.mom)) { const ph = ps.filter(p => !p.video); out.push(...pickEven(ph.length >= Math.min(k, ps.length) ? ph : ps, k)); }
      out.sort((a, b) => a.date - b.date);
    } else if (pace === "d10") { out = []; for (const [, ps] of d3.groups(base, p => dayKey(p.date))) out.push(...pickEven(ps, 10)); }
    this.L = out;
    $("#scEst").innerHTML = out.length ? `<b>${plural(out.length, "foto", "fotos")}</b>${out.length < base.length ? ` de ${fNum.format(base.length)}` : ""}<br>${out.length * this.delay() < 60000 ? "menos de 1 min" : "cerca de " + fmtETA(out.length * this.delay())}` : "Nada neste período";
  },
  render() {
    this.buildScope(); this.compute();
    const L = this.L, r = $("#pRange");
    r.max = Math.max(0, L.length - 1);
    if (this.startAt) { const t = +this.startAt.date; let bi = 0, bd = Infinity; L.forEach((p, i) => { const d = Math.abs(p.date - t); if (d < bd) { bd = d; bi = i; } }); this.i = bi; this.startAt = null; }
    if (this.i > L.length - 1) this.i = 0;
    const tk = $("#pTicks"); tk.innerHTML = "";
    if (L.length > 1) {
      const span = L[L.length - 1].date - L[0].date, byYear = span > 400 * 864e5;
      const gs = d3.groups(L.map((p, i) => [byYear ? p.date.getFullYear() : dShort(p.date).replace(/ \d{4}$/, ""), i]), d => d[0]);
      const step = Math.ceil(gs.length / 7);
      gs.forEach(([lab, a], k) => { if (k % step) return; const s = document.createElement("span"); s.style.left = (a[0][1] / (L.length - 1) * 100) + "%"; s.textContent = lab; tk.appendChild(s); });
    }
    if (state.view === "viagem") { this.ensureMap(); this.drawRoute(); this.show(this.i, true); }
  },
  ensureMap() {
    if (typeof L === "undefined") return;
    if (!this.gm) { this.gm = new GeoMap($("#miniEl"), true); this.gm.setStyle(); }
    this.gm.map.invalidateSize();
  },
  drawRoute() {
    if (!this.gm) return; const map = this.gm.map;
    for (const k of ["route", "passed", "cur"]) if (this[k]) { map.removeLayer(this[k]); this[k] = null; }
    const lls = this.L.map(loc).filter(Boolean).map(l => [l.lat, l.lon]);
    this.route = L.layerGroup(lls.map(ll => L.circleMarker(ll, { renderer: this.gm.canvas, radius: 3, stroke: false, fillColor: css("--text-2"), fillOpacity: .45, interactive: false }))).addTo(map);
    this.passed = L.polyline([], { color: css("--stamp"), weight: 2.5, dashArray: "5 5", interactive: false }).addTo(map);
    this.cur = L.marker([0, 0], { interactive: false, keyboard: false, icon: L.divIcon({ className: "", iconSize: [18, 18], html: '<i class="pv-cur"></i>' }) });
    this.gm.photoCities = []; this.gm.fit(this.L.map(loc).filter(Boolean), { maxZoom: 11 });
  },
  async show(i, instant) {
    const L0 = this.L;
    $("#stEmpty").hidden = !!L0.length;
    if (!L0.length) { $("#tWhen").textContent = "Nada para reproduzir"; $("#tWhere").textContent = "Escolha outro período acima."; $("#tMom").textContent = ""; $("#pCount").textContent = ""; $("#stCap").textContent = ""; $("#stStamp").textContent = "";
      for (const id of ["stA", "stB"]) $("#" + id).classList.remove("on"); return; }
    this.i = Math.max(0, Math.min(L0.length - 1, i)); const p = L0[this.i], l = loc(p);
    $("#pRange").value = this.i; $("#pCount").textContent = `${this.i + 1} / ${L0.length}`;
    $("#stStamp").textContent = stamp(p.date);
    $("#tMom").textContent = p.mom ? p.mom.title : "";
    $("#tWhen").textContent = cap(fLong.format(p.date)) + " · " + fTime.format(p.date);
    $("#tWhere").textContent = (l ? l.place.label + (l.est ? " (estimado)" : "") : "sem localização") + (p.model ? " · " + p.model : "");
    $("#stCap").textContent = (p.video ? "▶ vídeo " + fmtDur(p.dur) + " · " : "") + p.name;
    if (!p.thumb && p.needThumb) ThumbQ.push(p.id);
    if (!p.file && p.fh && !p.video) { await getFile(p); if (this.L !== L0 || L0[this.i] !== p) return; }
    const src = p.video ? p.thumb : fullSrc(p);
    const back = this.front === "stA" ? "stB" : "stA", bi = $("#" + back), fi = $("#" + this.front);
    if (src) { bi.src = src; try { await bi.decode(); } catch (e) {} } else bi.removeAttribute("src");
    if (this.L !== L0 || L0[this.i] !== p) return;
    bi.classList.add("on"); fi.classList.remove("on"); this.front = back;
    this.urls.push(src); while (this.urls.length > 3) { const u = this.urls.shift(); if (u && u.startsWith("blob:") && !isKept(u)) URL.revokeObjectURL(u); }
    if (!this.gm || !this.passed) return;
    const upto = L0.slice(0, this.i + 1).map(loc).filter(Boolean);
    this.passed.setLatLngs(upto.map(x => [x.lat, x.lon]));
    const cur = upto[upto.length - 1];
    if (!cur) { this.gm.map.removeLayer(this.cur); return; }
    this.cur.setLatLng([cur.lat, cur.lon]).addTo(this.gm.map);
    const recent = upto.slice(-5), map = this.gm.map, bb = L.latLngBounds(recent.map(x => [x.lat, x.lon]));
    if (!map.getBounds().pad(-.2).contains(bb) || map.getZoom() < 4) {
      if (instant) this.gm.fit(recent, { maxZoom: 12 });
      else if (recent.length === 1) map.flyTo([cur.lat, cur.lon], Math.max(map.getZoom(), 9), { duration: Math.min(1.2, this.delay() / 1600) });
      else map.flyToBounds(bb, { padding: [40, 40], maxZoom: 12, duration: Math.min(1.2, this.delay() / 1600) });
    }
  },
  play() {
    if (this.timer) return this.stop();
    if (this.i >= this.L.length - 1) this.i = -1;
    $("#pPlay").innerHTML = ic("pause") + "Pausar";
    const tick = () => { if (this.i >= this.L.length - 1) return this.stop(); this.show(this.i + 1); this.timer = setTimeout(tick, this.delay()); };
    tick();
  },
  stop() { clearTimeout(this.timer); this.timer = null; $("#pPlay").innerHTML = ic("play") + "Reproduzir"; },
  rescope() { this.stop(); this.i = 0; this.compute(); this.render(); },
  startFrom(p) {
    const t = state.trips.find(t => t.ids.has(p.id));
    this.scope = t ? "trip:" + t.i : "month:" + (p.date.getFullYear() * 12 + p.date.getMonth());
    this.startAt = p; go("viagem");
  },
  customFrom(ps) { this.customIds = new Set(ps.map(p => p.id)); this.scope = "pick"; this.i = 0; go("viagem"); },
  playTrip(i) { this.scope = "trip:" + i; this.i = 0; go("viagem"); }
};
function isKept(u) { return state.photos.some(p => p.thumb === u || p.full === u); }
function fullSrc(p) { if (p.sample) return p.full; if (p.file && p.viewable && !p.video) return URL.createObjectURL(p.file); return p.thumb; }

/* ---------- neste dia ---------- */
function renderOnDay() {
  const inp = $("#odDate"); if (!inp.value) { const t = new Date(); inp.value = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; }
  const [Y, M, D] = inp.value.split("-").map(Number), today = new Date();
  const isToday = Y === today.getFullYear() && M === today.getMonth() + 1 && D === today.getDate();
  $("#odTitle").textContent = isToday ? "Neste dia" : "Em " + fDay.format(new Date(2000, M - 1, D));
  const L0 = state.V;
  let hits = L0.filter(p => p.date.getMonth() === M - 1 && p.date.getDate() === D), note = "";
  if (!hits.length && L0.length) {
    const doy = d => Math.round((new Date(2001, d.getMonth(), d.getDate()) - new Date(2001, 0, 1)) / 864e5), target = doy(new Date(2001, M - 1, D));
    let best = 400; for (const p of L0) { const dd = Math.abs(doy(p.date) - target), c = Math.min(dd, 365 - dd); if (c < best) best = c; }
    if (best <= 10) { hits = L0.filter(p => { const dd = Math.abs(doy(p.date) - target); return Math.min(dd, 365 - dd) === best; });
      note = `<p class="muted">Nada exatamente em ${fDay.format(new Date(2000, M - 1, D))}. Estes são os mais próximos, a ${plural(best, "dia", "dias")} de distância.</p>`; }
    else { hits = L0.filter(p => p.date.getMonth() === M - 1);
      if (hits.length) note = `<p class="muted">Nada perto desse dia. Veja o mês de ${fMonthOnly.format(new Date(2000, M - 1, 1))} em outros anos.</p>`; }
  }
  if (!hits.length) { $("#odList").innerHTML = !state.photos.length ? emptyHTML("calendar-heart", "Nenhuma foto ainda", "Quando você abrir suas fotos, aqui aparece o que você fotografou nesta data em anos anteriores.", openDirBtn())
      : !L0.length ? emptyHTML("search-x", "Nada com esses filtros", "Tente outra busca ou tire alguns filtros.", clearFiltersBtn())
      : emptyHTML("calendar-x", "Nada perto dessa data", "Escolha outro dia no calendário acima."); return; }
  $("#odList").innerHTML = note + d3.groups(hits, p => p.date.getFullYear()).sort((a, b) => b[0] - a[0]).map(([y, v]) => {
    const diff = Y - y, pl = topPlaces(v, 2), shown = v.slice(0, 40);
    const rel = diff > 0 ? `há ${plural(diff, "ano", "anos")}` : diff === 0 ? "neste ano" : `daqui a ${plural(-diff, "ano", "anos")}`;
    return `<div class="ago"><div><div class="yr">${y}</div><div class="rel">${rel}</div><div class="pl">${esc(dRange(v[0].date, v[v.length - 1].date))}${pl.length ? "<br>" + esc(pl.join(", ")) : ""}${v.length > 40 ? `<br>${v.length} itens` : ""}</div></div>
      <div class="grid" data-list="${v.map(p => p.id).join(",")}">${shown.map(p => tileHTML(p)).join("")}</div></div>`;
  }).join("");
}

/* ---------- números ---------- */
function renderStats() {
  const L0 = state.V, el = $("#stats");
  if (!L0.length) { el.innerHTML = !state.photos.length ? emptyHTML("chart-column", "Nenhuma foto ainda", "Abra a pasta das suas fotos para ver viagens, países, câmeras e cópias repetidas.", openDirBtn())
      : emptyHTML("search-x", "Nada com esses filtros", "Tente outra busca ou tire alguns filtros.", clearFiltersBtn()); return; }
  const geo = L0.filter(p => p.lat != null), est = L0.filter(p => p.est), vids = L0.filter(p => p.video), days = Math.round((L0[L0.length - 1].date - L0[0].date) / 864e5);
  let km = 0; for (let i = 1; i < geo.length; i++) km += hav(geo[i - 1].lat, geo[i - 1].lon, geo[i].lat, geo[i].lon);
  const all = L0.map(loc).filter(Boolean), cities = new Set(all.map(placeName));
  const ctr = d3.rollups(all, v => v.length, l => l.place.country).filter(x => x[0]).sort((a, b) => b[1] - a[1]);
  const byHour = d3.range(24).map(h => L0.filter(p => p.date.getHours() === h).length), mh = d3.max(byHour) || 1, hh = byHour.indexOf(mh);
  const wd = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"], byWd = d3.range(7).map(d => L0.filter(p => p.date.getDay() === d).length), mw = d3.max(byWd) || 1;
  const cams = d3.rollups(L0, v => v.length, camName).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const places = d3.rollups(all, v => v.length, placeName).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const busy = d3.rollups(L0, v => v.length, p => dayKey(p.date)).sort((a, b) => b[1] - a[1])[0];
  const busyL = busy ? L0.filter(p => dayKey(p.date) === busy[0]) : [];
  const srcs = d3.rollups(L0, v => v.length, p => p.edited ? "ajustada por você" : p.dateSource).sort((a, b) => b[1] - a[1]);
  const withCopies = L0.filter(p => p.copies.length), nCopies = d3.sum(withCopies, p => p.copies.length), copyBytes = d3.sum(withCopies, p => d3.sum(p.copies, c => c.size));
  const span = days > 730 ? (days / 365.25).toFixed(1).replace(".", ",") + " anos" : plural(days, "dia", "dias");
  const bars = (arr, max) => arr.map(([n, c]) => `<div class="hrow"><span class="lab">${esc(n)}</span><span class="val">${fNum.format(c)}</span><div class="track"><i style="width:${c / max * 100}%"></i></div></div>`).join("");
  el.innerHTML = `<div class="kpis">
      <div class="kpi"><b>${fNum.format(L0.length)}</b><span>${vids.length ? `itens (${fNum.format(vids.length)} vídeos)` : "fotos"}</span></div>
      <div class="kpi"><b>${fNum.format(state.trips.length)}</b><span>viagens · ${plural(state.moments.length, "momento", "momentos")}</span></div>
      <div class="kpi"><b>${span}</b><span>da primeira à última</span></div>
      <div class="kpi"><b>${Math.round(geo.length / L0.length * 100)}%</b><span>com GPS · +${fNum.format(est.length)} estimados</span></div>
      <div class="kpi"><b>${cities.size}</b><span>lugares em ${plural(ctr.length, "país", "países")}</span></div>
      <div class="kpi"><b>${fNum.format(Math.round(km))}</b><span>km entre fotos, em ordem</span></div>
      <div class="kpi"><b>${fNum.format(nCopies)}</b><span>cópias repetidas${copyBytes ? " · " + fmtSize(copyBytes) : ""}</span></div>
    </div>
    <div class="charts">
      <div class="panel"><h3>Viagens</h3>${state.trips.length ? `<div class="triplist">${state.trips.slice().reverse().slice(0, 8).map(t => `<button type="button" data-trip="${t.i}"><b>${ic("route")}${esc(t.name)}</b><span>${esc(t.when)} · ${plural(t.ps.length, "item", "itens")} · toque para reproduzir</span></button>`).join("")}</div>` : '<p class="muted" style="margin:0">Nenhuma viagem encontrada. Viagens são dias seguidos com fotos longe do lugar onde você mais fotografa.</p>'}</div>
      <div class="panel"><h3>Lugares mais fotografados</h3><div class="hbars">${places.length ? bars(places, places[0][1]) : '<p class="muted">Nenhum item com local.</p>'}</div></div>
      <div class="panel"><h3>Países</h3><div class="hbars">${ctr.length ? bars(ctr.slice(0, 8), ctr[0][1]) : '<p class="muted">Nenhum item com local.</p>'}</div></div>
      <div class="panel"><h3>Hora do dia</h3><div class="cols">${byHour.map((c, h) => `<div class="${h === hh ? "hi" : ""}" style="height:${c / mh * 100}%" title="${h}h: ${c}"></div>`).join("")}</div>
        <div class="colx"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>23h</span></div>
        <p class="fact muted" style="margin:10px 0 0">Horário mais fotografado: <b>${hh}h às ${hh + 1}h</b>.</p></div>
      <div class="panel"><h3>Dia da semana</h3><div class="cols">${byWd.map((c, d) => `<div class="${c === mw ? "hi" : ""}" style="height:${c / mw * 100}%" title="${wd[d]}: ${c}"></div>`).join("")}</div>
        <div class="colx">${wd.map(d => `<span>${d}</span>`).join("")}</div></div>
      <div class="panel"><h3>Câmeras</h3><div class="hbars">${bars(cams, cams[0][1])}</div></div>
      <div class="panel"><h3>Dia mais movimentado</h3>${busyL.length ? `<p class="fact" style="margin:0 0 10px"><b>${cap(fLong.format(busyL[0].date))}</b><br><span class="muted">${plural(busy[1], "item", "itens")}${loc(busyL[0]) ? " em " + esc(loc(busyL[0]).place.label) : ""}</span></p>
        <div class="grid" data-list="${busyL.map(p => p.id).join(",")}">${busyL.slice(0, 8).map(p => tileHTML(p, true)).join("")}</div>` : ""}</div>
      <div class="panel"><h3>Cópias repetidas</h3>${withCopies.length ? `<p class="muted" style="margin:0 0 10px;font-size:13px">${plural(withCopies.length, "item aparece", "itens aparecem")} em mais de um lugar e as cópias ocupam ${fmtSize(copyBytes)}. Nada é apagado.</p>
        <div class="duplist" data-list="${withCopies.map(p => p.id).join(",")}">${withCopies.slice(0, 5).map(p => `<div data-open="${p.id}" role="button" tabindex="0"><b>${esc(p.name)} · ×${p.copies.length + 1}</b>${[p, ...p.copies].map(c => `<code>${esc(c.path)}</code>`).join("")}</div>`).join("")}</div>
        ${withCopies.length > 5 ? `<p class="muted" style="font-size:13px;margin:8px 0 0">Use o filtro “Com cópias” para ver todos.</p>` : ""}` : '<p class="muted" style="margin:0">Nenhum arquivo repetido.</p>'}</div>
      <div class="panel"><h3>De onde veio a data</h3><div class="hbars">${bars(srcs, L0.length)}</div>
        <p class="muted" style="margin:10px 0 0;font-size:13px">Sem EXIF (prints, fotos do WhatsApp), a data sai do nome do arquivo ou da data de modificação. Para corrigir, use “Ajustar datas” na linha do tempo.</p></div>
    </div>`;
}

/* ---------- favoritos e álbuns (guardados só neste navegador) ---------- */
const Lib = {
  fav: new Set(LS.get("pv-favoritos", [])),
  albums: LS.get("pv-albuns", []),
  saveFav() { LS.set("pv-favoritos", [...this.fav]); },
  saveAlb() { LS.set("pv-albuns", this.albums); },
  isFav(p) { return this.fav.has(adjKey(p)); },
  setFav(ps, on) {
    for (const p of ps) { const k = adjKey(p); if (on) this.fav.add(k); else this.fav.delete(k); refreshTile(p); }
    this.saveFav(); this.changed();
  },
  get(id) { return this.albums.find(a => a.id === id) || null; },
  create(name) { const a = { id: "a" + Date.now().toString(36), name: name.trim() || "Álbum sem nome", keys: [], created: Date.now() }; this.albums.push(a); this.saveAlb(); return a; },
  has(a, p) { return a.keys.includes(adjKey(p)); },
  add(a, ps) { const s = new Set(a.keys); for (const p of ps) s.add(adjKey(p)); a.keys = [...s]; this.saveAlb(); this.changed(); },
  remove(a, ps) { const rm = new Set(ps.map(adjKey)); a.keys = a.keys.filter(k => !rm.has(k)); this.saveAlb(); this.changed(); },
  rename(a, name) { a.name = name.trim() || a.name; this.saveAlb(); this.changed(); },
  del(a) { this.albums = this.albums.filter(x => x !== a); this.saveAlb(); if (state.filter.album === a.id) state.filter.album = ""; this.changed(); },
  byKey() { const m = new Map(); for (const p of state.photos) if (!p.dupOf) m.set(adjKey(p), p); return m; },
  photos(keys, m = this.byKey()) { const out = []; for (const k of keys) { const p = m.get(k); if (p) out.push(p); } return out.sort((a, b) => a.date - b.date); },
  changed() {
    buildAlbumOpts(); $("#n-albuns").textContent = this.fav.size || this.albums.length ? fNum.format(this.fav.size + this.albums.length) : "";
    if (state.view === "albuns") renderAlbums();
    if (state.filter.fav || state.filter.album) applyFilters(); else renderChips();
  }
};
function refreshTile(p) {
  const on = Lib.isFav(p);
  document.querySelectorAll(`.tile[data-open="${p.id}"]`).forEach(t => { t.classList.toggle("isfav", on); const f = $(".fv", t); if (on && !f) t.insertAdjacentHTML("beforeend", favIco()); else if (!on && f) f.remove(); });
  if (!$("#lb").hidden && LB.list[LB.i] === p) LB.favBtn(p);
}
function buildAlbumOpts() {
  const el = $("#fAlbum"), f = state.filter;
  if (f.album && !Lib.get(f.album)) f.album = "";
  el.hidden = !Lib.albums.length;
  el.innerHTML = `<option value="">Todos os álbuns</option>` + Lib.albums.map(a => `<option value="${esc(a.id)}">Álbum: ${esc(a.name)}</option>`).join("");
  el.value = f.album;
}
/* caixa de diálogo simples para nomes e confirmações */
function ask(title, { text = "", value = "", ok = "OK", input = true } = {}) {
  const d = $("#dlg");
  $("#dlgT").textContent = title; $("#dlgP").textContent = text; $("#dlgP").hidden = !text;
  $("#dlgIn").hidden = !input; $("#dlgIn").value = value; $("#dlgOk").textContent = ok;
  return new Promise(res => {
    d.onclose = () => res(d.returnValue === "ok" ? (input ? $("#dlgIn").value.trim() : true) : null);
    d.returnValue = ""; d.showModal(); if (input) { $("#dlgIn").focus(); $("#dlgIn").select(); }
  });
}
/* menu "Pôr em álbum": marca e desmarca álbuns para as fotos escolhidas */
const AlbMenu = {
  ps: [],
  open(btn, ps) {
    this.ps = ps; const el = $("#albMenu");
    if (!ps.length) { toast("Escolha pelo menos uma foto."); return; }
    const row = a => { const n = ps.filter(p => Lib.has(a, p)).length;
      return `<label><input type="checkbox" data-alb="${esc(a.id)}"${n === ps.length ? " checked" : ""}>${esc(a.name)}<span>${fNum.format(a.keys.length)}</span></label>`; };
    el.innerHTML = `<b>${ps.length > 1 ? `Pôr ${plural(ps.length, "foto", "fotos")} em:` : "Pôr esta foto em:"}</b>` +
      (Lib.albums.length ? Lib.albums.map(row).join("") : `<p class="note">Você ainda não tem álbuns. Crie o primeiro abaixo.</p>`) +
      `<div class="new"><input type="text" id="albNewName" placeholder="Nome do novo álbum" maxlength="80" aria-label="Nome do novo álbum"><button class="btn mini primary" type="button" id="albNewGo">Criar</button></div>
       <button class="btn mini ghost" type="button" id="albClose">Pronto</button>`;
    el.hidden = false;
    const r = btn.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.left)) + "px";
    el.style.top = (r.bottom + h + 8 < innerHeight ? r.bottom + 6 : Math.max(10, r.top - h - 6)) + "px";
    el.querySelectorAll("[data-alb]").forEach(c => c.onchange = () => { const a = Lib.get(c.dataset.alb); if (!a) return;
      if (c.checked) { Lib.add(a, this.ps); toast(`${plural(this.ps.length, "foto posta", "fotos postas")} no álbum “${a.name}”.`); } else { Lib.remove(a, this.ps); toast(`Tirada${this.ps.length > 1 ? "s" : ""} do álbum “${a.name}”. A foto continua no lugar.`); }
      this.open(btn, this.ps); });
    const go = () => { const n = $("#albNewName").value.trim(); if (!n) { $("#albNewName").focus(); return; } const a = Lib.create(n); Lib.add(a, this.ps); toast(`Álbum “${a.name}” criado com ${plural(this.ps.length, "foto", "fotos")}.`); this.open(btn, this.ps); };
    $("#albNewGo").onclick = go;
    $("#albNewName").onkeydown = e => { if (e.key === "Enter") go(); };
    $("#albClose").onclick = () => this.close();
  },
  close() { $("#albMenu").hidden = true; }
};
/* aba Favoritos e álbuns */
function renderAlbums() {
  const m = Lib.byKey(), fav = Lib.photos([...Lib.fav], m), el = $("#albList");
  const card = (id, name, ps, total, isFav) => {
    const miss = total - ps.length;
    return `<article class="acard">
      <button class="open" type="button" data-alb-open="${esc(id)}">${ps.length ? collage(ps, 3) : `<div class="collage k1 none">${ic(isFav ? "star" : "images")}</div>`}
        <span class="cmeta"><b>${esc(name)}</b><span>${ps.length ? plural(ps.length, "foto", "fotos") + " · " + esc(dRange(ps[0].date, ps[ps.length - 1].date)) : isFav ? "Nenhum favorito ainda" : "Álbum vazio"}${miss > 0 ? ` · ${plural(miss, "foto não está aberta agora", "fotos não estão abertas agora")}` : ""}</span></span></button>
      <div class="acts">
        <button class="btn mini" type="button" data-alb-show="${esc(id)}"${ps.length ? "" : " disabled"}>${ic("play")}Apresentação</button>
        ${isFav ? "" : `<button class="btn mini ghost" type="button" data-alb-ren="${esc(id)}">${ic("pencil")}Renomear</button><button class="btn mini ghost" type="button" data-alb-del="${esc(id)}">${ic("trash-2")}Apagar álbum</button>`}
      </div></article>`;
  };
  el.innerHTML = `<div class="mcards">${card("__fav", "Favoritos", fav, Lib.fav.size, true)}${Lib.albums.map(a => card(a.id, a.name, Lib.photos(a.keys, m), a.keys.length)).join("")}</div>
    ${!Lib.fav.size && !Lib.albums.length ? `<div class="strip" style="margin-top:22px">${ic("info")}<span>Para começar: abra uma foto e toque em <b>Favoritar</b> ou <b>Pôr em álbum…</b>. Para várias de uma vez, use <b>Selecionar fotos</b> no menu ⋯ da linha do tempo (ou a tecla S).</span></div>` : ""}`;
  observeThumbs(el);
}
function albumPhotos(id) { return id === "__fav" ? Lib.photos([...Lib.fav]) : Lib.photos((Lib.get(id) || { keys: [] }).keys); }

/* ---------- apresentação em tela cheia, com música opcional do próprio computador ---------- */
const Show = {
  list: [], i: 0, timer: null, front: "shA", playing: false, urls: [], songs: [], si: 0, uiT: null, songUrl: null,
  delay() { return +$("#shSpeed").value; },
  start(list, startId) {
    list = list.filter(p => !p.video && (p.thumb || p.file || p.fh || p.full));
    if (!list.length) { toast("Não há fotos para a apresentação (os vídeos ficam de fora)."); return; }
    LB.close(); Trip.stop(); MapTime.stop();
    this.list = list; this.i = Math.max(0, list.findIndex(p => p.id === startId));
    const el = $("#show"); el.hidden = false; document.body.style.overflow = "hidden";
    try { const r = el.requestFullscreen && el.requestFullscreen({ navigationUI: "hide" }); if (r && r.catch) r.catch(() => {}); } catch (e) {}
    this.playing = true; this.ui(true); this.go(0);
    if (this.songs.length && $("#shAudio").paused) $("#shAudio").play().catch(() => {});
    $("#shPlay").innerHTML = ic("pause") + "Pausar";
    if (!this.songs.length) toast("Dica: toque em “Escolher música” para tocar uma música do seu computador.");
  },
  async go(d) {
    clearTimeout(this.timer);
    const n = this.list.length; this.i = (this.i + d + n) % n;
    const p = this.list[this.i], L0 = this.list;
    await getFile(p);
    if (L0 !== this.list || this.list[this.i] !== p || $("#show").hidden) return;
    const src = fullSrc(p) || p.thumb, back = this.front === "shA" ? "shB" : "shA", bi = $("#" + back), fi = $("#" + this.front);
    bi.style.setProperty("--dur", (this.delay() + 1500) / 1000 + "s");
    if (src) { bi.src = src; try { await bi.decode(); } catch (e) {} }
    if (L0 !== this.list || this.list[this.i] !== p || $("#show").hidden) return;
    bi.classList.remove("on"); void bi.offsetWidth; bi.classList.add("on"); fi.classList.remove("on"); this.front = back;
    this.urls.push(src); while (this.urls.length > 3) { const u = this.urls.shift(); if (u && u.startsWith("blob:") && !isKept(u)) URL.revokeObjectURL(u); }
    const l = loc(p);
    $("#shStamp").textContent = stamp(p.date);
    $("#shCap").textContent = `${cap(fLong.format(p.date))}${l ? " · " + l.place.label : ""} · ${this.i + 1} de ${n}`;
    const nx = this.list[(this.i + 1) % n]; if (nx) getFile(nx);
    if (this.playing) this.timer = setTimeout(() => this.go(1), this.delay());
  },
  toggle() {
    this.playing = !this.playing; $("#shPlay").innerHTML = ic(this.playing ? "pause" : "play") + (this.playing ? "Pausar" : "Continuar");
    const a = $("#shAudio"); if (this.songs.length) { if (this.playing) a.play().catch(() => {}); else a.pause(); }
    if (this.playing) this.go(1); else clearTimeout(this.timer);
  },
  ui(show) {
    const el = $("#show"); el.classList.add("ui"); clearTimeout(this.uiT);
    if (!show) this.uiT = setTimeout(() => { if (!$("#shBar").matches(":hover")) el.classList.remove("ui"); }, 2800);
    else this.uiT = setTimeout(() => this.ui(false), 4000);
  },
  pickMusic() { $("#audioInput").click(); },
  setSongs(files) {
    files = files.filter(f => (f.type && f.type.startsWith("audio/")) || /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i.test(f.name));
    if (!files.length) { toast("Nenhum arquivo de música escolhido."); return; }
    this.songs = files; this.si = 0; this.playSong();
    $("#shMute").hidden = false;
  },
  playSong() {
    const a = $("#shAudio"), f = this.songs[this.si]; if (!f) return;
    if (this.songUrl) URL.revokeObjectURL(this.songUrl);
    this.songUrl = URL.createObjectURL(f); a.src = this.songUrl; a.volume = 1;
    $("#shSong").textContent = "♪ " + f.name.replace(/\.[^.]+$/, "");
    if (this.playing && !$("#show").hidden) a.play().catch(e => toast(e && e.name === "NotAllowedError" ? "O navegador pediu um toque antes de tocar música: toque em Pausar e depois em Continuar." : "O navegador não conseguiu tocar esse arquivo de música. Experimente um MP3."));
  },
  nextSong() { if (!this.songs.length) return; this.si = (this.si + 1) % this.songs.length; this.playSong(); },
  mute() { const a = $("#shAudio"); a.muted = !a.muted; this.muteBtn(); },
  muteBtn() { const m = $("#shAudio").muted; $("#shMute").innerHTML = ic(m ? "volume-x" : "volume-2") + (m ? "Ligar som" : "Sem som"); },
  exit() {
    if ($("#show").hidden) return;
    clearTimeout(this.timer); clearTimeout(this.uiT); this.playing = false;
    $("#show").hidden = true; document.body.style.overflow = "";
    $("#shAudio").pause();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    for (const id of ["shA", "shB"]) { $("#" + id).classList.remove("on"); $("#" + id).removeAttribute("src"); }
    for (const u of this.urls) if (u && u.startsWith("blob:") && !isKept(u)) URL.revokeObjectURL(u);
    this.urls = [];
  }
};

/* ---------- exportar lista em CSV (abre no Excel / Planilhas) ---------- */
function exportCSV() {
  const L0 = state.V;
  if (!L0.length) { toast("Nada para exportar com esses filtros."); return; }
  const txt = s => { s = String(s ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const p2 = n => String(n).padStart(2, "0");
  const rows = [["Arquivo", "Data", "Local", "Caminho", "Latitude", "Longitude", "Local estimado"].map(txt).join(";")];
  for (const p of L0) {
    const d = p.date, l = loc(p);
    rows.push([txt(p.name), txt(`${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`), txt(l ? l.place.label : ""), txt(p.path),
      l ? l.lat.toFixed(6).replace(".", ",") : "", l ? l.lon.toFixed(6).replace(".", ",") : "", txt(l ? (l.est ? "sim" : "não") : "")].join(";"));
  }
  const blob = new Blob(["﻿" + rows.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"), t = new Date();
  a.href = URL.createObjectURL(blob); a.download = `photoview-lista-${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(`Planilha com ${plural(L0.length, "linha", "linhas")} baixada. Ela fica só no seu computador.`);
}

/* ---------- visualizador ---------- */
const LB = {
  list: [], i: 0, url: null, vurl: null,
  open(id, list) { this.list = list && list.length ? list : state.V; this.i = Math.max(0, this.list.findIndex(p => p.id === id)); $("#lb").hidden = false; document.body.style.overflow = "hidden"; this.show(); $("#lbClose").focus(); },
  close() { $("#lb").hidden = true; document.body.style.overflow = ""; this.rel(); },
  rel() {
    if (this.url && this.url.startsWith("blob:") && !isKept(this.url)) URL.revokeObjectURL(this.url); this.url = null;
    const v = $("#lbVid"); v.pause(); v.removeAttribute("src"); v.load(); if (this.vurl) URL.revokeObjectURL(this.vurl); this.vurl = null;
  },
  show() {
    const p = this.list[this.i]; if (!p) return; this.rel();
    if (!p.file && p.fh) getFile(p).then(f => { if (f && !$("#lb").hidden && this.list[this.i] === p) this.show(); });
    const img = $("#lbImg"), vid = $("#lbVid");
    if (p.video && p.file) { img.hidden = true; vid.hidden = false; this.vurl = URL.createObjectURL(p.file); vid.src = this.vurl; vid.poster = p.thumb || ""; }
    else { vid.hidden = true; img.hidden = false; this.url = fullSrc(p); img.src = this.url || ""; img.alt = p.name; }
    $("#lbStamp").textContent = stamp(p.date);
    $("#lbPos").textContent = `${this.i + 1} de ${this.list.length}`;
    $("#lbTitle").textContent = cap(fLong.format(p.date));
    const e = p.exp || {}, l = loc(p);
    const expo = [e.t ? (e.t >= 1 ? e.t + "s" : "1/" + Math.round(1 / e.t) + "s") : null, e.f ? "f/" + String(e.f).replace(".", ",") : null, e.iso ? "ISO " + e.iso : null, e.fl ? Math.round(e.fl * 10) / 10 + " mm" : null].filter(Boolean).join(" · ");
    let locTxt = "sem GPS";
    if (l && !l.est) locTxt = esc(l.place.label);
    else if (l && l.est) { const s = state.byId.get(p.est.from); locTxt = `${esc(l.place.label)} <span class="tag">estimado</span><br><span class="sub">pela foto das ${s ? fTime.format(s.date) : "?"}, ${Math.round(p.est.gap / 60000)} min de diferença</span>`; }
    const trip = state.trips.find(t => t.ids.has(p.id));
    const rows = [
      ["Hora", esc(fTime.format(p.date))],
      ["Data vinda de", p.edited ? `<span class="tag">ajustada por você</span><br><span class="sub">original: ${fFull.format(p.origDate)} (${esc(p.dateSource)})</span>` : esc(p.dateSource)],
      ["Local", locTxt],
      l ? ["Coordenadas", `${l.lat.toFixed(5)}, ${l.lon.toFixed(5)}${p.alt ? " · " + Math.round(p.alt) + " m" : ""}`] : null,
      trip ? ["Viagem", `${esc(trip.name)} · ${esc(trip.when)}`] : null,
      p.video ? ["Vídeo", fmtDur(p.dur) || "duração desconhecida"] : null,
      ["Câmera", esc([p.make, p.model].filter(Boolean).join(" ") || "—")], p.lens ? ["Lente", esc(p.lens)] : null, expo ? ["Exposição", esc(expo)] : null,
      ["Arquivo", `<code>${esc(p.path)}</code>`], ["Tamanho", (p.size ? fmtSize(p.size) : "") + (p.w ? ` · ${p.w}×${p.h}` : "")],
      p.copies && p.copies.length ? [`Cópias (${p.copies.length})`, p.copies.map(c => `<code>${esc(c.path)}</code>`).join("")] : null,
      !p.video && p.viewable === false ? ["Aviso", "Seu navegador não abre este formato (ex.: HEIC); mostrando a miniatura embutida."] : null
    ].filter(Boolean);
    $("#lbMeta").innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("");
    $("#lbMap").hidden = !l;
    this.favBtn(p);
  },
  favBtn(p) { const on = Lib.isFav(p), b = $("#lbFav"); b.setAttribute("aria-pressed", on); b.innerHTML = ic("star") + (on ? "Favorita" : "Favoritar"); },
  toggleFav() { const p = this.list[this.i]; if (!p) return; const on = !Lib.isFav(p); Lib.setFav([p], on); toast(on ? "Foto marcada como favorita." : "Foto tirada dos favoritos."); },
  step(d) { if (!this.list.length) return; this.i = (this.i + d + this.list.length) % this.list.length; this.show(); }
};

/* ---------- navegação ---------- */
const VIEWS = ["linha", "mapa", "viagem", "albuns", "neste-dia", "numeros"];
function go(v, push = true) {
  if (!VIEWS.includes(v)) v = "linha";
  if (state.view === "viagem" && v !== "viagem") Trip.stop();
  if (v !== "mapa") MapTime.stop();
  if (v !== "linha" && state.selecting) setSelecting(false);
  state.view = v;
  VIEWS.forEach(x => { $("#view-" + x).hidden = x !== v; const t = $("#tab-" + x); t.setAttribute("aria-selected", x === v); t.tabIndex = x === v ? 0 : -1; });
  /* busca e filtros valem para todas as abas; agrupar, miniaturas, ordem e seleção são só da linha do tempo */
  document.querySelectorAll("[data-only-linha]").forEach(el => el.hidden = v !== "linha");
  $("#sizer").hidden = v !== "linha" || !(state.group === "dia" || state.group === "momento");
  $("#histToggle").hidden = v !== "linha" || !state.V.length;
  if (v !== "linha") $("#hist").hidden = true; else syncHist();
  if (push && location.hash !== "#" + v) history.replaceState(null, "", "#" + v);
  if (push) scrollTo(0, 0);
  Scrub.build();
  if (v === "mapa") requestAnimationFrame(() => MapView.render());
  if (v === "viagem") requestAnimationFrame(() => Trip.render());
  if (v === "linha") requestAnimationFrame(() => { if (VT.on && Math.abs($("#timeline").clientWidth - VT.W) > 2) VT.relayout(); renderHist(); VT.paint(); Scrub.build(); });
  if (v === "albuns") renderAlbums();
}
function renderAll() {
  state.V = visible(); state.moments = computeMoments(state.V); state.trips = tripsIn(state.V);
  const prim = state.photos.filter(p => !p.dupOf).length, fc = filterCount();
  $("#n-linha").textContent = state.V.length ? fNum.format(state.V.length) : "";
  $("#n-mapa").textContent = geoV().length ? fNum.format(geoV().length) : "";
  if (state.sample) $("#sampleCount").textContent = `${prim} fotos de exemplo`;
  const V = state.V, span = V.length ? ` · ${dRange(V[0].date, V[V.length - 1].date)}` : "";
  $("#fCount").textContent = (fc ? `Mostrando ${fNum.format(V.length)} de ${fNum.format(prim)}` : plural(prim, "item", "itens")) + span;
  $("#histToggle").hidden = state.view !== "linha" || !V.length;
  $("#fBadge").hidden = !fc; $("#fBadge").textContent = fc; renderChips(); syncFilterUI();
  renderTimeline(); renderOnDay(); renderStats();
  $("#n-albuns").textContent = Lib.fav.size || Lib.albums.length ? fNum.format(Lib.fav.size + Lib.albums.length) : "";
  if (state.view === "albuns") renderAlbums();
  MapView.sel = null; MapTime.stop(); MapTime.pos = -1; MapView.updArea(); MapView.render(true);
  if (state.view === "viagem") Trip.render(); else { Trip.buildScope(); Trip.compute(); }
  observeThumbs();
}
/* avisos no canto: somem sozinhos; os "fixos" (ex.: nova versão) ficam até a pessoa tocar */
function toast(msg, o = {}) {
  const box = $("#toasts");
  if (!o.sticky) box.querySelectorAll(".toast:not(.sticky)").forEach(x => x.remove());
  else if (o.id && box.querySelector(`[data-tid="${o.id}"]`)) return;
  const t = document.createElement("div"); t.className = "toast" + (o.sticky ? " sticky" : ""); if (o.id) t.dataset.tid = o.id;
  t.innerHTML = `<span>${esc(msg)}</span>` + (o.action ? `<button class="ta" type="button">${esc(o.action)}</button>` : "") + (o.sticky ? `<button class="tx" type="button" aria-label="Fechar aviso">${ic("x")}</button>` : "");
  box.appendChild(t);
  const close = () => t.remove();
  if (o.action) $(".ta", t).onclick = () => { close(); o.onAction && o.onAction(); };
  if (o.sticky) $(".tx", t).onclick = close; else setTimeout(close, 5000);
  return close;
}

/* atalhos do teclado (tecla ?) */
/* [tecla] vira <kbd>; o resto é texto */
const kb = s => esc(s).replace(/\[([^\]]+)\]/g, "<kbd>$1</kbd>");
const KEYS = [
  ["Em qualquer aba", [["[?]", "Mostrar esta lista"], ["[/]", "Buscar nas fotos"], ["[1] a [6]", "Ir para uma aba"], ["[T]", "Trocar o tema"], ["[Esc]", "Fechar menus e janelas"]]],
  ["Linha do tempo", [["[+] ou [−]", "Miniaturas maiores ou menores"], ["[Ctrl] + rolar", "Miniaturas maiores ou menores"], ["[S]", "Selecionar fotos"], ["[P]", "Apresentação"]]],
  ["Foto aberta", [["[←] [→]", "Foto anterior ou próxima"], ["[F]", "Favoritar"], ["[Esc]", "Fechar a foto"]]],
  ["Viagem no tempo e apresentação", [["[Espaço]", "Reproduzir ou pausar"], ["[←] [→]", "Anterior ou próxima"], ["[Esc]", "Sair da apresentação"]]]
];
function openKeys() {
  Menu.close();
  $("#keysList").innerHTML = KEYS.map(([g, ks]) => `<h4>${esc(g)}</h4>` + ks.map(([k, d]) => `<div class="kr"><span>${esc(d)}</span><span>${kb(k)}</span></div>`).join("")).join("");
  $("#keysDlg").showModal();
}
/* tamanho das miniaturas: botões de lupa, teclas + e − e Ctrl + rolar */
function zoomBy(d) {
  if (state.view !== "linha" || !(state.group === "dia" || state.group === "momento")) return;
  const n = Math.max(1, Math.min(TS.length - 1, state.size + d)); if (n === state.size) return;
  state.size = n; LS.set("pv-tamanho", n);
  $("#zoomOut").disabled = n <= 1; $("#zoomIn").disabled = n >= TS.length - 1;
  clearTimeout(Scrub.rt); Scrub.rt = setTimeout(() => { VT.relayout(); Scrub.measure(); }, 120);
}

/* app instalável: botão "Instalar app", service worker e aviso de nova versão (só no site, nunca no arquivo baixado) */
const PWA = {
  prompt: null, reloading: false,
  standalone() { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; },
  init() {
    const app = this.standalone();
    if (/github\.io$/.test(location.hostname) && !app) $("#btnDownload").hidden = false;
    if (!document.querySelector('link[rel="manifest"]') || !("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
    window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); this.prompt = e; $("#btnInstall").hidden = this.standalone(); });
    window.addEventListener("appinstalled", () => { this.prompt = null; $("#btnInstall").hidden = true; toast("PhotoView instalado. Ele abre pelo menu Iniciar ou pelo atalho na área de trabalho."); });
    $("#btnInstall").onclick = async () => {
      const p = this.prompt; if (!p) return;
      p.prompt(); try { await p.userChoice; } catch (e) {}
      this.prompt = null; $("#btnInstall").hidden = true;
    };
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (this.reloading) { this.reloading = false; location.reload(); } });
    navigator.serviceWorker.register("sw.js").then(reg => {
      const ask = w => w && navigator.serviceWorker.controller && toast("Nova versão disponível", { sticky: true, id: "versao", action: "Atualizar", onAction: () => { this.reloading = true; w.postMessage("atualizar"); } });
      ask(reg.waiting);
      reg.addEventListener("updatefound", () => { const w = reg.installing; if (w) w.addEventListener("statechange", () => { if (w.state === "installed") ask(w); }); });
      const check = () => reg.update().catch(() => {});
      setInterval(check, 3600e3);
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
    }).catch(e => console.warn("Service worker não registrado", e));
  }
};

/* ---------- eventos ---------- */
const FMAP = { fType: "type", fCam: "cam", fTrip: "trip", fOrient: "orient", fSize: "size", fFrom: "from", fTo: "to", fNoGps: "noGps", fEst: "est", fNoExif: "noExif", fDups: "dups", fFav: "fav", fAlbum: "album" };
fillIcons();
document.querySelectorAll(".rail .tab").forEach(b => b.onclick = () => go(b.dataset.view));
/* setas do teclado entre as abas da barra lateral */
$(".rail").addEventListener("keydown", e => {
  const tabs = [...document.querySelectorAll(".rail .tab")], i = tabs.indexOf(document.activeElement); if (i < 0) return;
  const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return;
  e.preventDefault(); const t = tabs[(i + d + tabs.length) % tabs.length]; t.focus(); go(t.dataset.view);
});
window.addEventListener("hashchange", () => go(location.hash.slice(1), false));
$("#btnFiles").onclick = () => $("#fileInput").click();
$("#btnDir").onclick = openDir;
$("#wOpen").onclick = openDir;
$("#noticeOpen").onclick = openDir;
$("#wSample").onclick = () => { Intro.set("faixa"); $("#fQ").focus({ preventScroll: true }); };
$("#noticeClose").onclick = () => Intro.set("oculto");
/* tema */
$("#btnTheme").onclick = () => Menu.toggle($("#btnTheme"), $("#themeMenu"));
$("#themeMenu").addEventListener("click", e => { const b = e.target.closest("[data-theme-set]"); if (b) { Theme.set(b.dataset.themeSet); Menu.close(true); } });
/* menu "mais opções" */
$("#btnMore").onclick = () => Menu.toggle($("#btnMore"), $("#moreMenu"));
$("#moreMenu").addEventListener("click", e => { if (e.target.closest(".mi")) Menu.close(); });
document.addEventListener("click", e => { const c = Menu.cur; if (c && !c.el.contains(e.target) && !c.btn.contains(e.target)) Menu.close(); });
$("#btnKeys").onclick = openKeys;
$("#btnKeys2").onclick = openKeys;
/* botões dos estados vazios */
document.addEventListener("click", e => {
  if (e.target.closest("[data-open-dir]")) openDir();
  else if (e.target.closest("[data-clear-filters]")) { state.filter = FILTER_DEF(); applyFilters(); }
});
/* gráfico por mês */
$("#histToggle").onclick = () => { LS.set("pv-histograma", !histOn()); syncHist(); renderHist(); Scrub.measure(); };
$("#fileInput").onchange = e => { importFiles([...e.target.files]); e.target.value = ""; };
$("#dirInput").onchange = e => { importFiles([...e.target.files]); e.target.value = ""; };
$("#btnClear").onclick = async () => {
  if (!await ask("Limpar a lista?", { text: "As fotos saem só desta tela. Seus arquivos continuam no lugar, e as pastas lembradas abrem de novo quando você quiser.", ok: "Limpar a lista", input: false })) return;
  Trip.stop(); clearAll(); state.sample = true; Intro.render(); $("#btnClear").hidden = true; loadSamples();
  toast("Lista limpa (seus arquivos continuam no lugar). Voltando ao exemplo.");
};
$("#btnFilters").onclick = () => Menu.toggle($("#btnFilters"), $("#filters"));
$("#fClose").onclick = () => Menu.close(true);
$("#fClear").onclick = () => { state.filter = FILTER_DEF(); applyFilters(); };
$("#filters").addEventListener("change", e => {
  const t = e.target, f = state.filter;
  const tog = k => { const v = t.dataset[k === "places" ? "place" : k]; f[k] = f[k].filter(x => x !== v); if (t.checked) f[k].push(v); };
  if (t.dataset.per) tog("per");
  else if (t.dataset.wd) tog("wd");
  else if (t.dataset.place) tog("places");
  else if (FMAP[t.id]) f[FMAP[t.id]] = t.type === "checkbox" ? t.checked : t.value;
  else return;
  applyFilters();
});
$("#fPlacesQ").addEventListener("input", renderPlaceOpts);
$("#fPlacesNone").onclick = () => { state.filter.places = []; renderPlaceOpts(); applyFilters(); };
document.addEventListener("click", e => { const d = $("#fPlaces"); if (d.open && !d.contains(e.target)) d.open = false; });
let qT;
$("#fQ").addEventListener("input", e => { clearTimeout(qT); qT = setTimeout(() => { state.filter.q = e.target.value; applyFilters(); }, 300); });
$("#fQ").addEventListener("keydown", e => { if (e.key === "Enter") { clearTimeout(qT); state.filter.q = e.target.value; applyFilters(); } });
$("#fChips").addEventListener("click", e => {
  const b = e.target.closest("[data-rmf]"); if (!b) return;
  if (b.dataset.rmf === "all") state.filter = FILTER_DEF(); else chipFns[+b.dataset.rmf]();
  applyFilters();
});
/* linha do tempo */
$("#grpSeg").addEventListener("click", e => { const b = e.target.closest("[data-g]"); if (b) setGroup(b.dataset.g); });
$("#zoomOut").onclick = () => zoomBy(-1);
$("#zoomIn").onclick = () => zoomBy(1);
let wheelT = 0;
window.addEventListener("wheel", e => {
  if (!(e.ctrlKey || e.metaKey) || state.view !== "linha" || !$("#lb").hidden || !$("#show").hidden) return;
  if (!(state.group === "dia" || state.group === "momento")) return;
  e.preventDefault();
  const now = performance.now(); if (now - wheelT < 160) return; wheelT = now;
  zoomBy(e.deltaY < 0 ? 1 : -1);
}, { passive: false });
document.querySelectorAll("[data-ord]").forEach(b => b.onclick = () => {
  if (state.order === b.dataset.ord) return;
  state.order = b.dataset.ord; LS.set("pv-ordem", state.order); renderTimeline(); observeThumbs(); scrollTo(0, 0);
});
$("#btnSelect").onclick = () => setSelecting(!state.selecting);
$("#selDone").onclick = () => setSelecting(false);
$("#selNone").onclick = () => { state.sel.clear(); document.querySelectorAll("#timeline .tile.sel").forEach(t => t.classList.remove("sel")); updSel(); };
$("#adjApply").onclick = () => {
  const ms = ((+$("#adjD").value || 0) * 1440 + (+$("#adjH").value || 0) * 60 + (+$("#adjM").value || 0)) * 60000;
  if (!ms) { toast("Informe quantos dias, horas ou minutos mover (use números negativos para voltar)."); return; }
  shiftSel(ms);
};
$("#adjSet").onclick = () => {
  const v = $("#adjAt").value; if (!v) return;
  const first = [...state.sel].map(id => state.byId.get(id)).filter(Boolean).sort((a, b) => a.date - b.date)[0];
  if (first) shiftSel(new Date(v) - first.date);
};
$("#adjReset").onclick = () => {
  for (const id of state.sel) { const p = state.byId.get(id); if (p) { p.date = p.origDate; markEdited(p); } }
  afterEdit("Datas originais restauradas.");
};
document.addEventListener("click", e => {
  const tr = e.target.closest("[data-trip]"); if (tr) { Trip.playTrip(+tr.dataset.trip); return; }
  const gy = e.target.closest("[data-goto-year]"); if (gy) { setGroup("mes"); scrollToEl("y" + gy.dataset.gotoYear); return; }
  const gm = e.target.closest("[data-goto]"); if (gm) { const [y, m] = gm.dataset.goto.split("-"); setGroup("dia"); scrollToEl(`m${y}-${m}`); return; }
  const sg = e.target.closest("[data-selgroup]");
  if (sg) { const ids = (GL.get(sg.dataset.selgroup) || []).map(p => p.id);
    const all = ids.every(id => state.sel.has(id)); ids.forEach(id => all ? state.sel.delete(id) : state.sel.add(id));
    document.querySelectorAll("#timeline .tile").forEach(t => t.classList.toggle("sel", state.sel.has(+t.dataset.open))); updSel(); return; }
  const ck = e.target.closest("[data-check]");
  if (ck && ck.closest("#timeline")) {
    const id = +ck.dataset.check;
    if (!state.selecting) { state.sel.add(id); setSelecting(true); return; }
    state.sel.has(id) ? state.sel.delete(id) : state.sel.add(id);
    const tile = ck.closest(".tile"); if (tile) tile.classList.toggle("sel", state.sel.has(id)); updSel(); return;
  }
  const t = e.target.closest("[data-open]"); if (!t) return;
  const id = +t.dataset.open;
  if (state.selecting && t.closest("#timeline")) { state.sel.has(id) ? state.sel.delete(id) : state.sel.add(id); t.classList.toggle("sel", state.sel.has(id)); updSel(); return; }
  const gl = t.closest("[data-gl]"), holder = t.closest("[data-list]");
  LB.open(id, gl ? GL.get(gl.dataset.gl) : holder ? holder.dataset.list.split(",").map(Number).map(i => state.byId.get(i)).filter(Boolean) : null);
});
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && e.target.matches(".duplist [data-open]")) { e.target.click(); return; }
  if ($("#dlg").open || $("#keysDlg").open) return;
  if (Menu.key(e)) return;
  if (!$("#show").hidden) { if (e.key === "Escape") Show.exit(); else if (e.key === "ArrowLeft") Show.go(-1); else if (e.key === "ArrowRight") Show.go(1); else if (e.key === " ") { e.preventDefault(); Show.toggle(); } Show.ui(false); return; }
  if (!$("#albMenu").hidden && e.key === "Escape") { AlbMenu.close(); return; }
  if (!$("#lb").hidden) { if (e.key === "Escape") LB.close(); else if (e.key === "ArrowLeft") LB.step(-1); else if (e.key === "ArrowRight") LB.step(1); else if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey) LB.toggleFav(); return; }
  if (e.key === "Escape" && !$("#mapCfg").hidden) { toggleCfg(false); return; }
  const typing = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.target.isContentEditable;
  if (e.key === "Escape") {
    if (typing && e.target.id === "fQ" && e.target.value) return;
    if (state.selecting) { setSelecting(false); return; }
    if (typing) e.target.blur();
    return;
  }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (state.view === "viagem") {
    if (e.key === " ") { e.preventDefault(); Trip.play(); return; } else if (e.key === "ArrowLeft") { Trip.stop(); Trip.show(Trip.i - 1); return; } else if (e.key === "ArrowRight") { Trip.stop(); Trip.show(Trip.i + 1); return; }
  }
  if (e.target.closest && e.target.closest("button,a,summary") && (e.key === " " || e.key === "Enter")) return;
  const k = e.key;
  if (k === "?") { e.preventDefault(); openKeys(); }
  else if (k === "/") { e.preventDefault(); $("#fQ").focus(); $("#fQ").select(); }
  else if (/^[1-6]$/.test(k)) go(VIEWS[+k - 1]);
  else if (k === "t" || k === "T") Theme.cycle();
  else if (k === "+" || k === "=") zoomBy(1);
  else if (k === "-" || k === "_" || k === "−") zoomBy(-1);
  else if ((k === "s" || k === "S") && state.view === "linha") setSelecting(!state.selecting);
  else if (k === "p" || k === "P") Show.start(state.V);
});
$("#lbClose").onclick = () => LB.close();
$("#lbPrev").onclick = () => LB.step(-1);
$("#lbNext").onclick = () => LB.step(1);
$("#lbMap").onclick = () => { const p = LB.list[LB.i]; LB.close(); MapView.focus(p); };
$("#lbTrip").onclick = () => { const p = LB.list[LB.i]; LB.close(); Trip.startFrom(p); };
$("#lbFav").onclick = () => LB.toggleFav();
$("#lbAlb").onclick = e => { const p = LB.list[LB.i]; if (p) AlbMenu.open(e.currentTarget, [p]); };
$("#lbShow").onclick = () => { const p = LB.list[LB.i], list = LB.list; Show.start(list, p && p.id); };
/* favoritos, álbuns, apresentação e planilha */
$("#btnShow").onclick = () => Show.start(state.V);
$("#btnCsv").onclick = () => exportCSV();
$("#albNew").onclick = async () => { const n = await ask("Novo álbum", { text: "Dê um nome para o álbum. Depois, abra fotos e toque em “Pôr em álbum…”.", ok: "Criar" }); if (n) { Lib.create(n); Lib.changed(); toast(`Álbum “${n}” criado.`); } };
$("#albList").addEventListener("click", async e => {
  const o = e.target.closest("[data-alb-open]"), s = e.target.closest("[data-alb-show]"), r = e.target.closest("[data-alb-ren]"), d = e.target.closest("[data-alb-del]");
  if (o) { const id = o.dataset.albOpen; if (id === "__fav") { state.filter.fav = true; state.filter.album = ""; } else { state.filter.album = id; state.filter.fav = false; } applyFilters(); go("linha"); }
  else if (s) Show.start(albumPhotos(s.dataset.albShow));
  else if (r) { const a = Lib.get(r.dataset.albRen); if (!a) return; const n = await ask("Renomear álbum", { value: a.name, ok: "Salvar" }); if (n) Lib.rename(a, n); }
  else if (d) { const a = Lib.get(d.dataset.albDel); if (!a) return;
    if (await ask(`Apagar o álbum “${a.name}”?`, { text: "Só o álbum é apagado. As fotos continuam no seu computador e nos outros álbuns.", ok: "Apagar álbum", input: false })) { Lib.del(a); toast("Álbum apagado. Nenhuma foto foi apagada."); } }
});
$("#selFav").onclick = () => { const ps = [...state.sel].map(id => state.byId.get(id)).filter(Boolean); if (!ps.length) return; const on = !ps.every(p => Lib.isFav(p)); Lib.setFav(ps, on); updSel(); toast(on ? `${plural(ps.length, "foto marcada", "fotos marcadas")} como favorita${ps.length > 1 ? "s" : ""}.` : "Tiradas dos favoritos."); };
$("#selAlb").onclick = e => AlbMenu.open(e.currentTarget, [...state.sel].map(id => state.byId.get(id)).filter(Boolean));
document.addEventListener("click", e => { const m = $("#albMenu"); if (!m.hidden && !m.contains(e.target) && !e.target.closest("#lbAlb,#selAlb")) AlbMenu.close(); });
$("#shPrev").onclick = () => Show.go(-1);
$("#shNext").onclick = () => Show.go(1);
$("#shPlay").onclick = () => Show.toggle();
$("#shExit").onclick = () => Show.exit();
$("#shMusic").onclick = () => Show.pickMusic();
$("#shMute").onclick = () => Show.mute();
$("#shSpeed").onchange = () => { if (Show.playing) Show.go(0); };
$("#audioInput").onchange = e => { Show.setSongs([...e.target.files]); e.target.value = ""; };
$("#shAudio").addEventListener("ended", () => Show.nextSong());
$("#show").addEventListener("pointermove", () => Show.ui(false));
$("#show").addEventListener("click", e => { if (!e.target.closest("#shBar")) Show.ui(false); });
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && !$("#show").hidden) Show.exit(); });
$("#lb").addEventListener("click", e => { if (e.target.classList.contains("pic")) LB.close(); });
/* mapa */
$("#btnCfg").onclick = () => toggleCfg($("#mapCfg").hidden);
$("#zFit").onclick = () => { if (MapView.gm) { MapView.gm.fit(MapView.items().map(loc), { maxZoom: 12, animate: true }); MapView.sel = null; MapView.side(null); } };
$("#btnArea").onclick = () => MapView.toggleArea();
$("#mapTrip").onchange = e => MapView.setTrip(e.target.value);
$("#mtPlay").onclick = () => MapTime.play();
$("#mtRange").oninput = e => MapTime.set(+e.target.value);
$("#mtMode").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (b) MapTime.setMode(b.dataset.m); });
$("#mapSearch").addEventListener("input", e => Search.run(e.target.value));
$("#mapSearch").addEventListener("keydown", e => Search.key(e));
$("#mapSearch").addEventListener("blur", () => setTimeout(() => $("#sres").hidden = true, 150));
$("#mapSearch").addEventListener("focus", e => { if (e.target.value) Search.run(e.target.value); });
/* viagem */
$("#scSel").onchange = e => { Trip.scope = e.target.value; $("#scCustom").hidden = Trip.scope !== "custom"; Trip.rescope(); };
$("#scPace").onchange = e => { LS.set("pv-ritmo", e.target.value); Trip.rescope(); };
$("#scVid").onchange = () => Trip.rescope();
$("#scFrom").onchange = $("#scTo").onchange = () => Trip.rescope();
$("#pSpeed").onchange = () => Trip.compute();
$("#pPlay").onclick = () => Trip.play();
$("#pPrev").onclick = () => { Trip.stop(); Trip.show(Trip.i - 1); };
$("#pNext").onclick = () => { Trip.stop(); Trip.show(Trip.i + 1); };
$("#pRange").oninput = e => { Trip.stop(); Trip.show(+e.target.value, true); };
$("#odDate").onchange = () => { renderOnDay(); observeThumbs(); };
/* arrastar e soltar */
let dragN = 0;
window.addEventListener("dragenter", e => { if ([...(e.dataTransfer?.types || [])].includes("Files")) { dragN++; $("#drop").hidden = false; } });
window.addEventListener("dragleave", () => { if (--dragN <= 0) { dragN = 0; $("#drop").hidden = true; } });
window.addEventListener("dragover", e => e.preventDefault());
window.addEventListener("drop", async e => {
  e.preventDefault(); dragN = 0; $("#drop").hidden = true;
  const items = [...(e.dataTransfer.items || [])], out = [];
  const entries = items.map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  if (entries.length) { $("#progress").hidden = false; $("#progressText").textContent = "Procurando arquivos nas pastas…"; for (const en of entries) await walkEntry(en, out); $("#progress").hidden = true; }
  else out.push(...e.dataTransfer.files);
  importFiles(out);
});
let rT; window.addEventListener("resize", () => { clearTimeout(rT); rT = setTimeout(() => {
  if (state.view === "linha") { renderHist(); if (VT.on && Math.abs($("#timeline").clientWidth - VT.W) > 2) VT.relayout(); Scrub.measure(); }
  if (state.view === "mapa" && MapView.gm) MapView.gm.map.invalidateSize();
  if (state.view === "viagem" && Trip.gm) Trip.gm.map.invalidateSize();
}, 200); });
/* altura do que fica preso no topo (cabeçalho + barra de ferramentas): usada para rolar até um mês sem escondê-lo */
function setHdr() { document.documentElement.style.setProperty("--hdr", ($(".top").offsetHeight + $("#toolbar").offsetHeight) + "px"); }
if ("ResizeObserver" in window) { const ro = new ResizeObserver(setHdr); ro.observe($(".top")); ro.observe($("#toolbar")); } setHdr();
let stuckRaf = 0;
window.addEventListener("scroll", () => { if (stuckRaf) return; stuckRaf = requestAnimationFrame(() => {
  stuckRaf = 0; const tb = $("#toolbar"); tb.classList.toggle("stuck", scrollY > 4 && tb.getBoundingClientRect().top <= $(".top").offsetHeight + .5); }); }, { passive: true });
const recolor = () => {
  if (MapCfg.style === "tema") { MapView.gm && MapView.gm.setStyle(); Trip.gm && Trip.gm.setStyle(); }
  if (MapView.gm) { MapView.gm.recolor(); MapView.drawData(); MapView.legend(); } if (Trip.gm) { Trip.gm.recolor(); Trip.drawRoute(); Trip.show(Trip.i, true); }
};
new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

/* ---------- início ---------- */
Theme.init();
$("#pPlay").innerHTML = ic("play") + "Reproduzir";
$("#shPlay").innerHTML = ic("pause") + "Pausar";
Show.muteBtn();
updSel();
PWA.init();
if (typeof d3 === "undefined" || typeof exifr === "undefined") {
  document.querySelector("main").insertAdjacentHTML("afterbegin", emptyHTML("wifi-off", "As bibliotecas da página não carregaram", "Verifique a internet e recarregue a página."));
} else {
  Scrub.init();
  Intro.render();
  go(location.hash.slice(1) || "linha", false);
  loadSamples();
  renderRemember();
  FS.autoOpen().then(renderRemember);
}
