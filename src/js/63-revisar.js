/* PhotoView · Revisar: sequências de fotos quase iguais e fotos borradas ou escuras
   Tudo é calculado pelas miniaturas, no navegador. Nada é apagado: a aba só lista, deixa favoritar a melhor
   foto de cada sequência e baixar a lista numa planilha. */
const QUAL_V = 1;
if ("ResizeObserver" in window) new ResizeObserver(() => Review.balance()).observe(document.getElementById("rvBody"));
const RV = { SEQ_GAP: 30e3, SEQ_HAM: 18, BLUR: 8, DARK_P95: 70, DARK_MEAN: 40 };   /* limites calibrados nas fotos de exemplo e de teste */
const popc = n => { n -= (n >>> 1) & 0x55555555; n = (n & 0x33333333) + ((n >>> 2) & 0x33333333); return (((n + (n >>> 4)) & 0xF0F0F0F) * 0x1010101) >>> 24; };
const ham = (a, b) => popc(a.q.h1 ^ b.q.h1) + popc(a.q.h2 ^ b.q.h2);
const isScreenshot = p => /screenshot|screen shot|captura|print|whatsapp image/i.test(p.path || p.name || "") || p.type === "tela";
/* brilho médio, brilho alto (percentil 95), nitidez (variância do laplaciano) e assinatura visual (dHash de 64 bits) */
let qCv = null;
async function analyzeThumb(p) {
  const src = p.tb || await (await fetch(p.thumb)).blob();
  const bmp = await createImageBitmap(src);
  const k = 128 / Math.max(bmp.width, bmp.height), w = Math.max(9, Math.round(bmp.width * k)), h = Math.max(8, Math.round(bmp.height * k));
  if (!qCv) { qCv = document.createElement("canvas"); qCv.g = qCv.getContext("2d", { willReadFrequently: true }); }
  const cv = qCv, g = cv.g; cv.width = w; cv.height = h;
  g.imageSmoothingQuality = "high"; g.drawImage(bmp, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, Y = new Float32Array(w * h), hist = new Uint32Array(256);
  let sum = 0;
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { const y = .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; Y[j] = y; sum += y; hist[y | 0]++; }
  let acc = 0, p95 = 255; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= .95 * w * h) { p95 = v; break; } }
  let m = 0, m2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, l = Y[i - 1] + Y[i + 1] + Y[i - w] + Y[i + w] - 4 * Y[i]; m += l; m2 += l * l; n++; }
  const sharp = n ? m2 / n - (m / n) ** 2 : 0;
  cv.width = 9; cv.height = 8; g.drawImage(bmp, 0, 0, 9, 8); bmp.close && bmp.close();
  const s = g.getImageData(0, 0, 9, 8).data; let h1 = 0, h2 = 0;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const a = (y * 9 + x) * 4, b = a + 4, la = s[a] * .299 + s[a + 1] * .587 + s[a + 2] * .114, lb = s[b] * .299 + s[b + 1] * .587 + s[b + 2] * .114, bit = y * 8 + x;
    if (la > lb) { if (bit < 32) h1 |= 1 << bit; else h2 |= 1 << (bit - 32); }
  }
  return { v: QUAL_V, b: Math.round(sum / (w * h)), p95, s: Math.round(Math.sqrt(sharp) * 10) / 10, h1: h1 >>> 0, h2: h2 >>> 0 };
}
/* nota de qualidade (0 a 1) usada para sugerir a melhor foto: nítida e nem escura nem estourada */
const qScore = p => !p.q ? 0 : Math.min(1, p.q.s / 40) * (p.q.b < 40 ? .5 : p.q.b > 225 ? .7 : 1);
const Review = {
  busy: false, todo: 0, done: 0, gen: 0, res: null, more: {},
  need: () => state.V.filter(p => !p.video && !p.q && (p.thumb || p.file || p.fh || p.sample)),
  /* analisa as fotos mostradas (com os filtros) que ainda não têm nota; cria as miniaturas que faltam */
  async start() {
    if (this.busy) return;
    const list = this.need(); if (!list.length) { this.render(); return; }
    this.busy = true; const gen = ++this.gen; this.todo = list.length; this.done = 0; this.prog();
    let last = performance.now();
    const work = async () => {
      while (list.length && gen === this.gen) {
        const p = list.shift();
        try {
          if (!p.thumb && p.sample) { for (let i = 0; i < 50 && !p.thumb; i++) await new Promise(r => setTimeout(r, 100)); }
          if (!p.thumb) await loadThumb(p);
          if (p.thumb) { p.q = await analyzeThumb(p); Idx.put(p); }
        } catch (e) { console.warn("Revisar", p.name, e); }
        this.done++;
        if (performance.now() - last > 400) { last = performance.now(); this.prog(); }
      }
    };
    await Promise.all([work(), work(), work()]);
    if (gen !== this.gen) return;
    this.busy = false; this.prog(); this.render();
  },
  stop() { this.gen++; this.busy = false; },
  prog() {
    const el = $("#rvProg"); if (!el) return;
    el.hidden = !this.busy;
    $("#rvProgText").textContent = tx`Analisando ${fNum.format(this.done)} de ${fNum.format(this.todo)} fotos pelas miniaturas…`;
    $("#rvProgBar").style.width = (this.todo ? this.done / this.todo * 100 : 0) + "%";
  },
  compute() {
    const ps = state.V.filter(p => !p.video && p.q), seqs = []; let cur = null;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i], prev = ps[i - 1];
      if (prev && p.date - prev.date <= RV.SEQ_GAP && ham(p, prev) <= RV.SEQ_HAM) { if (!cur) { cur = [prev]; seqs.push(cur); } cur.push(p); }
      else cur = null;
    }
    for (const s of seqs) s.best = s.reduce((a, b) => qScore(b) > qScore(a) ? b : a);
    const photos = ps.filter(p => !isScreenshot(p));
    const dark = photos.filter(p => p.q.p95 < RV.DARK_P95 && p.q.b < RV.DARK_MEAN);
    const darkS = new Set(dark);
    const blur = photos.filter(p => p.q.s < RV.BLUR && !darkS.has(p));
    return this.res = { seqs, blur, dark, total: ps.length };
  },
  render() {
    if (state.view !== "revisar") return;
    const el = $("#rvBody");
    if (!state.V.length) { el.innerHTML = !state.photos.length ? emptyHTML("scan-search", "Nenhuma foto ainda", "Abra a pasta das suas fotos para encontrar sequências parecidas e fotos borradas ou escuras.", openDirBtn())
      : emptyHTML("search-x", "Nada com esses filtros", "Tente outra busca ou tire alguns filtros.", clearFiltersBtn()); return; }
    if (this.busy && !this.res) { el.innerHTML = ""; return; }
    const r = this.compute(), lim = k => this.more[k] ? Infinity : k === "seq" ? 30 : 60;
    const moreBtn = (k, n) => n > lim(k) ? `<button class="btn mini" type="button" data-rv-more="${k}">${tx`Mostrar todas (${fNum.format(n)})`}</button>` : "";
    const sum = `<div class="rvsum">
      <a class="rvk" href="#rv-seq"><b>${fNum.format(r.seqs.length)}</b><span>${T(r.seqs.length === 1 ? "sequência parecida" : "sequências parecidas")} · ${plural(d3.sum(r.seqs, s => s.length), "foto", "fotos")}</span></a>
      <a class="rvk" href="#rv-blur"><b>${fNum.format(r.blur.length)}</b><span>${r.blur.length === 1 ? "foto borrada" : "fotos borradas"}</span></a>
      <a class="rvk" href="#rv-dark"><b>${fNum.format(r.dark.length)}</b><span>${r.dark.length === 1 ? "foto escura" : "fotos escuras"}</span></a></div>`;
    const seqCard = (s, i) => {
      const pl = topPlaces(s, 1)[0], secs = Math.round((s[s.length - 1].date - s[0].date) / 1000), fav = Lib.isFav(s.best);
      return `<article class="rvseq"><div class="rvhd"><b>${tx`${plural(s.length, "foto", "fotos")} em ${secs < 1 ? T("menos de 1 s") : plural(secs, "segundo", "segundos")}`}</b><span>${esc(dShort(s[0].date))} · ${esc(fTime.format(s[0].date))}${pl ? " · " + esc(pl) : ""}</span>
        <button class="btn mini${fav ? "" : " primary"}" type="button" data-rv-fav="${i}"${fav ? ' aria-pressed="true"' : ""}>${ic("star")}${fav ? "Melhor já é favorita" : "Favoritar a melhor"}</button></div>
        <div class="grid rvgrid" data-list="${s.map(p => p.id).join(",")}">${s.map(p => tileHTML(p, true).replace('class="tile', `class="tile${p === s.best ? " best" : ""}`).replace("</button>", p === s.best ? '<span class="bestb">Melhor</span></button>' : "</button>")).join("")}</div></article>`;
    };
    const grid = (k, ps) => ps.length ? `<div class="grid" data-list="${ps.map(p => p.id).join(",")}">${ps.slice(0, lim(k)).map(p => tileHTML(p, true)).join("")}</div>${moreBtn(k, ps.length)}` : "";
    el.innerHTML = sum +
      `<section class="rvsec" id="rv-seq"><h3>Sequências parecidas</h3><p class="note">Fotos muito parecidas tiradas com poucos segundos de diferença. A sugerida como melhor é a mais nítida.</p>
        ${r.seqs.length ? r.seqs.slice(0, lim("seq")).map(seqCard).join("") + moreBtn("seq", r.seqs.length) : '<p class="muted">Nenhuma sequência de fotos parecidas.</p>'}</section>` +
      `<section class="rvsec" id="rv-blur"><h3>Fotos borradas</h3><p class="note">Pouco detalhe na miniatura: foto tremida ou fora de foco. Prints de tela ficam de fora.</p>${grid("blur", r.blur) || '<p class="muted">Nenhuma foto borrada.</p>'}</section>` +
      `<section class="rvsec" id="rv-dark"><h3>Fotos escuras</h3><p class="note">Quase toda a foto está escura (ex.: foto tirada no bolso ou sem luz).</p>${grid("dark", r.dark) || '<p class="muted">Nenhuma foto escura.</p>'}</section>`;
    observeThumbs(el);
    this.balance();
  },
  balance() { const s = $("#rvBody .rvsum"); if (s) balanceGrid(s, innerWidth < 600 ? 96 : 170); },
  show() { this.res = null; this.render(); this.start(); this.prog(); },
  favBest(i) {
    const s = this.res && this.res.seqs[i]; if (!s) return;
    const on = !Lib.isFav(s.best); Lib.setFav([s.best], on);
    toast(on ? "A melhor foto da sequência virou favorita. As outras continuam no lugar." : "Tirada dos favoritos.");
    this.render();
  },
  csv() {
    const r = this.res || this.compute();
    if (!r.seqs.length && !r.blur.length && !r.dark.length) { toast("Nada para revisar nas fotos mostradas."); return; }
    const txt = s => { s = String(s ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const p2 = n => String(n).padStart(2, "0"), when = d => `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
    const SEP = LANG === "en" ? "," : ";";
    const rows = [["Tipo", "Grupo", "Arquivo", "Data", "Caminho", "Nitidez", "Brilho", "Sugestão"].map(h => txt(T(h))).join(SEP)];
    const row = (tipo, grupo, p, sug) => rows.push([txt(T(tipo)), txt(grupo), txt(p.name), txt(when(p.date)), txt(p.path), txt(dec(p.q.s, 1)), String(p.q.b), txt(T(sug))].join(SEP));
    r.seqs.forEach((s, i) => s.forEach(p => row("Sequência parecida", i + 1, p, p === s.best ? "melhor da sequência" : "")));
    r.blur.forEach(p => row("Borrada", "", p, "")); r.dark.forEach(p => row("Escura", "", p, ""));
    const blob = new Blob(["﻿" + rows.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"), now = new Date();
    a.href = URL.createObjectURL(blob); a.download = `photoview-revisar-${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(tx`Planilha com ${plural(rows.length - 1, "foto", "fotos")} para revisar baixada. Nada foi apagado.`);
  }
};
