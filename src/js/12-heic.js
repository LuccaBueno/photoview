/* PhotoView · HEIC/HEIF (fotos de iPhone) em tamanho real
   O Chrome e o Edge não abrem HEIC. A conversão para JPEG acontece no navegador, só quando a foto é
   exibida (visualizador, apresentação e viagem no tempo); a biblioteca só é baixada na primeira vez. */
const HEIC_LIB = "https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js";
const isHeic = p => !p.video && /\.(heic|heif)$/i.test(p.name || "");
const Heic = {
  lib: null, cache: new Map(), MAX: 6,
  load() {
    if (!this.lib) this.lib = new Promise((res, rej) => {
      if (window.heic2any) { res(window.heic2any); return; }
      const s = document.createElement("script"); s.src = HEIC_LIB; s.async = true;
      s.onload = () => window.heic2any ? res(window.heic2any) : rej(new Error("heic2any"));
      s.onerror = () => { this.lib = null; s.remove(); rej(new Error("A biblioteca de HEIC não carregou")); };
      document.head.appendChild(s);
    });
    return this.lib;
  },
  /* endereço (blob:) do JPEG convertido; guarda as últimas conversões para ir e voltar sem converter de novo */
  url(p) {
    const hit = this.cache.get(p.id);
    if (hit) { this.cache.delete(p.id); this.cache.set(p.id, hit); return hit.pr; }
    const e = { url: null };
    e.pr = (async () => {
      const f = await getFile(p); if (!f) throw new Error("arquivo indisponível");
      const conv = await this.load();
      let out = await conv({ blob: f, toType: "image/jpeg", quality: .9 });
      if (Array.isArray(out)) out = out[0];
      return e.url = URL.createObjectURL(out);
    })();
    e.pr.catch(() => this.cache.delete(p.id));
    this.cache.set(p.id, e);
    while (this.cache.size > this.MAX) { const [k, o] = this.cache.entries().next().value; this.cache.delete(k); if (o.url) URL.revokeObjectURL(o.url); }
    return e.pr;
  },
  kept(u) { for (const e of this.cache.values()) if (e.url === u) return true; return false; }
};
/* imagem em tamanho real para mostrar na tela: converte HEIC quando precisa; se não der, usa a miniatura */
async function displaySrc(p) {
  if (isHeic(p) && (p.file || p.fh)) {
    try { const u = await Heic.url(p); p.heicFail = false; return u; }
    catch (e) { console.warn("HEIC", e); p.heicFail = true; return p.thumb || null; }
  }
  return fullSrc(p);
}
async function heicThumb(file) {
  let out = await (await Heic.load())({ blob: file, toType: "image/jpeg", quality: .8 });
  if (Array.isArray(out)) out = out[0];
  const bmp = await createImageBitmap(out, { resizeWidth: 320, resizeQuality: "medium" });
  const cv = document.createElement("canvas"); cv.width = bmp.width; cv.height = bmp.height;
  cv.getContext("2d").drawImage(bmp, 0, 0); bmp.close && bmp.close();
  const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", .8));
  const full = await createImageBitmap(out); const w = full.width, h = full.height; full.close && full.close();
  return { thumb: URL.createObjectURL(blob), blob, viewable: false, w, h };
}
