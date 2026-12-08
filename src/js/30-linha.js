/* PhotoView · Miniaturas, linha do tempo virtual, barra de datas e seleção */
/* ---------- miniaturas ---------- */
function thumbEl(p) {
  return p.thumb ? `<img src="${p.thumb}" data-id="${p.id}" alt="" loading="lazy" decoding="async">`
    : `<span class="ph${p.needThumb || p.sample ? "" : " fail"}" data-ph="${p.id}">${p.needThumb || p.sample ? "" : T(p.video ? "vídeo" : "sem prévia")}</span>`;
}
/* miniatura: ao passar o mouse aparece um degradê com data, hora e local; na linha do tempo, também o círculo de seleção */
const favIco = () => `<span class="fv" title="${T("Favorita")}">${ic("star")}</span>`;
function tileHTML(p, small, selectable) {
  const l = loc(p), fav = Lib.isFav(p), d = p.date;
  const pl = l ? `<span class="pl"><span class="pin${l.est ? " est" : ""}">${ic("map-pin")}</span>${esc(placeName(l))}</span>` : "";
  const bd = (state.csOnly.has(p.id) ? `<span class="csb" title="${T("Achada pelo que aparece na foto")}">${ic("sparkles")}${T("por conteúdo")}</span>` : "") + (p.live ? `<span class="live" title="${T("Live Photo: foto com movimento")}">${ic("circle-dot")}Live</span>` : "") + (p.video ? `<span>${ic("play")}${fmtDur(p.dur)}</span>` : "") + (p.copies && p.copies.length ? `<span title="${tx`${p.copies.length + 1} arquivos iguais`}">×${p.copies.length + 1}</span>` : "");
  const lbl = `${cap(fLong.format(d))}, ${fTime.format(d)}${l ? ", " + l.place.label + (l.est ? T(" (local estimado)") : "") : ""}${p.video ? T(", vídeo") : ""}${p.live ? ", Live Photo" : ""}${fav ? T(", favorita") : ""}`;
  return `<button class="tile${small ? " sm" : ""}${state.sel.has(p.id) ? " sel" : ""}${fav ? " isfav" : ""}" type="button" data-open="${p.id}" aria-label="${esc(lbl)}">${thumbEl(p)}` +
    `<span class="ov" aria-hidden="true"><b>${dShort(d)}</b><span>${fTime.format(d)}</span>${small ? "" : pl}</span>` +
    (p.edited ? `<span class="d" title="${T("Data ajustada por você")}">${d.getDate()}</span>` : "") + (bd ? `<span class="bdg">${bd}</span>` : "") + (fav ? favIco() : "") +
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
const selBtn = key => state.selecting ? `<button class="btn mini" type="button" data-selgroup="${key}">${T("Selecionar")}</button>` : "";
/* listas de fotos por grupo (dia, momento, lista do mapa): usadas para selecionar um grupo e na lista ao lado do mapa */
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
    host.innerHTML = state.photos.length ? (Content.pending && state.filter.q.trim() ? emptyHTML("sparkles", "Procurando pelo conteúdo das fotos…")
      : emptyHTML("search-x", "Nada com esses filtros", "Tente outra busca ou tire alguns filtros.", clearFiltersBtn() + (!Content.on && state.filter.q.trim() ? `<button class="btn" type="button" data-cs-open>${ic("sparkles")}${T("Buscar pelo que aparece nas fotos")}</button>` : "")))
      : emptyHTML("images", "Nenhuma foto ainda", "Abra a pasta das suas fotos para vê-las aqui, em ordem de data.", openDirBtn());
    $("#histSvg").innerHTML = ""; $("#hist").hidden = true; Scrub.build(); return;
  }
  syncHist();
  const years = ord(d3.groups(list, p => p.date.getFullYear()));
  /* resultados por semelhança: grade única, da mais parecida para a menos (em qualquer agrupamento) */
  if (state.ranked && state.rankBy !== "data") { host.innerHTML = ""; VT.build(null, rankedList()); VT.paint(); }
  else if (g === "ano") host.innerHTML = renderYears(years);
  else if (g === "mes") host.innerHTML = years.map(([y, ps]) => yearHead(y, ps) + `<div class="mcards">${ord(d3.groups(ps, p => p.date.getMonth())).map(([m, mp]) => monthCard(y, m, mp)).join("")}</div></div>`).join("");
  else { host.innerHTML = ""; VT.build(years, state.ranked && state.rankBy !== "data" ? rankedList() : null); VT.paint(); }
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
  build(years, flat) {
    const host = $("#timeline"), G = this.GAP, mom = state.group === "momento";
    const W = this.W = Math.max(200, host.clientWidth || 900), base = (W < 600 ? TS_M : TS)[state.size];
    /* as miniaturas crescem um pouco para preencher a linha inteira, sem sobra à direita */
    const cols = Math.max(1, Math.floor((W + G) / (base + G))), s = Math.floor((W - (cols - 1) * G) / cols);
    host.style.setProperty("--ts", s + "px");
    const dmin = Math.min(W, state.selecting ? 250 : 150);
    const segs = this.segs = [], push = (h, o) => { o.y = y; o.h = h; segs.push(o); y += h; };
    let y = 0;
    if (flat) {
      const gr = { key: "rk", ps: flat }, rows = Math.ceil(flat.length / cols); GL.set("rk", flat);
      for (let r = 0; r < rows; r += this.CH) { const rr = Math.min(this.CH, rows - r), last = r + rr >= rows;
        push(rr * (s + G) + (last ? this.LG - G : 0), { k: "ck", gr, head: false, a: r * cols, b: Math.min(flat.length, (r + rr) * cols) }); }
      this.H = y; host.style.height = y + "px"; this.on = true; return;
    }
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
    if (gr.mo) { const mo = gr.mo; return `<div class="dayhead"><b>${esc(mo.place)}</b><span>${esc(mo.when)} · ${mo.range} · ${gr.ps.length}</span>${mo.allEst ? `<span class="est">${T("local estimado")}</span>` : ""}${selBtn(gr.key)}</div>`; }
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
      <div class="trips"><button class="trip-chip" type="button" data-retro="${y}" title="${T("Números, lugares, viagens e as melhores fotos do ano")}">${ic("sparkles")}${tx`Retrospectiva de ${y}`}</button></div>
      ${trips.length ? `<div class="trips"><span class="eyebrow">${T("Viagens")}</span>${trips.map(t => `<button class="trip-chip" type="button" data-trip="${t.i}" title="${T("Reproduzir na viagem no tempo")}">${ic("route")}${esc(t.name)} · ${esc(t.when.replace(" " + y, ""))}</button>`).join("")}</div>` : ""}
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
    .append("title").text(m => `${fMonth.format(m)}: ${plural(counts.get(+m), "item", "itens")}`);
  const yrs = d3.timeYear.range(d3.timeYear.ceil(first), last), step = Math.ceil(yrs.length / Math.max(1, Math.floor(W / 56))), g = svg.append("g");
  yrs.forEach((yd, i) => { if (i % step) return; const xx = x(+yd); if (xx == null) return;
    g.append("line").attr("x1", xx).attr("x2", xx).attr("y1", H - pad.b).attr("y2", H - pad.b + 5);
    g.append("text").attr("x", xx + 3).attr("y", H - 4).text(yd.getFullYear()); });
  svg.append("text").attr("x", W).attr("y", 8).attr("text-anchor", "end").text(tx`máx. ${fNum.format(max)}/mês`);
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
    const TOT = this.total(), H = this.el.clientHeight, off = hdrH() + 12, t0 = $("#timeline").getBoundingClientRect().top + scrollY;
    this.marks = VT.on ? VT.marks.map(m => ({ top: Math.max(0, t0 + m.top - off), label: m.label, yr: String(m.yr) })) : this.els.map(el => ({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - off), label: el.dataset.label, yr: el.dataset.mark.slice(0, 4) })).sort((a, b) => a.top - b.top);
    let html = "", lastY = -99, lastYear = null;
    for (const m of this.marks) {
      if (m.yr === lastYear) continue; lastYear = m.yr;
      const y = Math.min(1, m.top / TOT) * H; if (y - lastY < 16 || y > H - 6) continue; lastY = y;
      html += `<span class="yl" style="top:${y}px">${m.yr}</span>`;
    }
    if (force || html !== this.last) { this.last = html; this.el.innerHTML = html + '<i class="knob"></i><span class="bub"></span>'; this.knob = $(".knob", this.el); this.bub = $(".bub", this.el); }
    this.onScroll(true);
  },
  labelAt(sy) { let lo = 0, hi = this.marks.length - 1, r = 0; while (lo <= hi) { const m = (lo + hi) >> 1; if (this.marks[m].top <= sy + 2) { r = m; lo = m + 1; } else hi = m - 1; } return this.marks[r] && this.marks[r].label; },
  move(e) { const r = this.el.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)), TOT = this.total(); scrollTo(0, f * TOT); this.showBub(f * r.height, this.labelAt(f * TOT)); },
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
  $("#btnSelect").setAttribute("aria-checked", on); $("#btnSelect span").textContent = T(on ? "Parar de selecionar" : "Selecionar fotos");
  $("#selbar").hidden = !on; if (!on) state.sel.clear();
  renderTimeline(); observeThumbs(); updSel();
}
function updSel() {
  const n = state.sel.size; $("#selN").textContent = plural(n, "selecionada", "selecionadas");
  const first = [...state.sel].map(id => state.byId.get(id)).filter(Boolean).sort((a, b) => a.date - b.date)[0];
  if (first) $("#adjAt").value = toLocalInput(first.date);
  ["adjApply", "adjSet", "adjReset", "selNone", "selFav", "selAlb"].forEach(id => $("#" + id).disabled = !n);
  const ps = [...state.sel].map(id => state.byId.get(id)).filter(Boolean);
  $("#selFav").innerHTML = ic("star") + T(ps.length && ps.every(p => Lib.isFav(p)) ? "Tirar dos favoritos" : "Favoritar");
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
  afterEdit(tx`Datas de ${plural(state.sel.size, "item ajustadas", "itens ajustadas")}.`);
}
function afterEdit(msg) { derive(); renderAll(); updSel(); toast(msg); }
