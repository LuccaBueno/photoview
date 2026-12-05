/* PhotoView · Apresentação em tela cheia e planilha CSV */
/* ---------- apresentação em tela cheia, com música opcional do próprio computador ---------- */
const Show = {
  list: [], i: 0, timer: null, front: "shA", playing: false, urls: [], songs: [], si: 0, uiT: null, songUrl: null,
  delay() { return +$("#shSpeed").value; },
  start(list, startId) {
    list = list.filter(p => !p.video && (p.thumb || p.file || p.fh || p.full));
    if (!list.length) { toast("Não há fotos para a apresentação (os vídeos ficam de fora)."); return; }
    LB.close(); Trip.stop(); MapTime.stop();
    this.list = list; this.i = Math.max(0, list.findIndex(p => p.id === startId));
    const el = $("#show"); el.hidden = false; document.body.style.overflow = "hidden";
    try { const r = el.requestFullscreen && el.requestFullscreen({ navigationUI: "hide" }); if (r && r.catch) r.catch(() => {}); } catch (e) {}
    this.playing = true; this.ui(true); this.go(0);
    if (this.songs.length && $("#shAudio").paused) $("#shAudio").play().catch(() => {});
    $("#shPlay").innerHTML = ic("pause") + "Pausar";
    if (!this.songs.length) toast("Dica: toque em “Escolher música” para tocar uma música do seu computador.");
  },
  async go(d) {
    clearTimeout(this.timer);
    const n = this.list.length; this.i = (this.i + d + n) % n;
    const p = this.list[this.i], L0 = this.list;
    await getFile(p);
    if (L0 !== this.list || this.list[this.i] !== p || $("#show").hidden) return;
    const src = (await displaySrc(p)) || p.thumb, back = this.front === "shA" ? "shB" : "shA", bi = $("#" + back), fi = $("#" + this.front);
    bi.style.setProperty("--dur", (this.delay() + 1500) / 1000 + "s");
    if (src) { bi.src = src; try { await bi.decode(); } catch (e) {} }
    if (L0 !== this.list || this.list[this.i] !== p || $("#show").hidden) return;
    bi.classList.remove("on"); void bi.offsetWidth; bi.classList.add("on"); fi.classList.remove("on"); this.front = back;
    this.urls.push(src); while (this.urls.length > 3) { const u = this.urls.shift(); if (u && u.startsWith("blob:") && !isKept(u)) URL.revokeObjectURL(u); }
    const l = loc(p);
    $("#shStamp").textContent = stamp(p.date);
    $("#shCap").textContent = `${cap(fLong.format(p.date))}${l ? " · " + l.place.label : ""} · ${tx`${this.i + 1} de ${n}`}`;
    const nx = this.list[(this.i + 1) % n]; if (nx) getFile(nx).then(() => { if (isHeic(nx)) Heic.url(nx).catch(() => {}); });
    if (this.playing) this.timer = setTimeout(() => this.go(1), this.delay());
  },
  toggle() {
    this.playing = !this.playing; $("#shPlay").innerHTML = ic(this.playing ? "pause" : "play") + (this.playing ? "Pausar" : "Continuar");
    const a = $("#shAudio"); if (this.songs.length) { if (this.playing) a.play().catch(() => {}); else a.pause(); }
    if (this.playing) this.go(1); else clearTimeout(this.timer);
  },
  ui(show) {
    const el = $("#show"); el.classList.add("ui"); clearTimeout(this.uiT);
    if (!show) this.uiT = setTimeout(() => { if (!$("#shBar").matches(":hover")) el.classList.remove("ui"); }, 2800);
    else this.uiT = setTimeout(() => this.ui(false), 4000);
  },
  pickMusic() { $("#audioInput").click(); },
  setSongs(files) {
    files = files.filter(f => (f.type && f.type.startsWith("audio/")) || /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i.test(f.name));
    if (!files.length) { toast("Nenhum arquivo de música escolhido."); return; }
    this.songs = files; this.si = 0; this.playSong();
    $("#shMute").hidden = false;
  },
  playSong() {
    const a = $("#shAudio"), f = this.songs[this.si]; if (!f) return;
    if (this.songUrl) URL.revokeObjectURL(this.songUrl);
    this.songUrl = URL.createObjectURL(f); a.src = this.songUrl; a.volume = 1;
    $("#shSong").textContent = "♪ " + f.name.replace(/\.[^.]+$/, "");
    if (this.playing && !$("#show").hidden) a.play().catch(e => toast(e && e.name === "NotAllowedError" ? "O navegador pediu um toque antes de tocar música: toque em Pausar e depois em Continuar." : "O navegador não conseguiu tocar esse arquivo de música. Experimente um MP3."));
  },
  nextSong() { if (!this.songs.length) return; this.si = (this.si + 1) % this.songs.length; this.playSong(); },
  mute() { const a = $("#shAudio"); a.muted = !a.muted; this.muteBtn(); },
  muteBtn() { const m = $("#shAudio").muted; $("#shMute").innerHTML = ic(m ? "volume-x" : "volume-2") + (m ? "Ligar som" : "Sem som"); },
  exit() {
    if ($("#show").hidden) return;
    clearTimeout(this.timer); clearTimeout(this.uiT); this.playing = false;
    $("#show").hidden = true; document.body.style.overflow = "";
    $("#shAudio").pause();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    for (const id of ["shA", "shB"]) { $("#" + id).classList.remove("on"); $("#" + id).removeAttribute("src"); }
    for (const u of this.urls) if (u && u.startsWith("blob:") && !isKept(u)) URL.revokeObjectURL(u);
    this.urls = [];
  }
};

/* ---------- exportar lista em CSV (abre no Excel / Planilhas) ---------- */
function exportCSV() {
  const L0 = state.V;
  if (!L0.length) { toast("Nada para exportar com esses filtros."); return; }
  const txt = s => { s = String(s ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const p2 = n => String(n).padStart(2, "0");
  const SEP = LANG === "en" ? "," : ";";   /* o Excel em inglês separa por vírgula; em português, por ponto e vírgula */
  const rows = [["Arquivo", "Data", "Local", "Caminho", "Latitude", "Longitude", "Local estimado"].map(h => txt(T(h))).join(SEP)];
  for (const p of L0) {
    const d = p.date, l = loc(p);
    rows.push([txt(p.name), txt(`${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`), txt(l ? l.place.label : ""), txt(p.path),
      l ? txt(dec(l.lat, 6)) : "", l ? txt(dec(l.lon, 6)) : "", txt(l ? T(l.est ? "sim" : "não") : "")].join(SEP));
  }
  const blob = new Blob(["﻿" + rows.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"), now = new Date();
  a.href = URL.createObjectURL(blob); a.download = `photoview-lista-${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(tx`Planilha com ${plural(L0.length, "linha", "linhas")} baixada. Ela fica só no seu computador.`);
}
