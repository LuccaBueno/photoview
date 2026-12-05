/* PhotoView · Visualizador de fotos */
/* ---------- visualizador ---------- */
const LB = {
  list: [], i: 0, url: null, vurl: null,
  open(id, list) { this.list = list && list.length ? list : state.V; this.i = Math.max(0, this.list.findIndex(p => p.id === id)); $("#lb").hidden = false; document.body.style.overflow = "hidden"; this.show(); $("#lbClose").focus(); },
  close() { $("#lb").hidden = true; document.body.style.overflow = ""; this.rel(); },
  rel() {
    if (this.url && this.url.startsWith("blob:") && !isKept(this.url)) URL.revokeObjectURL(this.url); this.url = null;
    const v = $("#lbVid"); v.onended = v.onerror = null; v.controls = true; v.classList.remove("live"); v.pause(); v.removeAttribute("src"); v.load(); if (this.vurl) URL.revokeObjectURL(this.vurl); this.vurl = null;
    $("#lbLive").setAttribute("aria-pressed", "false");
  },
  show() {
    const p = this.list[this.i]; if (!p) return; this.rel(); $("#lbNote").hidden = true;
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
      ["Local", locTxt + (l && !l.est && p.gpsSrc ? `<br><span class="sub">vindo do ${esc(p.gpsSrc)}</span>` : "")],
      l ? ["Coordenadas", `${l.lat.toFixed(5)}, ${l.lon.toFixed(5)}${p.alt ? " · " + Math.round(p.alt) + " m" : ""}`] : null,
      trip ? ["Viagem", `${esc(trip.name)} · ${esc(trip.when)}`] : null,
      p.video ? ["Vídeo", fmtDur(p.dur) || "duração desconhecida"] : null,
      p.live ? ["Live Photo", `foto com movimento${p.live.dur ? " de " + fmtDur(p.live.dur) : ""}<br><code>${esc(p.live.path)}</code>`] : null,
      ["Câmera", esc([p.make, p.model].filter(Boolean).join(" ") || "—")], p.lens ? ["Lente", esc(p.lens)] : null, expo ? ["Exposição", esc(expo)] : null,
      ["Arquivo", `<code>${esc(p.path)}</code>`], ["Tamanho", (p.size ? fmtSize(p.size) : "") + (p.w ? ` · ${p.w}×${p.h}` : "")],
      p.copies && p.copies.length ? [`Cópias (${p.copies.length})`, p.copies.map(c => `<code>${esc(c.path)}</code>`).join("")] : null,
      p.heicFail ? ["Aviso", "Não foi possível converter esta foto HEIC (verifique a internet na primeira vez); mostrando a miniatura."]
        : !p.video && !isHeic(p) && p.viewable === false ? ["Aviso", "Seu navegador não abre este formato (ex.: DNG ou TIFF); mostrando a miniatura embutida."] : null
    ].filter(Boolean);
    $("#lbMeta").innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("");
    $("#lbMap").hidden = !l;
    this.favBtn(p);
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
