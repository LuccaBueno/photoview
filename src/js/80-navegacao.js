/* PhotoView · Navegação entre abas, avisos, atalhos e app instalável */
/* ---------- navegação ---------- */
const VIEWS = ["linha", "mapa", "viagem", "albuns", "neste-dia", "numeros", "revisar", "pessoas"];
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
  if (v === "numeros") requestAnimationFrame(balanceStats);
  if (v === "revisar") Review.show();
  if (v === "pessoas") People.render();
  Content.rankBar();
}
function renderAll() {
  state.V = visible(); state.moments = computeMoments(state.V); state.trips = tripsIn(state.V);
  const prim = state.photos.filter(p => !hiddenItem(p)).length, fc = filterCount();
  $("#n-linha").textContent = state.V.length ? fNum.format(state.V.length) : "";
  $("#n-mapa").textContent = geoV().length ? fNum.format(geoV().length) : "";
  if (state.sample) $("#sampleCount").textContent = tx`${prim} fotos de exemplo`;
  const V = state.V, span = V.length ? ` · ${dRange(V[0].date, V[V.length - 1].date)}` : "";
  $("#fCount").textContent = (fc ? tx`Mostrando ${fNum.format(V.length)} de ${fNum.format(prim)}` : plural(prim, "item", "itens")) + span;
  $("#histToggle").hidden = state.view !== "linha" || !V.length;
  $("#fBadge").hidden = !fc; $("#fBadge").textContent = fc; renderChips(); syncFilterUI();
  renderTimeline(); renderOnDay(); renderStats();
  $("#n-albuns").textContent = Lib.fav.size || Lib.albums.length ? fNum.format(Lib.fav.size + Lib.albums.length) : "";
  if (state.view === "albuns") renderAlbums();
  if (state.view === "revisar") Review.show(); else Review.res = null;
  MapView.sel = null; MapTime.stop(); MapTime.pos = -1; MapView.updArea(); MapView.render(true);
  if (state.view === "viagem") Trip.render(); else { Trip.buildScope(); Trip.compute(); }
  People.after(); Content.after(); Content.rankBar(); Content.panel();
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
  ["Em qualquer aba", [["[?]", "Mostrar esta lista"], ["[/]", "Buscar nas fotos"], ["[1] a [8]", "Ir para uma aba"], ["[T]", "Trocar o tema"], ["[Esc]", "Fechar menus e janelas"]]],
  ["Linha do tempo", [["[+] ou [−]", "Miniaturas maiores ou menores"], ["[Ctrl] + rolar", "Miniaturas maiores ou menores"], ["[S]", "Selecionar fotos"], ["[P]", "Apresentação"]]],
  ["Foto aberta", [["[←] [→]", "Foto anterior ou próxima"], ["[F]", "Favoritar"], ["[L]", "Tocar o movimento (Live Photo)"], ["[+] [−] [0]", "Ampliar, reduzir, tamanho normal"], ["Rolar ou dois cliques", "Ampliar a foto"], ["[I]", "Mostrar ou esconder as informações"], ["[Esc]", "Fechar a foto"]]],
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
