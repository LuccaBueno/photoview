/* PhotoView · Idioma da interface: Português (padrão) ou English, salvo em pv-idioma
   Os textos ficam em português no código. T("texto") e tx`texto ${valor}` procuram a tradução no
   dicionário EN (00-en.js), cuja chave é o texto em português (com {} no lugar de cada valor). */
const LANGS = { pt: "Português", en: "English" };
let LANG = (() => { const v = LS.get("pv-idioma", null); return LANGS[v] ? v : /^pt/i.test(navigator.language || "pt") ? "pt" : "en"; })();
const LOC = () => LANG === "en" ? "en-US" : "pt-BR";
/* procura a tradução; se a chave tiver espaços nas pontas, procura sem eles e mantém os espaços */
const enOf = s => { if (EN[s] != null) return EN[s]; const k = s.trim(); return k !== s && EN[k] != null ? s.replace(k, EN[k]) : null; };
const T = s => { if (LANG !== "en" || s == null || s === "") return s; const v = enOf(String(s)); return v == null ? s : v; };
/* tx`Mostrando ${a} de ${b}` -> chave "Mostrando {} de {}"; a tradução pode usar {} em ordem ou {0}, {1}... */
function tx(strs, ...vals) {
  const k = strs.join("{}"), e = LANG === "en" ? enOf(k) : null, s = e == null ? k : e; let i = 0;
  return s.replace(/\{(\d*)\}/g, (_, n) => { const v = vals[n === "" ? i++ : +n]; return v == null ? "" : v; });
}
/* número decimal com vírgula (pt) ou ponto (en) */
const dec = (x, d) => { const s = typeof x === "number" ? x.toFixed(d) : String(x); return LANG === "en" ? s : s.replace(".", ","); };
/* textos fixos na página: guarda o original em português e troca pelo idioma atual.
   Um observador traduz sozinho (em inglês) todo texto fixo que entra na página: avisos, painéis, opções,
   title e aria-label. Textos com valores no meio usam tx`...` no código. */
/* textos que parecem português e ficaram sem tradução (usado pelos testes) */
const i18nMiss = new Set(), PT_TXT = /[ãõçáéíóúâêô]|(de|do|da|dos|das|em|com|sem|para|não|você|seu|sua|fotos?|vídeos?|itens?|lugar(es)?|viage(m|ns)|abrir|ver|toque|mostrar|nenhum|nenhuma|todas?|todos)/i;
const I18N_ATTR = ["title", "aria-label", "placeholder", "alt"], i18nOrig = new WeakMap(), i18nAttr = new WeakMap();
function trText(n) {
  const p = n.parentElement; if (!p || p.closest("script,style,[data-noi18n]")) return;
  let e = i18nOrig.get(n);
  if (!e || n.nodeValue !== e.v) { e = { o: n.nodeValue }; i18nOrig.set(n, e); }   /* o código trocou o texto: esse é o novo original */
  const k = e.o.trim(); if (!k) return;
  const v = T(k), nv = v === k ? e.o : e.o.replace(k, v); e.v = nv;
  if (v === k && LANG === "en" && PT_TXT.test(k)) i18nMiss.add(k);
  if (n.nodeValue !== nv) n.nodeValue = nv;
}
function trAttr(el, a) {
  if (!el.hasAttribute(a) || el.closest("[data-noi18n]")) return;
  let m = i18nAttr.get(el); if (!m) { m = {}; i18nAttr.set(el, m); }
  const cur = el.getAttribute(a); let e = m[a];
  if (!e || cur !== e.v) e = m[a] = { o: cur };
  e.v = T(e.o); if (cur !== e.v) el.setAttribute(a, e.v);
  if (e.v === e.o && LANG === "en" && PT_TXT.test(e.o)) i18nMiss.add(e.o);
}
function translateDOM(root = document.body) {
  if (root.nodeType === 3) { trText(root); return; }
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) trText(n);
  const els = [root, ...root.querySelectorAll(I18N_ATTR.map(a => `[${a}]`).join(","))];
  for (const el of els) for (const a of I18N_ATTR) if (el.hasAttribute && el.hasAttribute(a)) trAttr(el, a);
}
const i18nMO = new MutationObserver(ms => {
  if (LANG !== "en") return;
  for (const m of ms) {
    if (m.type === "childList") { for (const n of m.addedNodes) if (n.nodeType === 1 || n.nodeType === 3) translateDOM(n); }
    else if (m.type === "characterData") trText(m.target);
    else if (m.type === "attributes") trAttr(m.target, m.attributeName);
  }
});
i18nMO.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: I18N_ATTR });
/* troca o idioma sem recarregar: refaz formatos, nomes de lugares e tudo o que está na tela */
function langSync() {
  document.documentElement.lang = LANG === "en" ? "en" : "pt-BR";
  document.querySelectorAll("[data-lang-set]").forEach(b => b.setAttribute("aria-checked", b.dataset.langSet === LANG));
}
function setLang(l) {
  if (!LANGS[l] || l === LANG) { langSync(); return; }
  LANG = l; LS.set("pv-idioma", l); langSync();
  initFormats(); initDN(); placeCache.clear(); CDB_N = null;
  for (const p of state.photos) { if (p.lat != null) p.place = placeOf(p.lat, p.lon); p._h = p._k = null; }
  translateDOM(document.body);
  /* textos que o código escreve uma vez só */
  $("#btnSelect span").textContent = T(state.selecting ? "Parar de selecionar" : "Selecionar fotos");
  $("#pPlay").innerHTML = ic(Trip.timer ? "pause" : "play") + T(Trip.timer ? "Pausar" : "Reproduzir");
  $("#shPlay").innerHTML = ic(Show.playing ? "pause" : "play") + T(Show.playing ? "Pausar" : "Continuar");
  Theme.apply(); TripVideo.btn(); Show.muteBtn(); LB.panelSync(); updSel(); renderRemember();
  derive(); renderAll();
  if (!$("#lb").hidden) LB.show();
  if (!$("#retro").hidden) Retro.render();
  if (!$("#mapCfg").hidden) MapView.renderCfg();
  for (const g of [MapView.gm, Trip.gm, LB.gm]) if (g) g.updLabels();
  toast(LANG === "en" ? "Language: English." : "Idioma: Português.");
}
