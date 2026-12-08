/* PhotoView · Índice salvo (IndexedDB) e pastas lembradas */
/* ---------- índice salvo no navegador (IndexedDB) ----------
   Para cada pasta lembrada guarda data, GPS, câmera e miniatura de cada arquivo.
   Na próxima vez a pasta abre na hora e só os arquivos novos ou alterados são lidos. */
const dirOf = new WeakMap();
let dbP = null;
function openDB() {
  if (!dbP) dbP = new Promise((res, rej) => {
    const r = indexedDB.open("photoview", 2);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains("dirs")) db.createObjectStore("dirs");
      if (!db.objectStoreNames.contains("idx")) db.createObjectStore("idx", { keyPath: ["dir", "path"] }).createIndex("dir", "dir");
    };
    r.onsuccess = () => res(r.result); r.onerror = () => { dbP = null; rej(r.error); };
    r.onblocked = () => toast(T("Feche outras abas do PhotoView para atualizar o índice salvo."));
  });
  return dbP;
}
const idbDone = t => new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
const Idx = {
  pending: new Map(), noThumbs: false, timer: null,
  rec(p) {
    return { dir: p.dirKey, path: p.path, name: p.name, size: p.size, mod: p.mod, date: +p.origDate, src: p.dateSource, exifDate: p.exifDate, make: p.make, model: p.model, lens: p.lens,
      exp: p.exp, w: p.w, h: p.h, rot: p.rot, lat: p.lat, lon: p.lon, alt: p.alt, gs: p.gpsSrc, video: !!p.video, dur: p.dur, viewable: p.viewable, q: p.q || null, fc: this.faces(p), cv: p.cv || null, noThumb: !p.thumb && !p.needThumb, tb: this.noThumbs ? null : (p.tb || null) };
  },
  fromRec(r) {
    const p = { id: state.nextId++, name: r.name, path: r.path, size: r.size, mod: r.mod, exp: r.exp || {}, make: r.make, model: r.model, lens: r.lens, w: r.w, h: r.h, rot: r.rot,
      alt: r.alt, dur: r.dur, viewable: r.viewable, dirKey: r.dir, cached: true };
    if (r.video) p.video = true;
    if (r.lat != null) { p.lat = r.lat; p.lon = r.lon; p.place = placeOf(p.lat, p.lon); }
    p.date = p.origDate = new Date(r.date); p.dateSource = r.src; p.exifDate = r.exifDate; if (r.gs) p.gpsSrc = r.gs; if (r.q && r.q.v === QUAL_V) p.q = r.q; if (r.fc && r.fc.v === FACE_V) p.faces = r.fc; if (r.cv && r.cv.v === CS_V && r.cv.m === CS_MODEL.id) p.cv = r.cv;
    if (r.tb) { p.tb = r.tb; p.thumb = URL.createObjectURL(r.tb); } else if (!r.noThumb) p.needThumb = true;
    const a = adj[adjKey(p)]; if (a != null) { p.date = new Date(a); p.edited = true; }
    return p;
  },
  /* rostos da foto (Pessoas); sem espaço, ficam sem os recortes */
  faces(p) { const f = p.faces; return !f ? null : this.noThumbs ? { ...f, l: f.l.map(({ c, ...x }) => x) } : f; },
  put(p) {
    if (!p.dirKey || p.sample) return;
    this.pending.set(p.dirKey + "\n" + p.path, p);
    clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), this.pending.size > 2000 ? 0 : 1500);
  },
  async flush() {
    if (!this.pending.size) return;
    const ps = [...this.pending.values()]; this.pending.clear();
    try {
      const db = await openDB(), t = db.transaction("idx", "readwrite"), st = t.objectStore("idx");
      for (const p of ps) st.put(this.rec(p));
      await idbDone(t);
      if (!this.asked && navigator.storage && navigator.storage.persist) { this.asked = true; navigator.storage.persist().catch(() => {}); }
    } catch (e) {
      if (e && e.name === "QuotaExceededError" && !this.noThumbs) {
        this.noThumbs = true; toast(T("Pouco espaço no navegador: o índice vai guardar só datas e locais, sem miniaturas."));
        ps.forEach(p => this.pending.set(p.dirKey + "\n" + p.path, p)); return this.flush();
      }
      console.warn("Índice não salvo", e);
    }
  },
  async load(dir) {
    try { const db = await openDB(); return await new Promise((res, rej) => { const r = db.transaction("idx").objectStore("idx").index("dir").getAll(dir); r.onsuccess = () => res(r.result || []); r.onerror = () => rej(r.error); }); }
    catch (e) { return []; }
  },
  async count(dir) {
    try { const db = await openDB(); return await new Promise(res => { const r = db.transaction("idx").objectStore("idx").index("dir").count(dir); r.onsuccess = () => res(r.result); r.onerror = () => res(0); }); }
    catch (e) { return 0; }
  },
  async remove(dir, paths) {
    try { const db = await openDB(), t = db.transaction("idx", "readwrite"), st = t.objectStore("idx"); for (const p of paths) st.delete([dir, p]); await idbDone(t); } catch (e) {}
  },
  /* apaga os rostos de todos os registros (Pessoas: "Apagar todos os dados de rostos") */
  async dropFaces() {
    for (const p of this.pending.values()) delete p.faces;
    try { const db = await openDB(), t = db.transaction("idx", "readwrite");
      t.objectStore("idx").openCursor().onsuccess = e => { const c = e.target.result; if (!c) return; if (c.value.fc) { const r = c.value; delete r.fc; c.update(r); } c.continue(); };
      await idbDone(t); } catch (e) { console.warn("Rostos não apagados do índice", e); }
  },
  /* apaga os vetores de conteúdo de todos os registros ("Apagar dados da busca por conteúdo") */
  async dropContent() {
    for (const p of this.pending.values()) delete p.cv;
    try { const db = await openDB(), t = db.transaction("idx", "readwrite");
      t.objectStore("idx").openCursor().onsuccess = e => { const c = e.target.result; if (!c) return; if (c.value.cv) { const r = c.value; delete r.cv; c.update(r); } c.continue(); };
      await idbDone(t); } catch (e) { console.warn("Conteúdo não apagado do índice", e); }
  },
  async clearDir(dir) {
    try { const db = await openDB(), t = db.transaction("idx", "readwrite"), st = t.objectStore("idx");
      st.index("dir").openKeyCursor(IDBKeyRange.only(dir)).onsuccess = e => { const c = e.target.result; if (c) { st.delete(c.primaryKey); c.continue(); } };
      await idbDone(t); } catch (e) {}
  }
};

/* ---------- pastas lembradas (Chrome, Edge, Opera) ---------- */
const FS = {
  ok: "showDirectoryPicker" in window && (() => { try { return window.self === window.top; } catch (e) { return false; } })(),
  gen: 0,
  async list() {
    try { const db = await openDB(); return await new Promise(res => { const out = [], c = db.transaction("dirs").objectStore("dirs").openCursor();
      c.onsuccess = () => { const cur = c.result; if (cur) { out.push({ key: cur.key, h: cur.value }); cur.continue(); } else res(out); }; c.onerror = () => res([]); }); }
    catch (e) { return []; }
  },
  async add(h) {
    for (const x of await this.list()) { try { if (await x.h.isSameEntry(h)) return x.key; } catch (e) {} }
    const key = h.name + "·" + Date.now();
    try { const db = await openDB(), t = db.transaction("dirs", "readwrite"); t.objectStore("dirs").put(h, key); await idbDone(t); } catch (e) { return null; }
    return key;
  },
  async remove(key) {
    try { const db = await openDB(), t = db.transaction("dirs", "readwrite"); t.objectStore("dirs").delete(key); await idbDone(t); } catch (e) {}
    await Idx.clearDir(key);
  },
  async walk(dir, prefix, out, key, side = []) {
    for await (const [name, e] of dir.entries()) {
      if (e.kind === "file") {
        if (JSON_EXT.test(name)) { pathOf.set(e, prefix + name); side.push(e); }
        else if (IMG_EXT.test(name) || VID_EXT.test(name)) { pathOf.set(e, prefix + name); dirOf.set(e, key); out.push(e);
          if (out.length % 500 === 0) $("#progressText").textContent = tx`Procurando arquivos em ${dir.name}… ${fNum.format(out.length)} encontrados`; }
      } else if (!name.startsWith(".")) await this.walk(e, prefix + name + "/", out, key, side);
    }
  },
  /* list: [{key, h}] — abre do índice salvo, lê só o que é novo e confere o resto em segundo plano */
  async openHandles(list, auto) {
    const cached = [], fresh = [], names = [], sides = [];
    for (const { key, h } of list) {
      try {
        let perm = await h.queryPermission({ mode: "read" });
        if (perm !== "granted" && !auto) perm = await h.requestPermission({ mode: "read" });
        if (perm !== "granted") { if (!auto) toast(tx`Sem permissão para ler “${h.name}”.`); continue; }
        $("#progress").hidden = false; $("#progressText").textContent = tx`Procurando arquivos em ${h.name}…`;
        const found = [], side = [], recs = await Idx.load(key);
        await this.walk(h, h.name + "/", found, key, side);
        sides.push(...side);
        const byPath = new Map(recs.map(r => [r.path, r])), here = new Set();
        for (const fh of found) { const path = pathOf.get(fh), r = byPath.get(path); here.add(path); if (r) cached.push([r, fh]); else fresh.push(fh); }
        const gone = recs.filter(r => !here.has(r.path)).map(r => r.path);
        if (gone.length) Idx.remove(key, gone);
        names.push(h.name);
      } catch (e) { console.warn(e); if (!auto) toast(tx`Não foi possível abrir “${h.name}”. Ela pode ter sido movida ou o disco está desconectado.`); }
    }
    $("#progress").hidden = true;
    if (!cached.length && !fresh.length) { if (names.length) toast(T("Nenhuma foto ou vídeo encontrado nessa pasta.")); return; }
    leaveSamples();
    const have = new Set(state.photos.map(p => p.path + "|" + p.size)), mine = [];
    for (const [r, fh] of cached) { if (have.has(r.path + "|" + r.size)) continue; const p = Idx.fromRec(r); p.fh = fh; addPhoto(p); mine.push(p); }
    const where = names.length === 1 ? `“${names[0]}”` : plural(names.length, "pasta", "pastas");
    if (mine.length) { derive(); renderAll(); }
    if (fresh.length) await importFiles(fresh, { sidecars: sides, prefix: mine.length ? tx`${where}: ${plural(mine.length, "item aberto", "itens abertos")} do índice salvo e ` : "", shown: mine.length > 0, what: mine.length ? "Lendo arquivos novos:" : "Lendo" });
    else if (mine.length) toast(names.length > 1 ? tx`${cap(where)} abertas: ${plural(mine.length, "item", "itens")} do índice salvo. Nenhum arquivo novo.` : tx`${cap(where)} aberta: ${plural(mine.length, "item", "itens")} do índice salvo. Nenhum arquivo novo.`);
    if (mine.length) this.verify(mine);
  },
  /* confere em segundo plano se algum arquivo do índice mudou (tamanho ou data de modificação) */
  async verify(ps) {
    const q = ps.slice(), gen = this.gen; let changed = 0;
    const w = async () => {
      while (q.length && gen === this.gen) {
        const p = q.pop(); if (!state.byId.has(p.id)) continue;
        try {
          const f = await p.fh.getFile(); pathOf.set(f, p.path);
          if (f.size !== p.size || f.lastModified !== p.mod) {
            const np = await readMedia(f); if (gen !== this.gen) return;
            np.fh = p.fh; np.dirKey = p.dirKey;
            const i = state.photos.indexOf(p); if (i < 0) continue;
            state.photos[i] = np; state.byId.delete(p.id); state.byId.set(np.id, np); Idx.put(np); changed++;
          } else if (!p.file) p.file = f;
        } catch (e) {}
      }
    };
    await Promise.all([w(), w(), w(), w(), w(), w()]);
    if (changed && gen === this.gen) { derive(); renderAll(); toast(tx`${plural(changed, "arquivo tinha mudado e foi lido", "arquivos tinham mudado e foram lidos")} de novo.`); }
  },
  async pick() {
    let h;
    try { h = await window.showDirectoryPicker({ mode: "read", id: "photoview" }); }
    catch (e) { if (e.name !== "AbortError") { this.ok = false; $("#dirInput").click(); } return; }
    const key = await this.add(h); renderRemember();
    await this.openHandles([{ key, h }]);
    renderRemember();
  },
  /* ao abrir a página: se o navegador já deu permissão permanente, abre as pastas sozinho */
  async autoOpen() {
    if (!this.ok) return;
    const list = await this.list(), ok = [];
    for (const x of list) { try { if (await x.h.queryPermission({ mode: "read" }) === "granted") ok.push(x); } catch (e) {} }
    if (ok.length) await this.openHandles(ok, true);
  }
};
async function renderRemember() {
  const el = $("#remember");
  if (!FS.ok) { el.hidden = true; return; }
  const list = await FS.list();
  if (!list.length) { el.hidden = true; return; }
  const counts = await Promise.all(list.map(x => Idx.count(x.key)));
  el.hidden = false;
  el.innerHTML = `${ic("history")}<b>${T("Pastas lembradas")}</b>` + list.map((x, i) => `<span class="fchip" title="${counts[i] ? tx`Índice salvo com ${fNum.format(counts[i])} itens` : T("Ainda sem índice salvo")}">${esc(x.h.name)}${counts[i] ? ` <small>${fmtK(counts[i])}</small>` : ""}<button type="button" class="open" data-dir="${esc(x.key)}">${T("Abrir")}</button><button type="button" data-forget="${esc(x.key)}" aria-label="${esc(tx`Esquecer ${x.h.name}`)}" title="${T("Esquecer esta pasta e apagar o índice salvo (as fotos não são apagadas)")}">${ic("x")}</button></span>`).join("") +
    (list.length > 1 ? `<button class="btn mini primary" type="button" id="openAll">${T("Abrir todas")}</button>` : "") +
    `<span class="note" style="flex-basis:100%">${T("Só leitura. O índice (datas, locais e miniaturas) fica guardado só neste navegador: da próxima vez a pasta abre em segundos e só os arquivos novos são lidos.")}</span>`;
  el.querySelectorAll("[data-dir]").forEach(b => b.onclick = () => { const x = list.find(y => y.key === b.dataset.dir); x && FS.openHandles([x]).then(renderRemember); });
  el.querySelectorAll("[data-forget]").forEach(b => b.onclick = async () => { await FS.remove(b.dataset.forget); renderRemember(); });
  const all = $("#openAll"); if (all) all.onclick = () => FS.openHandles(list).then(renderRemember);
}
