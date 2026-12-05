/* PhotoView · Mapa (Leaflet), período no mapa e busca de lugares */
/* ---------- mapas (Leaflet) ---------- */
const CFG_KEY = "pv-mapa";
const CFG_DEF = { style: "tema", mode: "agrupar", color: "ano", est: true, trail: false, labels: true, paises: true, miniaturas: true };
const THUMB_Z = 14, THUMB_MAX = 400, MINI_SIMPLES_Z = 8;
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
    /* mapas pequenos no estilo Simples: sem ruas nem detalhes, aproximar demais só mostra um borrão */
    if (this.mini) { this.map.setMaxZoom(key === "simples" ? MINI_SIMPLES_Z : 19); if (this.map.getZoom() > this.map.getMaxZoom()) this.map.setZoom(this.map.getMaxZoom(), { animate: false }); }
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
    const par = cityParents();   /* bairros de cidades grandes não viram rótulo de cidade */
    for (let i = 0; i < CDB.length; i++) { const c = CDB[i]; if (c[3] < thr || n > (this.mini ? 30 : 110)) break; if (par[i] >= 0 || named.has(c[0]) || !b.contains([c[4], c[5]])) continue; if (place(c[4], c[5], c[0], "city")) n++; }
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
    if (this.pos < 0 || !this.keys[this.pos]) return T("Todas as datas");
    const d = this.keys[this.pos][1], s = this.unit === "dia" ? (LANG === "en" ? `${fDay.format(d)}, ${d.getFullYear()}` : `${fDay.format(d)} de ${d.getFullYear()}`) : fMonth.format(d);
    return this.mode === "acum" ? tx`Até ${s}` : cap(s);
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
    const tabs = `<div class="seg" role="group" aria-label="Lista"><button type="button" data-tab="lugares" aria-pressed="${this.tab === "lugares"}">Lugares</button><button type="button" data-tab="paises" aria-pressed="${this.tab === "paises"}">${tx`Países (${vs.length})`}</button></div>`;
    let body;
    if (this.tab === "paises") {
      body = vs.length ? `<p class="note">Países com fotos, na ordem da primeira visita. Toque para ver as fotos.</p><div class="sidelist">${vs.map(s => `<button class="crow" type="button" data-cc="${esc(s.cc)}"><b>${esc(s.name)}</b><span class="val">${fNum.format(s.n)}</span>
        <small>${dayKey(s.first) === dayKey(s.last) ? tx`Visita em ${esc(dShort(s.first))}` : tx`Primeira visita: ${esc(dShort(s.first))}` + "<br>" + tx`Última visita: ${esc(dShort(s.last))}`}</small></button>`).join("")}</div>` : emptyHTML("globe", "Nenhum país neste período", "", "", "sm");
    } else {
      const pl = d3.rollups(geo, v => v.length, p => placeName(loc(p))).sort((a, b) => b[1] - a[1]).slice(0, 12);
      body = `<p class="note">${tx`${fNum.format(real)} com GPS`}${geo.length - real ? tx` e ${fNum.format(geo.length - real)} com local estimado pela foto mais próxima no tempo` : ""}${T(". Clique num círculo ou num lugar abaixo.")}</p>
        <div class="hbars sidelist">${pl.map(([n, c]) => `<button class="prow" type="button" data-place="${esc(n)}"><span class="lab">${esc(n)}</span><span class="val">${fNum.format(c)}</span><span class="track"><i style="width:${c / pl[0][1] * 100}%"></i></span></button>`).join("")}</div>
        ${no ? `<p class="note">${tx`${plural(no, "item não tem", "itens não têm")} local e aparecem só na linha do tempo.`}</p>` : ""}`;
    }
    el.innerHTML = `<span class="eyebrow">${esc(MapTime.label())}</span><h3>${plural(geo.length, "item no mapa", "itens no mapa")}</h3>${tabs}${body}`;
    el.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { this.tab = b.dataset.tab; this.side(null); });
    el.querySelectorAll("[data-place]").forEach(b => b.onclick = () => this.focusPlace(b.dataset.place));
    el.querySelectorAll("[data-cc]").forEach(b => b.onclick = () => { const s = this.visited.get(b.dataset.cc); if (s) { this.gm.fit(s.ps.map(loc), { maxZoom: 10, animate: true }); this.showPs(s.ps); } });
  },
  sideTrip(el, t) {
    const stops = tripStops(t);
    el.innerHTML = `<span class="eyebrow">${tx`Rota da viagem · ${esc(t.when)}`}</span><h3>${esc(t.name)}</h3>
      <p class="note">${tx`${plural(stops.length, "parada", "paradas")} em ordem de data, ligadas pela linha laranja. Toque numa parada para ver as fotos.`}</p>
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
    area.label = joinPt(topPlaces(inside, 2)) || T("área do mapa");
    state.filter.area = area; this.keepView = true; Trip.stop(); Trip.i = 0; renderAll();
    toast(tx`Mostrando só ${plural(state.V.length, "item", "itens")} desta área em todo o app. Toque de novo no botão para voltar.`);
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
    const minhas = new Set(mine.map(m => norm(m.name))), seen = new Set(), others = [];
    for (let i = 0; i < CDB.length && others.length < 7; i++) {
      const s = CDB_N[i]; if (!(s.startsWith(q) || s.includes("|" + q) || (q.length >= 4 && s.includes(q)))) continue;
      const c = CDB[i], sub = c[1] === "BR" ? (c[2] || ccName("BR")) : ccName(c[1]), k = norm(cityName(c)) + "|" + sub;   /* cidades com o mesmo nome em estados diferentes aparecem todas */
      if (minhas.has(norm(cityName(c))) || seen.has(k)) continue; seen.add(k);
      others.push({ name: cityName(c), sub, lat: c[4], lon: c[5] });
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
