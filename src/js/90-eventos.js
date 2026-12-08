/* PhotoView · Eventos da página */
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
/* idioma */
$("#btnLang").onclick = () => Menu.toggle($("#btnLang"), $("#langMenu"));
$("#langMenu").addEventListener("click", e => { const b = e.target.closest("[data-lang-set]"); if (b) { Menu.close(true); setLang(b.dataset.langSet); } });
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
  else if (e.target.closest("[data-cs-open]")) Content.openPanel();
});
/* busca por conteúdo: botão na busca, item do menu ⋯, painel, Pausar/Continuar e ordem dos resultados */
$("#csBtn").onclick = () => { Content.panel(true); Menu.toggle($("#csBtn"), $("#csPanel")); };
$("#btnCs").onclick = e => { e.stopPropagation(); Menu.close(); Content.openPanel(); };
document.addEventListener("click", e => {
  const b = e.target.closest("[data-cs-act]"); if (!b) return;
  const a = b.dataset.csAct;
  if (a === "on") Content.enable(); else if (a === "wipe") { Menu.close(); Content.wipe(); } else if (a === "pause") Content.pause(); else if (a === "resume") Content.resume();
});
$("#rankBar").addEventListener("click", e => { const b = e.target.closest("[data-rank]"); if (!b || state.rankBy === b.dataset.rank) return; state.rankBy = b.dataset.rank; Content.rankBar(); renderTimeline(); observeThumbs(); scrollTo(0, 0); });
$("#lbSim").onclick = () => { const p = LB.list[LB.i]; if (!p) return; LB.close(); Content.similar(p); };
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
  else if (t.dataset.people) tog("people");
  else if (FMAP[t.id]) f[FMAP[t.id]] = t.type === "checkbox" ? t.checked : t.value;
  else return;
  applyFilters();
});
$("#fPlacesQ").addEventListener("input", renderPlaceOpts);
$("#fPeopleQ").addEventListener("input", renderPeopleOpts);
$("#fPeopleNone").onclick = () => { state.filter.people = []; renderPeopleOpts(); applyFilters(); };
document.addEventListener("click", e => { const d = $("#fPeople"); if (d.open && !d.contains(e.target)) d.open = false; });
$("#fPlacesNone").onclick = () => { state.filter.places = []; renderPlaceOpts(); applyFilters(); };
document.addEventListener("click", e => { const d = $("#fPlaces"); if (d.open && !d.contains(e.target)) d.open = false; });
let qT;
$("#fQ").addEventListener("input", e => { if (Menu.cur && Menu.cur.el.id === "csPanel") Menu.close(); clearTimeout(qT); qT = setTimeout(() => { state.filter.q = e.target.value; applyFilters(); }, 300); });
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
  const tr = e.target.closest("[data-trip]"); if (tr) { Retro.close(); Trip.playTrip(+tr.dataset.trip); return; }
  const po = e.target.closest("#rtPage [data-ppl-open]"); if (po) { Retro.close(); People.open(po.dataset.pplOpen); return; }
  const ry = e.target.closest("[data-retro]"); if (ry) { Retro.open(+ry.dataset.retro); return; }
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
  /* na linha do tempo, as setas percorrem tudo o que está sendo mostrado (com os filtros), na ordem da tela */
  if (t.closest("#timeline")) { LB.open(id, state.ranked && state.rankBy !== "data" ? rankedList() : ord(state.V)); return; }
  const gl = t.closest("[data-gl]"), holder = t.closest("[data-list]");
  LB.open(id, gl ? GL.get(gl.dataset.gl) : holder ? holder.dataset.list.split(",").map(Number).map(i => state.byId.get(i)).filter(Boolean) : null);
});
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && e.target.matches(".duplist [data-open]")) { e.target.click(); return; }
  if ($("#dlg").open || $("#keysDlg").open) return;
  if (Menu.key(e)) return;
  if (!$("#show").hidden) { if (e.key === "Escape") Show.exit(); else if (e.key === "ArrowLeft") Show.go(-1); else if (e.key === "ArrowRight") Show.go(1); else if (e.key === " ") { e.preventDefault(); Show.toggle(); } Show.ui(false); return; }
  if (!$("#albMenu").hidden && e.key === "Escape") { AlbMenu.close(); return; }
  if (!$("#pplMenu").hidden && e.key === "Escape") { PplMenu.close(); return; }
  if (!$("#retro").hidden && $("#lb").hidden) { if (e.key === "Escape") Retro.close(); return; }
  if (!$("#lb").hidden) { if (e.key === "Escape") LB.close(); else if (e.key === "ArrowLeft") LB.step(-1); else if (e.key === "ArrowRight") LB.step(1); else if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey) LB.toggleFav(); else if ((e.key === "l" || e.key === "L") && !e.ctrlKey && !e.metaKey) LB.playLive();
    else if ((e.key === "i" || e.key === "I") && !e.ctrlKey && !e.metaKey) LB.panel();
    else if (e.key === "+" || e.key === "=") Zoom.by(1.6); else if (e.key === "-" || e.key === "_") Zoom.by(1 / 1.6); else if (e.key === "0") Zoom.reset(true);
    return; }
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
  else if (/^[1-8]$/.test(k)) go(VIEWS[+k - 1]);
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
$("#lbLive").onclick = () => LB.playLive();
$("#lbAlb").onclick = e => { const p = LB.list[LB.i]; if (p) AlbMenu.open(e.currentTarget, [p]); };
$("#lbShow").onclick = () => { const p = LB.list[LB.i], list = LB.list; Show.start(list, p && p.id); };
/* favoritos, álbuns, apresentação e planilha */
$("#btnShow").onclick = () => Show.start(state.V);
$("#btnCsv").onclick = () => exportCSV();
$("#rvCsv").onclick = () => Review.csv();
$("#btnRetro").onclick = () => Retro.open();
$("#rtClose").onclick = () => Retro.close();
$("#rtPng").onclick = () => Retro.png();
$("#rtYear").onchange = e => { Retro.year = +e.target.value; Retro.render(); };
$("#pRec").onclick = () => TripVideo.toggle();
/* Pessoas */
$("#pplWipe").onclick = () => People.wipe();
$("#pplBody").addEventListener("click", e => {
  if (e.target.closest("#pplOn")) People.enable();
  const op = e.target.closest("[data-ppl-open]"); if (op) { People.open(op.dataset.pplOpen); return; }
  const mn = e.target.closest("[data-ppl-menu]"); if (mn) { const x = People.get(mn.dataset.pplMenu); if (x) { e.stopPropagation(); if (!$("#pplMenu").hidden && PplMenu.x === x) PplMenu.close(); else PplMenu.open(mn, x); } return; }
  const pz = e.target.closest("#pplPause"); if (pz) { if (pz.dataset.act === "resume") Faces.resume(); else Faces.pause(); }
});
let thrT;
$("#pplBody").addEventListener("input", e => { if (e.target.id === "pplThr") { clearTimeout(thrT); thrT = setTimeout(() => People.setThr(+e.target.value), 150); } });
$("#rvBody").addEventListener("click", e => {
  const m = e.target.closest("[data-rv-more]"); if (m) { Review.more[m.dataset.rvMore] = true; Review.render(); return; }
  const f = e.target.closest("[data-rv-fav]"); if (f) Review.favBest(+f.dataset.rvFav);
});
$("#albNew").onclick = async () => { const n = await ask("Novo álbum", { text: "Dê um nome para o álbum. Depois, abra fotos e toque em “Pôr em álbum…”.", ok: "Criar" }); if (n) { Lib.create(n); Lib.changed(); toast(tx`Álbum “${n}” criado.`); } };
$("#albList").addEventListener("click", async e => {
  const o = e.target.closest("[data-alb-open]"), s = e.target.closest("[data-alb-show]"), r = e.target.closest("[data-alb-ren]"), d = e.target.closest("[data-alb-del]");
  if (o) { const id = o.dataset.albOpen; if (id === "__fav") { state.filter.fav = true; state.filter.album = ""; } else { state.filter.album = id; state.filter.fav = false; } applyFilters(); go("linha"); }
  else if (s) Show.start(albumPhotos(s.dataset.albShow));
  else if (r) { const a = Lib.get(r.dataset.albRen); if (!a) return; const n = await ask("Renomear álbum", { value: a.name, ok: "Salvar" }); if (n) Lib.rename(a, n); }
  else if (d) { const a = Lib.get(d.dataset.albDel); if (!a) return;
    if (await ask(tx`Apagar o álbum “${a.name}”?`, { text: "Só o álbum é apagado. As fotos continuam no seu computador e nos outros álbuns.", ok: "Apagar álbum", input: false })) { Lib.del(a); toast("Álbum apagado. Nenhuma foto foi apagada."); } }
});
$("#selFav").onclick = () => { const ps = [...state.sel].map(id => state.byId.get(id)).filter(Boolean); if (!ps.length) return; const on = !ps.every(p => Lib.isFav(p)); Lib.setFav(ps, on); updSel(); toast(on ? (ps.length > 1 ? tx`${plural(ps.length, "foto marcada", "fotos marcadas")} como favoritas.` : tx`${plural(ps.length, "foto marcada", "fotos marcadas")} como favorita.`) : T("Tiradas dos favoritos.")); };
$("#selAlb").onclick = e => AlbMenu.open(e.currentTarget, [...state.sel].map(id => state.byId.get(id)).filter(Boolean));
$("#pplMenu").addEventListener("click", e => { const b = e.target.closest("[data-ppl-act]"); if (b) PplMenu.act(b.dataset.pplAct); });
document.addEventListener("click", e => { const m = $("#pplMenu"); if (!m.hidden && !m.contains(e.target) && !e.target.closest("[data-ppl-menu]")) PplMenu.close(); });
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
$("#lb").addEventListener("click", e => { if (e.target.classList.contains("pic") && !Zoom.moved && Zoom.s <= 1.01) LB.close(); });
Zoom.init();
$("#lbPanel").onclick = () => LB.panel();
/* rostos no painel do visualizador: abrir a pessoa, dar nome, não é esta pessoa; passar o mouse marca o rosto na foto */
$("#lbMeta").addEventListener("click", e => {
  const p = LB.list[LB.i]; if (!p) return;
  const o = e.target.closest("[data-ppl-open]"); if (o) { LB.close(); People.open(o.dataset.pplOpen); return; }
  const n = e.target.closest("[data-lb-name]"); if (n) { const x = People.get(n.dataset.lbName); if (x) People.rename(x); return; }
  const x = e.target.closest("[data-lb-not]"); if (x) { const pr = People.get(x.dataset.lbNot); if (pr) People.notThis(pr, p); }
});
for (const ev of ["mouseover", "focusin"]) $("#lbMeta").addEventListener(ev, e => { const f = e.target.closest("[data-face]"); LB.faceBox(f ? +f.dataset.face : -1); });
for (const ev of ["mouseout", "focusout"]) $("#lbMeta").addEventListener(ev, e => { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest("[data-face]")) LB.faceBox(-1); });
$("#lbMini").onclick = () => $("#lbMap").click();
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
  if (!$("#lb").hidden) { Zoom.reset(); if (LB.gm) LB.gm.map.invalidateSize(); }
}, 200); });
/* altura do que fica preso no topo (cabeçalho + barra de ferramentas): usada para rolar até um mês sem escondê-lo */
function setHdr() { document.documentElement.style.setProperty("--hdr", ($(".top").offsetHeight + $("#toolbar").offsetHeight) + "px"); }
if ("ResizeObserver" in window) { const ro = new ResizeObserver(setHdr); ro.observe($(".top")); ro.observe($("#toolbar")); } setHdr();
let stuckRaf = 0;
window.addEventListener("scroll", () => { if (stuckRaf) return; stuckRaf = requestAnimationFrame(() => {
  stuckRaf = 0; const tb = $("#toolbar"); tb.classList.toggle("stuck", scrollY > 4 && tb.getBoundingClientRect().top <= $(".top").offsetHeight + .5); }); }, { passive: true });
const recolor = () => {
  if (LB.gm && MapCfg.style === "tema") LB.gm.setStyle(); if (LB.gm) LB.gm.recolor();
  if (MapCfg.style === "tema") { MapView.gm && MapView.gm.setStyle(); Trip.gm && Trip.gm.setStyle(); }
  if (MapView.gm) { MapView.gm.recolor(); MapView.drawData(); MapView.legend(); } if (Trip.gm) { Trip.gm.recolor(); Trip.drawRoute(); Trip.show(Trip.i, true); }
};
new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
