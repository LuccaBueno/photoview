/* PhotoView · Viagem no tempo */
/* ---------- viagem no tempo ---------- */
const Trip = {
  i: 0, timer: null, gm: null, front: "stA", urls: [], L: [], scope: null, startAt: null, customIds: null,
  delay() { return +$("#pSpeed").value; },
  buildScope() {
    const V = state.V, sel = $("#scSel");
    const years = d3.groups(V, p => p.date.getFullYear()).reverse(), months = d3.groups(V, p => p.date.getFullYear() * 12 + p.date.getMonth()).reverse();
    const valid = new Set(["all", "custom"]); let html = `<option value="all">${tx`Tudo (${fNum.format(V.length)} itens)`}</option>`;
    if (this.customIds) { html += `<option value="pick">${tx`Lugar escolhido no mapa (${this.customIds.size})`}</option>`; valid.add("pick"); }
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
    $("#scEst").innerHTML = out.length ? `<b>${plural(out.length, "foto", "fotos")}</b>${out.length < base.length ? tx` de ${fNum.format(base.length)}` : ""}<br>${out.length * this.delay() < 60000 ? T("menos de 1 min") : tx`cerca de ${fmtETA(out.length * this.delay())}`}` : T("Nada neste período");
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
    $("#tWhere").textContent = (l ? l.place.label + (l.est ? T(" (estimado)") : "") : T("sem localização")) + (p.model ? " · " + p.model : "");
    $("#stCap").textContent = (p.video ? tx`▶ vídeo ${fmtDur(p.dur)}` + " · " : "") + p.name;
    if (!p.thumb && p.needThumb) ThumbQ.push(p.id);
    if (!p.file && p.fh && !p.video) { await getFile(p); if (this.L !== L0 || L0[this.i] !== p) return; }
    const src = p.video ? p.thumb : await displaySrc(p);
    if (this.L !== L0 || L0[this.i] !== p) return;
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
function isKept(u) { return Heic.kept(u) || state.photos.some(p => p.thumb === u || p.full === u); }
function fullSrc(p) { if (p.sample) return p.full; if (p.file && p.viewable && !p.video) return URL.createObjectURL(p.file); return p.thumb; }
