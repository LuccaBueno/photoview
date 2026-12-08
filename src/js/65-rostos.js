/* PhotoView · Rostos: encontra os rostos de cada foto, no navegador (biblioteca face-api, por CDN)
   A biblioteca e os modelos só são baixados quando Pessoas é ativada; o service worker guarda os modelos
   para funcionar sem internet. Cada foto é analisada numa versão reduzida (até 800 px), uma por vez e com
   pausas entre elas, para a página não travar. Rostos pequenos ou borrados são ignorados. A posição, a
   assinatura (128 números) e um recorte pequeno de cada rosto vão para p.faces e para o índice salvo. */
const FACE_LIB = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js";
const FACE_MODELS = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model/";
const FACE_V = 1;
/* SIDE: lado maior da foto analisada; MIN_PX: lado mínimo do rosto nessa foto; SCORE: confiança mínima;
   BLUR: nitidez mínima do rosto (desvio do laplaciano num recorte de 64 px), calibrada em fotos reais e de teste */
const FC = { SIDE: 800, MIN_PX: 36, SCORE: .5, BLUR: 4, CROP: 128 };
const Faces = {
  lib: null, ready: false, busy: false, gen: 0, err: null, last: 0, doing: new Set(),   /* doing: fotos sendo analisadas agora (de uma rodada pausada, inclusive) */
  load() {
    if (!this.lib) this.lib = (async () => {
      if (!window.faceapi) await new Promise((res, rej) => {
        const s = document.createElement("script"); s.src = FACE_LIB; s.async = true;
        s.onload = res; s.onerror = () => { s.remove(); rej(new Error("A biblioteca de rostos não carregou")); };
        document.head.appendChild(s);
      });
      const fa = window.faceapi; if (!fa) throw new Error("faceapi");
      if (fa.tf && fa.tf.ready) await fa.tf.ready();
      await Promise.all([fa.nets.ssdMobilenetv1.loadFromUri(FACE_MODELS), fa.nets.faceLandmark68Net.loadFromUri(FACE_MODELS), fa.nets.faceRecognitionNet.loadFromUri(FACE_MODELS)]);
      return fa;
    })();
    this.lib.catch(() => { this.lib = null; });
    return this.lib;
  },
  /* fotos que entram na análise: só fotos (sem vídeos, cópias e exemplos) que dá para ler */
  eligible: p => !p.video && !p.sample && !hiddenItem(p) && !!(p.file || p.fh || p.tb || p.thumb),
  count() { let n = 0, done = 0; for (const p of state.photos) if (this.eligible(p)) { n++; if (p.faces) done++; } return { n, done }; },
  /* a foto reduzida num canvas; sem decodificar o arquivo (HEIC, DNG), usa a miniatura */
  async image(p) {
    let bmp = null;
    if (!isHeic(p) && p.viewable !== false) { const f = await getFile(p); if (f) { try { bmp = await createImageBitmap(f, { imageOrientation: "from-image" }); } catch (e) {} } }
    if (!bmp) {
      if (!p.thumb) await loadThumb(p);
      const b = p.tb || (p.thumb ? await (await fetch(p.thumb)).blob() : null);
      if (b) bmp = await createImageBitmap(b);
    }
    if (!bmp) return null;
    const k = Math.min(1, FC.SIDE / Math.max(bmp.width, bmp.height)), cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(bmp.width * k)); cv.height = Math.max(1, Math.round(bmp.height * k));
    const g = cv.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(bmp, 0, 0, cv.width, cv.height);
    bmp.close && bmp.close();
    return cv;
  },
  /* nitidez do rosto: desvio padrão do laplaciano num recorte de 64×64 em tons de cinza */
  sharp(cv, b) {
    const S = 64, c = document.createElement("canvas"); c.width = c.height = S;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(cv, b.x, b.y, b.width, b.height, 0, 0, S, S);
    const d = g.getImageData(0, 0, S, S).data, Y = new Float32Array(S * S);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) Y[j] = .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2];
    let m = 0, m2 = 0, n = 0;
    for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) { const i = y * S + x, l = Y[i - 1] + Y[i + 1] + Y[i - S] + Y[i + S] - 4 * Y[i]; m += l; m2 += l * l; n++; }
    return Math.sqrt(Math.max(0, m2 / n - (m / n) ** 2));
  },
  /* recorte quadrado (com folga) para a foto redonda da pessoa */
  async crop(cv, b) {
    const side = Math.min(Math.max(b.width, b.height) * 1.6, cv.width, cv.height), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    const x = Math.max(0, Math.min(cv.width - side, cx - side / 2)), y = Math.max(0, Math.min(cv.height - side, cy - side / 2));
    const c = document.createElement("canvas"); c.width = c.height = FC.CROP;
    const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(cv, x, y, side, side, 0, 0, FC.CROP, FC.CROP);
    return new Promise(r => c.toBlob(r, "image/jpeg", .82));
  },
  async detect(p) {
    const fa = await this.load(), cv = await this.image(p);
    if (!cv) return { v: FACE_V, l: [] };
    const found = await fa.detectAllFaces(cv, new fa.SsdMobilenetv1Options({ minConfidence: FC.SCORE, maxResults: 30 })).withFaceLandmarks().withFaceDescriptors();
    const W = cv.width, H = cv.height, r4 = v => Math.round(v * 1e4) / 1e4, l = [];
    for (const f of found || []) {
      const det = f.detection || f, b = det.box, sc = det.score ?? det._score ?? 1;
      if (!b || sc < FC.SCORE || Math.min(b.width, b.height) < FC.MIN_PX || !f.descriptor) continue;
      const bx = { x: Math.max(0, b.x), y: Math.max(0, b.y) }; bx.width = Math.min(W - bx.x, b.width); bx.height = Math.min(H - bx.y, b.height);
      const sh = this.sharp(cv, bx); if (sh < FC.BLUR) continue;
      l.push({ x: r4(bx.x / W), y: r4(bx.y / H), w: r4(bx.width / W), h: r4(bx.height / H), s: Math.round(sc * 100) / 100, b: Math.round(sh * 10) / 10, d: Float32Array.from(f.descriptor), c: await this.crop(cv, bx) });
    }
    return { v: FACE_V, l };
  },
  /* analisa o que falta, uma foto por vez; continua de onde parou (as já analisadas têm p.faces) */
  async start() {
    if (this.busy || !People.on || People.P.paused) return;
    const list = state.photos.filter(p => this.eligible(p) && !p.faces && !this.doing.has(p));
    if (!list.length) { this.prog(); return; }
    this.busy = true; this.err = null; const gen = ++this.gen;
    this.prog();
    try { await this.load(); this.ready = true; }
    catch (e) {
      console.warn("Rostos", e); this.busy = false; this.err = e;
      if (gen === this.gen) { toast(T("Não foi possível baixar os modelos de reconhecimento. Verifique a internet e toque em Continuar.")); this.prog(); People.render(); }
      return;
    }
    let lastUpd = performance.now(), changed = 0;
    while (list.length && gen === this.gen && People.on) {
      const p = list.shift(); if (p.faces || this.doing.has(p) || !state.byId.has(p.id)) continue;
      this.doing.add(p);
      try { p.faces = await this.detect(p); }
      catch (e) { console.warn("Rostos", p.name, e); p.faces = { v: FACE_V, l: [], err: 1 }; }
      finally { this.doing.delete(p); }
      /* pausou no meio desta foto: o resultado vale e fica guardado; só some se os dados de rostos foram apagados */
      if (gen !== this.gen || !People.on) { if (People.on) Idx.put(p); else delete p.faces; break; }
      Idx.put(p); if (p.faces.l.length) changed++;
      if (performance.now() - lastUpd > 600) { lastUpd = performance.now(); this.prog(); }
      if (changed && performance.now() - this.last > 4000) { this.last = performance.now(); changed = 0; People.changed(); }
      await new Promise(r => setTimeout(r, 0));   /* deixa a página respirar entre uma foto e outra */
    }
    if (gen !== this.gen) return;
    this.busy = false; this.prog(); People.changed();
    /* fotos que chegaram durante a análise */
    if (People.on && state.photos.some(p => this.eligible(p) && !p.faces && !this.doing.has(p))) setTimeout(() => this.start(), 0);
  },
  stop() { this.gen++; this.busy = false; },
  pause() { People.P.paused = true; People.save(); this.stop(); this.prog(); },
  resume() { People.P.paused = false; People.save(); this.err = null; this.start(); this.prog(); },
  /* barra de progresso da aba Pessoas */
  prog() {
    const el = $("#pplProg"); if (!el) return;
    const { n, done } = this.count(), running = this.busy, paused = People.P.paused || !!this.err;
    el.hidden = !People.on || !n || (done >= n && !running);
    if (el.hidden) return;
    $("#pplProgText").textContent = paused ? tx`Análise pausada: ${fNum.format(done)} de ${fNum.format(n)} fotos` : this.ready && running ? tx`Analisando rostos: ${fNum.format(done)} de ${fNum.format(n)}` : T("Baixando os modelos de reconhecimento…");
    $("#pplProgBar").style.width = (n ? done / n * 100 : 0) + "%";
    const b = $("#pplPause"); b.innerHTML = paused ? ic("play") + T("Continuar") : ic("pause") + T("Pausar"); b.dataset.act = paused ? "resume" : "pause";
  }
};
/* endereço da foto redonda de um rosto (recorte guardado em f.c) */
const faceURLs = new WeakMap();
function faceURL(f) {
  if (!f || !f.c) return "";
  let u = faceURLs.get(f); if (!u) { u = URL.createObjectURL(f.c); faceURLs.set(f, u); }
  return u;
}
