/* PhotoView · Gravar vídeo da viagem no tempo (WebM)
   Desenha a reprodução num canvas (foto, data, lugar, carimbo e um mapa com o caminho) e grava com o
   MediaRecorder do navegador. A gravação acontece em tempo real; nada é enviado. */
const TripVideo = {
  on: false, stopReq: false, W: 1280, H: 720,
  mime() { return ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)); },
  btn() {
    const b = $("#pRec"); if (!b) return;
    b.innerHTML = ic(this.on ? "square" : "video") + (this.on ? `Parar gravação${this.n ? ` (${this.k} de ${this.n})` : ""}` : "Gravar vídeo");
    b.classList.toggle("rec", this.on); b.setAttribute("aria-pressed", this.on);
  },
  async toggle() {
    if (this.on) { this.stopReq = true; return; }
    const L0 = Trip.L.slice();
    if (!L0.length) { toast("Nada para gravar neste período."); return; }
    const mime = this.mime();
    if (!mime || !HTMLCanvasElement.prototype.captureStream) { toast("Este navegador não grava vídeo. Use o Chrome ou o Edge."); return; }
    const per = Math.max(700, Trip.delay()), secs = Math.round(L0.length * per / 1000);
    if (secs > 300 && !await ask("Gravar um vídeo longo?", { text: `Com ${plural(L0.length, "foto", "fotos")} o vídeo terá cerca de ${fmtETA(secs * 1000)} e a gravação leva esse mesmo tempo. Para um vídeo mais curto, escolha "Resumo" ou a velocidade "Rápido".`, ok: "Gravar", input: false })) return;
    Trip.stop();
    this.run(L0, per, mime);
  },
  /* mapa de fundo (contornos dos países) e a projeção ajustada às fotos */
  mapLayer(L0, W, H) {
    const pts = L0.map(loc).filter(Boolean);
    if (!pts.length || !landFC) return null;
    const mp = { type: "MultiPoint", coordinates: pts.map(l => [l.lon, l.lat]) }, ext = d3.geoBounds(mp);
    const span = Math.max(ext[1][0] - ext[0][0], ext[1][1] - ext[0][1]), pad = Math.max(.6, span * .25);
    /* anel no sentido horário: no d3, o sentido anti-horário quer dizer "o mundo todo menos este retângulo" */
    const w = ext[0][0] - pad, s = Math.max(-80, ext[0][1] - pad), e = ext[1][0] + pad, n = Math.min(80, ext[1][1] + pad);
    const box = { type: "Polygon", coordinates: [[[w, s], [w, n], [e, n], [e, s], [w, s]]] };
    const proj = d3.geoMercator().fitExtent([[10, 10], [W - 10, H - 10]], box);
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), path = d3.geoPath(proj, g);
    g.fillStyle = "#1a2433"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#34425c"; g.strokeStyle = "rgba(255,255,255,.2)"; g.lineWidth = 1;
    for (const f of countries) { g.beginPath(); path(f); g.fill(); g.stroke(); }   /* um país por vez: juntos, alguns contornos invertem o preenchimento */
    return { c, proj };
  },
  async img(p) {
    try {
      if (!p.video && !p.file && p.fh) await getFile(p);
      const src = p.video ? p.thumb : (await displaySrc(p)) || p.thumb; if (!src) return null;
      const bmp = await createImageBitmap(await (await fetch(src)).blob());
      if (src.startsWith("blob:") && !isKept(src)) URL.revokeObjectURL(src);
      return bmp;
    } catch (e) { return null; }
  },
  async run(L0, per, mime) {
    const W = this.W, H = this.H, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d"), F = '"Hanken Grotesk",system-ui,sans-serif', M = '"IBM Plex Mono",ui-monospace,monospace';
    const MW = 300, MH = 200, map = this.mapLayer(L0, MW, MH), route = map ? L0.map(p => { const l = loc(p); return l ? map.proj([l.lon, l.lat]) : null; }) : [];
    const stream = cv.captureStream(30), rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6e6 }), parts = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
    const done = new Promise(r => rec.onstop = r);
    this.on = true; this.stopReq = false; this.n = L0.length; this.k = 0; this.btn();
    toast("Gravando o vídeo… Deixe esta aba aberta até terminar.");
    await document.fonts.ready;
    const fit = (im, a, zoom) => { if (!im) return; const k = Math.min(W / im.width, H / im.height) * zoom, w = im.width * k, h = im.height * k; g.globalAlpha = a; g.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); g.globalAlpha = 1; };
    const frame = (prev, cur, i, t) => {
      const fade = Math.min(1, t / 450), p = L0[i], l = loc(p);
      g.fillStyle = "#07080b"; g.fillRect(0, 0, W, H);
      if (prev && fade < 1) fit(prev, 1 - fade, 1.04);
      fit(cur, fade, 1 + .04 * Math.min(1, t / per));
      const sh = g.createLinearGradient(0, H - 200, 0, H); sh.addColorStop(0, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.75)"); g.fillStyle = sh; g.fillRect(0, H - 200, W, 200);
      g.fillStyle = "#fff"; g.font = `600 34px ${F}`; g.fillText(cap(fLong.format(p.date)), 40, H - 78);
      g.fillStyle = "#d6dbe4"; g.font = `500 24px ${F}`; g.fillText((l ? l.place.label + (l.est ? " (estimado)" : "") : "sem localização") + " · " + fTime.format(p.date), 40, H - 40);
      g.save(); g.font = `500 34px ${M}`; g.textAlign = "right"; g.fillStyle = "#ff9a5c"; g.shadowColor = "rgba(255,90,20,.85)"; g.shadowBlur = 12; g.fillText(stamp(p.date), W - 40, H - 40); g.restore();
      if (map) {
        const x = W - MW - 28, y = 28; g.save(); g.beginPath(); g.roundRect(x, y, MW, MH, 14); g.clip(); g.drawImage(map.c, x, y);
        const pass = route.slice(0, i + 1).filter(Boolean);
        g.strokeStyle = "#ff8a4c"; g.lineWidth = 3; g.setLineDash([6, 6]); g.beginPath(); pass.forEach(([px, py], k) => k ? g.lineTo(x + px, y + py) : g.moveTo(x + px, y + py)); g.stroke(); g.setLineDash([]);
        const c = route[i] || pass[pass.length - 1]; if (c) { g.fillStyle = "#ff8a4c"; g.strokeStyle = "#fff"; g.lineWidth = 3; g.beginPath(); g.arc(x + c[0], y + c[1], 8, 0, 7); g.fill(); g.stroke(); }
        g.restore(); g.strokeStyle = "rgba(255,255,255,.25)"; g.lineWidth = 1; g.beginPath(); g.roundRect(x, y, MW, MH, 14); g.stroke();
      }
      g.fillStyle = "rgba(255,255,255,.55)"; g.font = `500 16px ${F}`; g.fillText(`PhotoView · ${i + 1}/${L0.length}`, 40, 44);
    };
    rec.start(500);
    let prev = null, next = this.img(L0[0]);
    for (let i = 0; i < L0.length && !this.stopReq; i++) {
      const cur = await next; next = i + 1 < L0.length ? this.img(L0[i + 1]) : null;
      this.k = i + 1; this.btn();
      const t0 = performance.now();
      while (!this.stopReq) {
        const t = performance.now() - t0; frame(prev, cur, i, Math.min(t, per));
        if (t >= per) break;
        await new Promise(r => setTimeout(r, 33));
      }
      if (prev && prev.close) prev.close(); prev = cur;
    }
    if (prev && prev.close) prev.close();
    rec.stop(); await done; stream.getTracks().forEach(t => t.stop());
    const stopped = this.stopReq; this.on = false; this.n = 0; this.btn();
    if (!parts.length) { toast("A gravação não gerou vídeo."); return; }
    const blob = new Blob(parts, { type: "video/webm" }), a = document.createElement("a"), t = new Date(), p2 = n => String(n).padStart(2, "0");
    a.href = URL.createObjectURL(blob); a.download = `photoview-viagem-${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}.webm`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000);
    toast(`${stopped ? "Gravação parada. " : ""}Vídeo salvo na pasta de downloads (${fmtSize(blob.size)}). Ele abre no Chrome, no Edge ou no VLC.`);
  }
};
