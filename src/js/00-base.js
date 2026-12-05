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
const emptyHTML = (icon, title, text = "", act = "", cls = "") => `<div class="empty ${cls}"><span class="ei">${ic(icon)}</span><b>${T(title)}</b>${text ? `<p>${T(text)}</p>` : ""}${act}</div>`;
const openDirBtn = (cls = "primary") => `<button class="btn ${cls}" type="button" data-open-dir>${ic("folder-open")}${T("Abrir pasta")}</button>`;
const clearFiltersBtn = () => `<button class="btn" type="button" data-clear-filters>${ic("x")}${T("Limpar filtros")}</button>`;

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
  cycle() { const o = ["auto", "claro", "escuro"]; this.set(o[(o.indexOf(this.pref) + 1) % 3]); toast(tx`Tema: ${T(this.NAMES[this.pref])}.`); },
  apply() {
    const d = this.dark(), r = document.documentElement, t = d ? "dark" : "light";
    if (r.getAttribute("data-theme") !== t) r.setAttribute("data-theme", t);
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.content = d ? "#0e1116" : "#ffffff");
    document.querySelectorAll("[data-theme-set]").forEach(b => b.setAttribute("aria-checked", b.dataset.themeSet === this.pref));
    const b = document.getElementById("btnTheme");
    if (b) { b.innerHTML = ic(this.pref === "auto" ? "sun-moon" : this.pref === "escuro" ? "moon" : "sun"); b.title = tx`Tema: ${T(this.NAMES[this.pref])} (tecla T)`; }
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
