/* PhotoView · Visualizador de fotos */
/* ---------- visualizador ---------- */
const LB = {
  list: [], i: 0, url: null, vurl: null,
  open(id, list) { this.list = list && list.length ? list : state.V; this.i = Math.max(0, this.list.findIndex(p => p.id === id)); this.panelSync(); $("#lb").hidden = false; document.body.style.overflow = "hidden"; this.show(); $("#lbClose").focus(); },
  close() { $("#lb").hidden = true; document.body.style.overflow = ""; this.rel(); },
  rel() {
    if (this.url && this.url.startsWith("blob:") && !isKept(this.url)) URL.revokeObjectURL(this.url); this.url = null;
    const v = $("#lbVid"); v.onended = v.onerror = null; v.controls = true; v.classList.remove("live"); v.pause(); v.removeAttribute("src"); v.load(); if (this.vurl) URL.revokeObjectURL(this.vurl); this.vurl = null;
    $("#lbLive").setAttribute("aria-pressed", "false");
  },
  show() {
    const p = this.list[this.i]; if (!p) return; this.rel(); $("#lbNote").hidden = true; $("#lbFaceBox").hidden = true; Zoom.reset();
    $("#lbLive").hidden = !p.live;
    if (!p.file && p.fh) getFile(p).then(f => { if (f && !$("#lb").hidden && this.list[this.i] === p) this.show(); });
    const img = $("#lbImg"), vid = $("#lbVid");
    if (p.video && p.file) { img.hidden = true; vid.hidden = false; this.vurl = URL.createObjectURL(p.file); vid.src = this.vurl; vid.poster = p.thumb || ""; }
    else {
      vid.hidden = true; img.hidden = false; img.alt = p.name;
      if (isHeic(p) && (p.file || p.fh)) {
        /* HEIC: mostra a miniatura na hora e troca pela foto em tamanho real quando a conversão termina */
        img.src = p.thumb || ""; $("#lbNote").hidden = false; $("#lbNote").textContent = "Convertendo foto HEIC…";
        displaySrc(p).then(u => {
          if ($("#lb").hidden || this.list[this.i] !== p) return;
          $("#lbNote").hidden = true;
          if (u) { this.url = u; img.src = u; }
          if (p.heicFail) this.meta(p);
        });
      } else { this.url = fullSrc(p); img.src = this.url || ""; }
    }
    this.meta(p);
  },
  meta(p) {
    $("#lbStamp").textContent = stamp(p.date);
    $("#lbPos").textContent = tx`${this.i + 1} de ${this.list.length}`;
    $("#lbTitle").textContent = cap(fLong.format(p.date));
    const e = p.exp || {}, l = loc(p);
    const expo = [e.t ? (e.t >= 1 ? e.t + "s" : "1/" + Math.round(1 / e.t) + "s") : null, e.f ? "f/" + String(e.f).replace(".", ",") : null, e.iso ? "ISO " + e.iso : null, e.fl ? Math.round(e.fl * 10) / 10 + " mm" : null].filter(Boolean).join(" · ");
    let locTxt = "sem GPS";
    if (l && !l.est) locTxt = esc(l.place.label);
    else if (l && l.est) { const s = state.byId.get(p.est.from); locTxt = `${esc(l.place.label)} <span class="tag">${T("estimado")}</span><br><span class="sub">${tx`pela foto das ${s ? fTime.format(s.date) : "?"}, ${Math.round(p.est.gap / 60000)} min de diferença`}</span>`; }
    const trip = state.trips.find(t => t.ids.has(p.id));
    const rows = [
      ["Hora", esc(fTime.format(p.date))],
      ["Data vinda de", p.edited ? `<span class="tag">ajustada por você</span><br><span class="sub">${tx`original: ${fFull.format(p.origDate)} (${esc(T(p.dateSource))})`}</span>` : esc(p.dateSource)],
      ["Local", locTxt + (l && !l.est && p.gpsSrc ? `<br><span class="sub">${tx`vindo do ${esc(p.gpsSrc)}`}</span>` : "")],
      l ? ["Coordenadas", `${l.lat.toFixed(5)}, ${l.lon.toFixed(5)}${p.alt ? " · " + Math.round(p.alt) + " m" : ""}`] : null,
      trip ? ["Viagem", `${esc(trip.name)} · ${esc(trip.when)}`] : null,
      p.video ? ["Vídeo", fmtDur(p.dur) || "duração desconhecida"] : null,
      p.live ? ["Live Photo", `${p.live.dur ? tx`foto com movimento de ${fmtDur(p.live.dur)}` : T("foto com movimento")}<br><code>${esc(p.live.path)}</code>`] : null,
      ["Câmera", esc([p.make, p.model].filter(Boolean).join(" ") || "—")], p.lens ? ["Lente", esc(p.lens)] : null, expo ? ["Exposição", esc(expo)] : null,
      ["Arquivo", `<code>${esc(p.path)}</code>`], ["Tamanho", (p.size ? fmtSize(p.size) : "") + (p.w ? ` · ${p.w}×${p.h}` : "")],
      this.pplRow(p),
      p.copies && p.copies.length ? [tx`Cópias (${p.copies.length})`, p.copies.map(c => `<code>${esc(c.path)}</code>`).join("")] : null,
      p.heicFail ? ["Aviso", "Não foi possível converter esta foto HEIC (verifique a internet na primeira vez); mostrando a miniatura."]
        : !p.video && !isHeic(p) && p.viewable === false ? ["Aviso", "Seu navegador não abre este formato (ex.: DNG ou TIFF); mostrando a miniatura embutida."] : null
    ].filter(Boolean);
    $("#lbMeta").innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("");
    $("#lbMap").hidden = !l;
    $("#lbSim").hidden = !Content.on || !csOk(p);
    this.mini(p, l);
    this.favBtn(p);
  },
  /* rostos encontrados na foto (Pessoas), com o nome de cada pessoa */
  pplRow(p) {
    if (!People.on || !p.faces || !p.faces.l.length) return null;
    const pk = adjKey(p);
    /* da esquerda para a direita, como na foto */
    return ["Pessoas", `<div class="lbppl">${p.faces.l.map((f, i) => [f, i]).sort((a, b) => a[0].x - b[0].x).map(([f, i]) => {
      const x = People.of.get(pk + "#" + i); if (!x) return "";
      const lb = x.name || T("pessoa sem nome");
      return `<div class="lbface" data-face="${i}"><span class="pface">${avatarHTML({ f })}</span>
        <span class="nm">${x.name ? `<button class="link" type="button" data-ppl-open="${esc(x.id)}" title="${esc(tx`Ver as fotos de ${lb}`)}">${esc(x.name)}</button>` : `<span class="muted">${T("Sem nome")}</span>`}</span>
        <span class="acts">${x.name ? "" : `<button class="btn mini ghost" type="button" data-lb-name="${esc(x.id)}">${ic("user-pen")}${T("Dar nome")}</button>`}${x.n > 1 ? `<button class="btn mini ghost icon" type="button" data-lb-not="${esc(x.id)}" title="${esc(tx`Não é ${lb}: tirar esta foto do grupo`)}" aria-label="${esc(tx`Não é ${lb}`)}">${ic("user-x")}</button>` : ""}</span></div>`;
    }).join("")}</div>`];
  },
  /* marca o rosto i na foto (quadro com o nome) */
  faceBox(i) {
    const box = $("#lbFaceBox"), p = this.list[this.i], f = p && p.faces && p.faces.l[i], img = $("#lbImg");
    if (!f || img.hidden || !img.naturalWidth) { box.hidden = true; return; }
    const r = img.getBoundingClientRect(), pr = $("#lb .pic").getBoundingClientRect(), x = People.of.get(adjKey(p) + "#" + i);
    box.style.left = (r.left - pr.left + f.x * r.width) + "px"; box.style.top = (r.top - pr.top + f.y * r.height) + "px";
    box.style.width = f.w * r.width + "px"; box.style.height = f.h * r.height + "px";
    box.innerHTML = `<b>${esc(x && x.name ? x.name : T("Sem nome"))}</b>`; box.hidden = false;
  },
  /* mini mapa no painel de informações (clique abre o mapa grande) */
  mini(p, l) {
    const el = $("#lbMini"); el.hidden = !l || typeof L === "undefined";
    if (el.hidden) return;
    if (!this.gm) {
      this.gm = new GeoMap(el, true); this.gm.setStyle();
      this.pin = L.marker([0, 0], { interactive: false, keyboard: false, icon: L.divIcon({ className: "", iconSize: [18, 18], html: '<i class="pv-cur still"></i>' }) }).addTo(this.gm.map);
    }
    requestAnimationFrame(() => {
      if (el.hidden || !this.gm) return;
      this.gm.map.invalidateSize();
      this.gm.photoCities = l.place.city ? [{ name: l.place.city, lat: l.place.clat, lon: l.place.clon }] : [];
      this.pin.setLatLng([l.lat, l.lon]); this.pin.getElement() && this.pin.getElement().classList.toggle("est", l.est);
      this.gm.map.setView([l.lat, l.lon], l.est ? 10 : 12, { animate: false }); this.gm.updLabels();
    });
    el.title = l.place.label + (l.est ? T(" (local estimado)") : "") + T(": toque para ver no mapa");
  },
  /* painel de informações recolhível (salvo em pv-painel) */
  panel(on = !this.panelOn()) {
    LS.set("pv-painel", on); this.panelSync();
    Zoom.reset(); if (on && this.gm) requestAnimationFrame(() => this.gm.map.invalidateSize());
  },
  panelOn() { return LS.get("pv-painel", true) !== false; },
  panelSync() {
    const on = this.panelOn(), b = $("#lbPanel");
    $("#lb").classList.toggle("nopanel", !on); b.setAttribute("aria-expanded", on);
    b.innerHTML = ic(on ? "panel-right-close" : "panel-right-open"); b.title = on ? "Esconder as informações (tecla I)" : "Mostrar as informações (tecla I)";
    b.setAttribute("aria-label", on ? "Esconder as informações" : "Mostrar as informações");
  },
  favBtn(p) { const on = Lib.isFav(p), b = $("#lbFav"); b.setAttribute("aria-pressed", on); b.innerHTML = ic("star") + (on ? "Favorita" : "Favoritar"); },
  toggleFav() { const p = this.list[this.i]; if (!p) return; const on = !Lib.isFav(p); Lib.setFav([p], on); toast(on ? "Foto marcada como favorita." : "Foto tirada dos favoritos."); },
  /* Live Photo: toca o vídeo curto no lugar da foto e volta para a foto no fim */
  async playLive() {
    const p = this.list[this.i]; if (!p || !p.live) return;
    const img = $("#lbImg"), vid = $("#lbVid");
    if (!vid.hidden) { this.endLive(); return; }
    const f = await getFile(p.live);
    if (!f || $("#lb").hidden || this.list[this.i] !== p) { if (!f) toast("O vídeo desta Live Photo não está disponível agora."); return; }
    if (this.vurl) URL.revokeObjectURL(this.vurl);
    this.vurl = URL.createObjectURL(f);
    vid.controls = false; vid.classList.add("live"); vid.poster = img.src || ""; vid.src = this.vurl;
    vid.onended = () => this.endLive();
    vid.onerror = () => { this.endLive(); toast("O navegador não conseguiu tocar o movimento desta Live Photo."); };
    img.hidden = true; vid.hidden = false; $("#lbLive").setAttribute("aria-pressed", "true");
    vid.play().catch(() => {});
  },
  endLive() {
    const vid = $("#lbVid"); vid.onended = vid.onerror = null; vid.pause(); vid.hidden = true; vid.classList.remove("live"); vid.controls = true;
    $("#lbImg").hidden = false; $("#lbLive").setAttribute("aria-pressed", "false");
  },
  step(d) { if (!this.list.length) return; this.i = (this.i + d + this.list.length) % this.list.length; this.show(); }
};

/* zoom do visualizador: roda do mouse, duplo clique, arrastar quando ampliada, pinça e deslizar no celular */
const Zoom = {
  s: 1, x: 0, y: 0, MAX: 8, pts: new Map(), g: null, moved: false,
  img() { return $("#lbImg"); },
  on() { return !$("#lb").hidden && !this.img().hidden; },
  apply(anim) {
    const i = this.img(); i.style.transition = anim ? "transform .2s ease" : "none";
    i.style.transform = this.s === 1 && !this.x && !this.y ? "" : `translate(${this.x}px,${this.y}px) scale(${this.s})`;
    $("#lb .pic").classList.toggle("zoomed", this.s > 1.01);
  },
  reset(anim) { this.s = 1; this.x = this.y = 0; this.g = null; this.pts.clear(); this.apply(anim); },
  /* mantém a foto dentro da tela quando ampliada */
  clamp() {
    const i = this.img(), pic = $("#lb .pic"), w = i.offsetWidth * this.s, h = i.offsetHeight * this.s;
    const mx = Math.max(0, (w - pic.clientWidth) / 2 + 24), my = Math.max(0, (h - pic.clientHeight) / 2 + 24);
    this.x = Math.max(-mx, Math.min(mx, this.x)); this.y = Math.max(-my, Math.min(my, this.y));
  },
  /* amplia para s mantendo o ponto (cx, cy) da tela no mesmo lugar */
  at(s, cx, cy, anim) {
    if (!this.on()) return;
    s = Math.max(1, Math.min(this.MAX, s));
    const r = this.img().getBoundingClientRect(), ox = r.left + r.width / 2, oy = r.top + r.height / 2;
    if (cx == null) { cx = ox; cy = oy; }
    const u = (cx - ox) / this.s, v = (cy - oy) / this.s;
    this.x += (cx - u * s) - ox; this.y += (cy - v * s) - oy; this.s = s;
    if (s === 1) this.x = this.y = 0; else this.clamp();
    this.apply(anim);
  },
  by(f) { this.at(this.s * f, null, null, true); },
  init() {
    const pic = $("#lb .pic");
    pic.addEventListener("wheel", e => { if (!this.on()) return; e.preventDefault(); this.at(this.s * Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0018)), e.clientX, e.clientY); }, { passive: false });
    pic.addEventListener("dblclick", e => { if (!this.on() || e.target.closest("button")) return; if (this.s > 1.01) this.reset(true); else this.at(2.5, e.clientX, e.clientY, true); });
    pic.addEventListener("pointerdown", e => {
      if (!this.on() || e.target.closest("button") || (e.pointerType === "mouse" && e.button !== 0)) return;
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.moved = false;
      const ps = [...this.pts.values()];
      if (ps.length === 2) this.g = { pinch: true, d: Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y), s: this.s };
      else if (ps.length === 1) this.g = { x: e.clientX, y: e.clientY, x0: this.x, y0: this.y, t: performance.now(), touch: e.pointerType !== "mouse" };
    });
    pic.addEventListener("pointermove", e => {
      if (!this.pts.has(e.pointerId) || !this.g) return;
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const g = this.g, ps = [...this.pts.values()];
      if (g.pinch && ps.length === 2) { if (!this.moved) { this.moved = true; for (const id of this.pts.keys()) try { pic.setPointerCapture(id); } catch (err) {} } this.at(g.s * Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) / g.d, (ps[0].x + ps[1].x) / 2, (ps[0].y + ps[1].y) / 2); return; }
      if (g.pinch) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      /* só segura o ponteiro quando começa a arrastar: um clique simples continua sendo um clique na foto */
      if (!this.moved && Math.abs(dx) + Math.abs(dy) > 6) { this.moved = true; try { pic.setPointerCapture(e.pointerId); } catch (err) {} }
      if (this.s > 1.01) { this.x = g.x0 + dx; this.y = g.y0 + dy; this.clamp(); this.apply(); }
      else if (g.touch) { this.x = dx * .6; this.y = Math.max(0, dy) * .5; this.apply(); }   /* a foto acompanha o dedo */
    });
    const up = e => {
      if (!this.pts.has(e.pointerId)) return;
      this.pts.delete(e.pointerId);
      const g = this.g; if (!g) return;
      if (g.pinch) { if (this.pts.size === 0) this.g = null; if (this.s < 1.05) this.reset(true); return; }
      this.g = null;
      if (this.s > 1.01) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y, fast = performance.now() - g.t < 600;
      if (g.touch && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.3 && fast) { this.reset(); LB.step(dx < 0 ? 1 : -1); return; }
      if (g.touch && dy > 110 && dy > Math.abs(dx) * 1.5 && fast) { this.reset(); LB.close(); return; }
      if (this.x || this.y) this.reset(true);
    };
    pic.addEventListener("pointerup", up); pic.addEventListener("pointercancel", up);
  }
};
