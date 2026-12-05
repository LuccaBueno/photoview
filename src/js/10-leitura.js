/* PhotoView · Leitura de arquivos: EXIF, vídeos, miniaturas e importação */
/* ---------- leitura de arquivos ---------- */
const IMG_EXT = /\.(jpe?g|png|heic|heif|webp|tiff?|gif|avif|dng)$/i;
const VID_EXT = /\.(mp4|mov|m4v|3gp|webm|mkv|avi)$/i;
const isVideo = f => (f.type && f.type.startsWith("video/")) || VID_EXT.test(f.name);
const isMedia = f => (f.type && (f.type.startsWith("image/") || f.type.startsWith("video/"))) || IMG_EXT.test(f.name) || VID_EXT.test(f.name);
const pathOf = new WeakMap();
const fpath = f => pathOf.get(f) || f.webkitRelativePath || f.name;

function dateFromName(n) {
  const m = n.match(/(19\d{2}|20\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?:[-_ T]?([01]\d|2[0-3])[-_.:h]?([0-5]\d)[-_.:m]?([0-5]\d)?)?/);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 12), +(m[5] || 0), +(m[6] || 0));
  return isNaN(d) ? null : d;
}
/* ---------- Google Takeout: cada foto pode vir com um .json ao lado (photoTakenTime e geoData) ----------
   Nomes que o Takeout usa: IMG_1.jpg.json, IMG_1.jpg.supplemental-metadata.json (às vezes cortado,
   como .supplemental-met.json), IMG_1.json, IMG_1.jpg(1).json para IMG_1(1).jpg, e nomes longos cortados.
   A foto editada (IMG_1-editado.jpg) usa o .json da original. */
const JSON_EXT = /\.json$/i;
const Takeout = {
  byDir: new Map(),
  /* list: arquivos ou handles .json, com o caminho em pathOf (pasta lembrada) ou webkitRelativePath */
  add(list) {
    for (const f of list) {
      const path = fpath(f), i = path.lastIndexOf("/"), dir = path.slice(0, i + 1);
      let core = path.slice(i + 1).replace(JSON_EXT, ""), num = "";
      const m = core.match(/^(.*?)(\(\d+\))$/); if (m) { core = m[1]; num = m[2]; }
      core = core.replace(/\.supp?l?e?m?e?n?t?a?l?(-[a-z]*)?$/i, "").toLowerCase();
      if (!core || /^(metadados|metadata|print-subscriptions|shared_album_comments|user-generated-memory-titles)$/i.test(core)) continue;
      let a = this.byDir.get(dir); if (!a) this.byDir.set(dir, a = []);
      if (!a.some(x => x.f === f || (x.core === core && x.num === num))) a.push({ f, core, num });
    }
  },
  find(p) {
    const i = p.path.lastIndexOf("/"), a = this.byDir.get(p.path.slice(0, i + 1)); if (!a) return null;
    let name = p.path.slice(i + 1).toLowerCase(), num = "";
    const m = name.match(/^(.*?)(\(\d+\))(\.[^.]+)$/); if (m) { name = m[1] + m[3]; num = m[2]; }
    const names = [name, name.replace(/-(edited|editado|editada|bearbeitet|modifié)(\.[^.]+)$/, "$2")];
    let best = null, bs = 0;
    for (const e of a) {
      if (e.num !== num) continue;
      for (const n of names) {
        const s = e.core === n ? 3 : e.core === n.replace(/\.[^.]+$/, "") ? 2 : e.core.length >= 30 && n.startsWith(e.core) ? 1 : 0;
        if (s > bs) { bs = s; best = e; }
      }
    }
    return best;
  },
  async read(p) {
    const e = this.find(p); if (!e) return null;
    if (e.data === undefined) {
      try { const f = e.f.getFile ? await e.f.getFile() : e.f; e.data = JSON.parse(await f.text()); } catch (err) { e.data = null; }
    }
    return e.data;
  }
};
async function readMp4(file) {
  let off = 0, guard = 0;
  while (off + 8 <= file.size && guard++ < 64) {
    const h = new DataView(await file.slice(off, off + 16).arrayBuffer());
    let size = h.getUint32(0); const type = String.fromCharCode(h.getUint8(4), h.getUint8(5), h.getUint8(6), h.getUint8(7));
    if (size === 1) size = Number(h.getBigUint64(8)); else if (size === 0) size = file.size - off;
    if (size < 8) break;
    if (type === "moov") {
      const buf = new Uint8Array(await file.slice(off, off + Math.min(size, 32 * 1048576)).arrayBuffer());
      const dv = new DataView(buf.buffer), out = {};
      let mv = -1; for (let i = 0; i < buf.length - 4; i++) if (buf[i] === 0x6d && buf[i + 1] === 0x76 && buf[i + 2] === 0x68 && buf[i + 3] === 0x64) { mv = i; break; }
      if (mv > 0) {
        const v = buf[mv + 4]; let ct, ts, du;
        if (v === 1) { ct = Number(dv.getBigUint64(mv + 8)); ts = dv.getUint32(mv + 24); du = Number(dv.getBigUint64(mv + 28)); }
        else { ct = dv.getUint32(mv + 8); ts = dv.getUint32(mv + 16); du = dv.getUint32(mv + 20); }
        if (ct > 2082844800) { const d = new Date((ct - 2082844800) * 1000); if (d.getFullYear() > 1995 && d < new Date(Date.now() + 864e5)) out.date = d; }
        if (ts) out.dur = du / ts;
      }
      const text = new TextDecoder("latin1").decode(buf);
      const g = text.match(/([+-]\d{1,2}\.\d{3,})([+-]\d{1,3}\.\d{3,})/);
      if (g) { const la = parseFloat(g[1]), lo = parseFloat(g[2]); if (Math.abs(la) <= 90 && Math.abs(lo) <= 180 && !(la === 0 && lo === 0)) { out.lat = la; out.lon = lo; } }
      for (let i = 0; i < buf.length - 100; i++) {
        if (buf[i] !== 0x74 || buf[i + 1] !== 0x6b || buf[i + 2] !== 0x68 || buf[i + 3] !== 0x64) continue;
        const o = i + 4, mo = o + 4 + (buf[o] === 1 ? 32 : 20) + 16, wo = mo + 36;
        if (wo + 8 > buf.length) break;
        const w = dv.getUint32(wo) / 65536, h = dv.getUint32(wo + 4) / 65536;
        if (w > 0 && h > 0) { out.w = Math.round(w); out.h = Math.round(h); out.rot = dv.getInt32(mo) === 0 && dv.getInt32(mo + 4) !== 0 ? 6 : 1; break; }
      }
      const mk = text.match(/com\.apple\.quicktime\.model[\s\S]{0,400}?data[\s\S]{8}([ -~]{3,40})/);
      if (mk) out.model = mk[1].trim();
      return out;
    }
    off += size;
  }
  return {};
}
/* largura e altura de um JPEG sem EXIF, lidas do cabeçalho (SOF) */
async function jpegSize(file) {
  const b = new Uint8Array(await file.slice(0, 524288).arrayBuffer());
  if (b[0] !== 0xFF || b[1] !== 0xD8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xFF) { i++; continue; }
    const m = b[i + 1];
    if (m === 0xFF) { i++; continue; }
    if (m === 0x01 || (m >= 0xD0 && m <= 0xD8)) { i += 2; continue; }
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}
async function rotateBlob(blob, rot) {
  const bmp = await createImageBitmap(blob), sw = rot === 6 || rot === 8;
  const cv = document.createElement("canvas"); cv.width = sw ? bmp.height : bmp.width; cv.height = sw ? bmp.width : bmp.height;
  const g = cv.getContext("2d"); g.translate(cv.width / 2, cv.height / 2);
  g.rotate(rot === 3 ? Math.PI : rot === 6 ? Math.PI / 2 : -Math.PI / 2);
  g.drawImage(bmp, -bmp.width / 2, -bmp.height / 2); bmp.close && bmp.close();
  return new Promise(r => cv.toBlob(r, "image/jpeg", .82));
}
async function readMedia(file) {
  const p = { id: state.nextId++, name: file.name, path: fpath(file), size: file.size, mod: file.lastModified, file, exp: {} };
  let date = null, src = null;
  if (isVideo(file)) {
    p.video = true; p.viewable = true; p.needThumb = true;
    let mv = {}; try { mv = await readMp4(file); } catch (e) {}
    if (mv.date) { date = mv.date; src = "metadados do vídeo"; }
    if (mv.dur) p.dur = mv.dur;
    if (mv.model) p.model = mv.model;
    if (mv.w) { p.w = mv.w; p.h = mv.h; p.rot = mv.rot; }
    if (mv.lat != null) { p.lat = mv.lat; p.lon = mv.lon; }
  } else {
    let m = {};
    try { m = await exifr.parse(file, { tiff: true, exif: true, gps: true, xmp: false, iptc: false, icc: false, jfif: false, ihdr: true, interop: false, translateValues: false }) || {}; } catch (e) {}
    const ed = m.DateTimeOriginal || m.CreateDate || m.DateTimeDigitized;
    if (ed instanceof Date && !isNaN(ed) && ed.getFullYear() >= 1980) { date = ed; src = "EXIF da câmera"; }
    p.make = m.Make; p.model = m.Model; p.lens = m.LensModel;
    p.exp = { t: m.ExposureTime, f: m.FNumber, iso: m.ISO, fl: m.FocalLength };
    p.w = m.ExifImageWidth || m.ImageWidth; p.h = m.ExifImageHeight || m.ImageHeight; p.rot = +m.Orientation || 1;
    if (!p.w && /\.jpe?g$/i.test(file.name)) { try { const d = await jpegSize(file); if (d) { p.w = d.w; p.h = d.h; } } catch (e) {} }
    const lat = m.latitude, lon = m.longitude;
    if (Number.isFinite(lat) && Number.isFinite(lon) && !(lat === 0 && lon === 0) && Math.abs(lat) <= 90) { p.lat = lat; p.lon = lon; p.alt = m.GPSAltitude; }
    p.viewable = !/\.(heic|heif|dng|tiff?)$/i.test(file.name);
    const rot = [3, 6, 8].includes(+m.Orientation) ? +m.Orientation : 0;
    try {
      const tb = await exifr.thumbnail(file);
      if (tb && tb.byteLength > 1500) {
        let blob = new Blob([tb], { type: "image/jpeg" });
        if (rot) { try { blob = await rotateBlob(blob, rot) || blob; } catch (e) {} }
        p.thumb = URL.createObjectURL(blob); p.tb = blob;
      }
    } catch (e) {}
    if (!p.thumb) p.needThumb = true;
  }
  if (!date || p.lat == null) {
    const t = await Takeout.read(p);
    if (t) {
      const ts = +(t.photoTakenTime && t.photoTakenTime.timestamp);
      if (!date && ts > 0) { date = new Date(ts * 1000); src = "Google Takeout"; }
      const g = [t.geoData, t.geoDataExif].find(g => g && Number.isFinite(g.latitude) && Number.isFinite(g.longitude) && !(g.latitude === 0 && g.longitude === 0) && Math.abs(g.latitude) <= 90);
      if (p.lat == null && g) { p.lat = g.latitude; p.lon = g.longitude; if (g.altitude) p.alt = g.altitude; p.gpsSrc = "Google Takeout"; }
    }
  }
  if (!date) { date = dateFromName(file.name); if (date) src = "nome do arquivo"; }
  if (!date) { date = new Date(file.lastModified); src = "data de modificação do arquivo"; }
  p.date = date; p.origDate = date; p.dateSource = src; p.exifDate = src === "EXIF da câmera" || src === "metadados do vídeo";
  if (p.lat != null) p.place = placeOf(p.lat, p.lon);
  const a = adj[adjKey(p)]; if (a != null) { p.date = new Date(a); p.edited = true; }
  return p;
}
async function makeThumb(file) {
  if (isVideo(file)) return makeVideoThumb(file);
  try {
    const bmp = await createImageBitmap(file, { resizeWidth: 320, resizeQuality: "low", imageOrientation: "from-image" });
    const cv = document.createElement("canvas"); cv.width = bmp.width; cv.height = bmp.height;
    cv.getContext("2d").drawImage(bmp, 0, 0); bmp.close && bmp.close();
    const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", .78));
    return { thumb: URL.createObjectURL(blob), blob, viewable: true, w: cv.width, h: cv.height };
  } catch (e) {}
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const s = Math.min(1, 420 / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement("canvas"); cv.width = Math.round(img.naturalWidth * s); cv.height = Math.round(img.naturalHeight * s);
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", .8));
    return { thumb: URL.createObjectURL(blob), blob, viewable: true, w: img.naturalWidth, h: img.naturalHeight };
  } catch (e) {
    try { const t = await exifr.thumbnailUrl(file); if (t) return { thumb: t, viewable: false }; } catch (_) {}
    /* HEIC sem miniatura embutida: converte só quando a miniatura aparece na tela */
    if (/\.(heic|heif)$/i.test(file.name)) { try { return await heicThumb(file); } catch (_) {} }
    return { thumb: null, viewable: false };
  } finally { URL.revokeObjectURL(url); }
}
async function makeVideoThumb(file) {
  const url = URL.createObjectURL(file), v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
  try {
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; setTimeout(() => rej(new Error("tempo")), 10000); });
    await new Promise((res, rej) => { v.onseeked = res; v.onerror = rej; v.currentTime = Math.min(1, (v.duration || 2) / 3); setTimeout(res, 3000); });
    const s = Math.min(1, 320 / Math.max(v.videoWidth, v.videoHeight));
    const cv = document.createElement("canvas"); cv.width = Math.round(v.videoWidth * s); cv.height = Math.round(v.videoHeight * s);
    cv.getContext("2d").drawImage(v, 0, 0, cv.width, cv.height);
    const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", .78));
    return { thumb: blob ? URL.createObjectURL(blob) : null, blob, viewable: true, dur: v.duration, w: v.videoWidth, h: v.videoHeight };
  } catch (e) { return { thumb: null, viewable: false }; }
  finally { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); }
}
/* arquivo de uma foto: já aberto ou pedido à pasta lembrada só quando precisa */
async function getFile(p) {
  if (p.file) return p.file;
  if (!p.fh) return null;
  try { p.file = await p.fh.getFile(); return p.file; } catch (e) { return null; }
}
/* cria a miniatura de uma foto (lendo o arquivo) e guarda no índice; usada pela fila e pela aba Revisar */
async function loadThumb(p) {
  if (p.thumb || !(p.file || p.fh)) return p.thumb;
  if (p.loading) return p.loading;
  return p.loading = (async () => {
    const f = await getFile(p), t = f ? await makeThumb(f) : { thumb: null, viewable: p.viewable };
    p.loading = null; p.needThumb = false;
    if (t.dur && !p.dur) p.dur = t.dur;
    if (t.w && !p.w) { p.w = t.w; p.h = t.h; p.rot = 1; }
    if (t.thumb) { p.thumb = t.thumb; if (t.blob) p.tb = t.blob; if (t.viewable === false && !p.video) p.viewable = false; updateThumb(p); }
    else { if (!p.video && p.file) p.viewable = false; document.querySelectorAll(`[data-ph="${p.id}"]`).forEach(s => { s.classList.add("fail"); s.textContent = p.video ? T("vídeo") : T("sem prévia"); }); }
    Idx.put(p);
    return p.thumb;
  })().catch(() => { p.loading = null; return null; });
}
const ThumbQ = {
  stack: [], busy: 0,
  push(id) { this.stack.push(id); if (this.stack.length > 800) this.stack.splice(0, this.stack.length - 800); this.run(); },
  run() {
    while (this.busy < 3 && this.stack.length) {
      const p = state.byId.get(this.stack.pop());
      if (!p || p.thumb || p.loading || !(p.file || p.fh)) continue;
      this.busy++;
      loadThumb(p).finally(() => { this.busy--; this.run(); });
    }
  }
};
const thumbIO = "IntersectionObserver" in window ? new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) { thumbIO.unobserve(e.target); ThumbQ.push(+e.target.dataset.ph); }
}, { rootMargin: "800px 0px" }) : null;
function observeThumbs(root = document) {
  root.querySelectorAll("[data-ph]").forEach(el => {
    const p = state.byId.get(+el.dataset.ph); if (!p || !p.needThumb) return;
    if (thumbIO) thumbIO.observe(el); else ThumbQ.push(p.id);
  });
}
function clearAll() {
  ThumbQ.stack = []; FS.gen++;
  const seen = new Set();
  for (const p of state.photos) if (p.thumb && !seen.has(p.thumb)) { seen.add(p.thumb); URL.revokeObjectURL(p.thumb); }
  state.photos = []; state.byId.clear(); placeCache.clear(); state.sel.clear(); Takeout.byDir.clear();
}
function leaveSamples() {
  if (!state.sample) return;
  Trip.stop(); clearAll(); state.sample = false; Intro.render(); $("#btnClear").hidden = false;
}
/* estado inicial: cartão convidativo → faixa discreta → nada (salvo em pv-inicio) */
const Intro = {
  st() { const s = LS.get("pv-inicio", "cartao"); return ["cartao", "faixa", "oculto"].includes(s) ? s : "cartao"; },
  render() { const s = state.sample ? this.st() : ""; $("#welcome").hidden = s !== "cartao"; $("#notice").hidden = s !== "faixa"; },
  set(v) { LS.set("pv-inicio", v); this.render(); }
};
const openDir = () => FS.ok ? FS.pick() : $("#dirInput").click();
const fileKey = p => p.path + "|" + p.size + "|" + p.mod;
function addPhoto(p) { state.photos.push(p); state.byId.set(p.id, p); }
/* files: File[] ou handles de arquivo (pasta lembrada) com o caminho em pathOf e a pasta em dirOf */
async function importFiles(files, opts = {}) {
  const side = [...(opts.sidecars || []), ...files.filter(f => JSON_EXT.test(f.name || ""))];
  files = files.filter(isMedia);
  if (!files.length) { if (!opts.quiet) toast(T("Nenhuma foto ou vídeo encontrado nos arquivos escolhidos.")); return 0; }
  leaveSamples(); Takeout.add(side);
  /* só pula o que é exatamente o mesmo arquivo já lido (mesmo caminho, tamanho e data de modificação).
     Arquivos iguais vindos de outro lugar entram e viram cópias detectadas em derive() */
  const seen = new Set(state.photos.map(fileKey)), gen = FS.gen, added = [];
  let done = 0, skip = 0; const total = files.length, queue = files.slice();
  $("#progress").hidden = false;
  const upd = () => { $("#progressText").textContent = tx`${T(opts.what || "Lendo")} ${fNum.format(done + skip)} de ${fNum.format(total)} arquivos…`; $("#progressBar").style.width = ((done + skip) / total * 100) + "%"; };
  upd(); let lastRender = performance.now(), firstShown = !!opts.shown;
  async function worker() {
    while (queue.length && gen === FS.gen) {
      const f0 = queue.shift(); let f = f0;
      if (f0.kind === "file" && f0.getFile) { try { f = await f0.getFile(); pathOf.set(f, pathOf.get(f0)); } catch (e) { skip++; upd(); continue; } }
      const key = fpath(f) + "|" + f.size + "|" + f.lastModified;
      if (seen.has(key)) { skip++; upd(); continue; } seen.add(key);
      try {
        const p = await readMedia(f);
        if (gen !== FS.gen) break;
        if (f0 !== f) { p.fh = f0; p.dirKey = dirOf.get(f0); Idx.put(p); }
        addPhoto(p); added.push(p);
      } catch (e) { console.warn(e); }
      done++; upd();
      if ((!firstShown && done >= 40) || performance.now() - lastRender > 5000) { firstShown = true; lastRender = performance.now(); derive(); renderAll(); }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (gen !== FS.gen) return done;
  $("#progress").hidden = true; derive(); renderAll();
  const dups = added.filter(p => p.dupOf).length;
  toast(`${opts.prefix || ""}${plural(done, opts.prefix ? "arquivo novo lido" : "arquivo lido", opts.prefix ? "arquivos novos lidos" : "arquivos lidos")}${skip ? ", " + (skip === 1 ? T("1 já estava na lista") : tx`${skip} já estavam na lista`) : ""}${dups ? `, ${plural(dups, "cópia encontrada", "cópias encontradas")}` : ""}.`);
  return done;
}
async function walkEntry(entry, out) {
  if (entry.isFile) { await new Promise(r => entry.file(f => { pathOf.set(f, entry.fullPath.replace(/^\//, "")); out.push(f); r(); }, r)); }
  else if (entry.isDirectory) {
    const rd = entry.createReader();
    let batch; do { batch = await new Promise(r => rd.readEntries(r, () => r([]))); for (const e of batch) await walkEntry(e, out); } while (batch.length);
  }
}
