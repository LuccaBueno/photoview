/* PhotoView · Estado do app, formatos de data e número, ajustes de data salvos */
const TS = [0, 64, 92, 124, 164, 220], TS_M = [0, 56, 72, 92, 150, 240];   /* tamanho base das miniaturas no computador e no celular */
const state = {
  photos: [], byId: new Map(), V: [], moments: [], trips: [], allTrips: [], sample: true, view: "linha", nextId: 1,
  filter: null,
  selecting: false, sel: new Set(),
  rankBy: "sim",
  group: LS.get("pv-grupo", "dia"), size: LS.get("pv-tamanho", 3), order: LS.get("pv-ordem", "desc")
};

const FILTER_DEF = () => ({ q: "", type: "", places: [], cam: "", trip: "", from: "", to: "", per: [], wd: [], orient: "", size: "", noGps: false, est: false, noExif: false, dups: false, area: null, fav: false, album: "", people: [], sim: null });
state.filter = FILTER_DEF();

/* ---------- formatos ---------- */
/* formatos de data e número no idioma atual (refeitos em initFormats quando o idioma muda) */
let MES, fMonth, fMonthOnly, fLong, fDayHead, fTime, fDay, fFull, fNum;
function initFormats() {
  const L = LOC(), F = o => new Intl.DateTimeFormat(L, o);
  MES = LANG === "en" ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] : ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  fMonth = F({ month: "long", year: "numeric" }); fMonthOnly = F({ month: "long" });
  fLong = F({ weekday: "long", day: "numeric", month: "long", year: "numeric" }); fDayHead = F({ weekday: "short", day: "numeric", month: "short" });
  fTime = F({ hour: "2-digit", minute: "2-digit" }); fDay = F({ day: "numeric", month: "long" });
  fFull = F({ day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); fNum = new Intl.NumberFormat(L);
}
initFormats();
const dShort = d => `${d.getDate()} ${MES[d.getMonth()]} ${d.getFullYear()}`;
function dRange(a, b) {
  if (a.toDateString() === b.toDateString()) return dShort(a);
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${MES[a.getMonth()]} ${a.getFullYear()}`;
  if (a.getFullYear() === b.getFullYear()) return `${a.getDate()} ${MES[a.getMonth()]} – ${b.getDate()} ${MES[b.getMonth()]} ${a.getFullYear()}`;
  return `${dShort(a)} – ${dShort(b)}`;
}
const PER = h => h < 6 ? "madrugada" : h < 12 ? "manhã" : h < 18 ? "tarde" : "noite";
const stamp = d => d ? `'${String(d.getFullYear()).slice(2)} ${String(d.getMonth() + 1).padStart(2, " ")} ${String(d.getDate()).padStart(2, " ")}` : "";
const fmtSize = b => b >= 1073741824 ? dec(b / 1073741824, 2) + " GB" : b > 1048576 ? dec(b / 1048576, 1) + " MB" : Math.round(b / 1024) + " KB";
const fmtDur = s => s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}` : "";
const fmtK = n => n >= 1000 ? dec(n / 1000, n >= 10000 ? 0 : 1) + (LANG === "en" ? "k" : " mil") : String(n);
const fmtETA = ms => { const s = ms / 1000; if (s < 60) return T("menos de 1 min"); if (s < 3600) return `${Math.round(s / 60)} min`; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return `${h} h${m ? " " + m + " min" : ""}`; };
const toLocalInput = d => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const plural = (n, a, b) => `${fNum.format(n)} ${n === 1 ? T(a) : T(b)}`;
const joinPt = a => a.length <= 1 ? (a[0] || "") : a.slice(0, -1).join(", ") + (LANG === "en" ? " and " : " e ") + a[a.length - 1];
const dayKey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const dayNum = d => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const norm = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function pickEven(arr, k) {
  if (arr.length <= k) return arr.slice();
  const out = []; for (let i = 0; i < k; i++) out.push(arr[Math.floor((i + .5) * arr.length / k)]); return out;
}
const hav = (a, b, c, d) => { const r = Math.PI / 180, dLa = (c - a) * r, dLo = (d - b) * r;
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLo / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };

/* ---------- ajustes de data salvos ---------- */
const ADJ_KEY = "photoview-ajustes";
let adj = LS.get(ADJ_KEY, {}) || {};
const saveAdj = () => LS.set(ADJ_KEY, adj);
const adjKey = p => p.path + "|" + p.size;
