/* PhotoView · Busca por conteúdo: encontra fotos pelo que aparece nelas (praia, cachorro, pôr do sol…)
   Vem desligada. Ao ativar, o navegador baixa uma vez um modelo de IA (MobileCLIP-S0, do Hugging Face) e a
   biblioteca Transformers.js; tudo fica no cache "photoview-conteudo" e funciona sem internet depois.
   Cada miniatura vira um vetor de 512 números num Web Worker (WebGPU quando há, senão WASM). O vetor vai
   comprimido (1 byte por número) para p.cv e para o índice salvo. A busca transforma o texto (traduzido
   para inglês pelo dicionário de 68-conteudo-dic.js) num vetor do mesmo tipo e compara. Nada é enviado. */
const CS_KEY = "pv-conteudo";
const CS_LIB = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";
/* modelo com versão fixa (commit do Hugging Face); visão em fp32 (a versão reduzida da visão erra muito), texto em 8 bits */
const CS_MODEL = { id: "Xenova/mobileclip_s0", rev: "757d59c9c6870a76a4b0306f05f5061bca15c39f", text: "q8", vision: "fp32" };
const CS_MB = 113;   /* download total (modelo de imagem e de texto, biblioteca e ONNX Runtime), medido no teste do modelo real */
const CS_CACHE = "photoview-conteudo";
const CS_V = 1;
/* limites de relevância (semelhança entre texto e foto, de 0 a 1), calibrados com fotos reais (CLAUDE.md):
   MIN: nota mínima; GAP: no máximo isto abaixo da melhor foto; SIM: semelhança mínima entre duas fotos */
const CS_THR = { MIN: .18, GAP: .08, SIM: .55 };
/* o texto vai para o modelo dentro desta frase (melhora um pouco os resultados) */
const CS_TPL = "a photo of ";

/* código do Web Worker (vira um arquivo à parte na hora de criar o worker) */
function csWorker() {
  let T = null, M = {}, dev = "wasm", cfg = null, cache = null;
  const norm = d => { let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; s = Math.sqrt(s) || 1; const o = new Float32Array(d.length); for (let i = 0; i < d.length; i++) o[i] = d[i] / s; return o; };
  const mb = {};   /* bytes baixados por arquivo, para a barra de progresso */
  const prog = x => { if (x && x.status === "progress" && x.total) { mb[x.file] = [x.loaded, x.total]; let a = 0, b = 0; for (const k in mb) { a += mb[k][0]; b += mb[k][1]; } postMessage({ t: "dl", a, b }); } };
  async function part(name) {
    if (M[name]) return M[name];
    return M[name] = (async () => {
      const id = cfg.model.id, base = { revision: cfg.model.rev, progress_callback: prog };
      const mk = async d => name === "text"
        ? { tok: await T.AutoTokenizer.from_pretrained(id, base), m: await T.CLIPTextModelWithProjection.from_pretrained(id, { ...base, dtype: cfg.model.text, device: d }) }
        : { proc: await T.AutoProcessor.from_pretrained(id, base), m: await T.CLIPVisionModelWithProjection.from_pretrained(id, { ...base, dtype: cfg.model.vision, device: d }) };
      let r;
      try { r = await mk(dev); }
      catch (e) { if (dev === "wasm") throw e; dev = "wasm"; postMessage({ t: "dev", dev }); r = await mk("wasm"); }   /* WebGPU falhou: usa WASM */
      /* Transformers.js 4.3.2 confere tokenizer_config.json na revisão "main" (ignora a versão fixa) antes de carregar o
         tokenizador; sem esse endereço no cache, a busca não funcionaria sem internet. Copia o arquivo da versão fixa. */
      if (name === "text" && cache) try {
        const hf = `https://huggingface.co/${id}/resolve/`, main = hf + "main/tokenizer_config.json";
        if (!await cache.match(main)) { const c = await cache.match(hf + cfg.model.rev + "/tokenizer_config.json"); if (c) await cache.put(main, c); }
      } catch (e) {}
      return r;
    })().catch(e => { M[name] = null; throw e; });
  }
  async function init(c) {
    /* a biblioteca vem do cache (blob); no arquivo baixado (file://) o Chrome não aceita, e ela vem do CDN */
    cfg = c; try { T = await import(c.lib); } catch (e) { T = await import(c.cdn); }
    const env = T.env; env.allowLocalModels = false;
    try { if (self.caches) { env.useBrowserCache = false; env.useCustomCache = true; env.customCache = cache = await caches.open(c.cache); } } catch (e) {}
    try { if (self.navigator && navigator.gpu && await navigator.gpu.requestAdapter()) dev = "webgpu"; } catch (e) {}
    return { dev };
  }
  async function img(bmp) {
    const P = await part("vision"), cv = new OffscreenCanvas(bmp.width, bmp.height), g = cv.getContext("2d");
    g.drawImage(bmp, 0, 0); bmp.close && bmp.close();
    const d = g.getImageData(0, 0, cv.width, cv.height), im = new T.RawImage(d.data, cv.width, cv.height, 4);
    const o = await P.m(await P.proc(im)); return norm(o.image_embeds.data);
  }
  async function txt(s) {
    const P = await part("text"), o = await P.m(P.tok([s], { padding: "max_length", truncation: true }));
    return norm(o.text_embeds.data);
  }
  self.onmessage = async e => {
    const m = e.data;
    try {
      if (m.t === "init") postMessage({ id: m.id, ok: await init(m) });
      else if (m.t === "warm") { await part(m.part); postMessage({ id: m.id, ok: { dev } }); }
      else { const v = m.t === "img" ? await img(m.bmp) : await txt(m.text); postMessage({ id: m.id, ok: v, dev }, [v.buffer]); }
    } catch (err) { postMessage({ id: m.id, err: String(err && err.message || err) }); }
  };
}

/* vetor comprimido: 1 byte por número; s faz o vetor voltar a ter tamanho 1 */
function csPack(f) {
  let mx = 0; for (const x of f) mx = Math.max(mx, Math.abs(x));
  const k = mx ? 127 / mx : 0, d = new Int8Array(f.length); let n = 0;
  for (let i = 0; i < f.length; i++) { d[i] = Math.round(f[i] * k); n += d[i] * d[i]; }
  return { v: CS_V, m: CS_MODEL.id, s: n ? 1 / Math.sqrt(n) : 0, d };
}
const csOk = p => !!(p.cv && p.cv.d && p.cv.d.length);
/* semelhança (cosseno) entre um vetor de texto (Float32Array) e uma foto */
function csDot(f, cv) { const d = cv.d; let s = 0; for (let i = 0; i < d.length; i++) s += f[i] * d[i]; return s * cv.s; }
/* semelhança entre duas fotos */
function csDot2(a, b) { const x = a.d, y = b.d; let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * y[i]; return s * a.s * b.s; }

const Content = {
  P: null, w: null, wp: null, seq: 0, wait: new Map(), dev: "", dl: null,
  busy: false, gen: 0, err: null, doing: new Set(), stats: { img: 0, txt: 0 },
  q: new Map(),   /* texto da busca (em inglês) → vetor; null enquanto calcula */
  load() { const v = LS.get(CS_KEY, null) || {}; this.P = { on: v.on === true, paused: v.paused === true }; },
  save() { LS.set(CS_KEY, this.P); },
  get on() { return this.P.on; },
  hasData() { return this.P.on || state.photos.some(p => p.cv); },
  enable() {
    this.P.on = true; this.P.paused = false; this.save();
    this.panel(); this.start();
    toast(T("Busca por conteúdo ativada. A análise roda só neste computador."));
  },
  async wipe() {
    if (!await ask("Apagar dados da busca por conteúdo?", { text: "Apaga o modelo de IA baixado, o cache e o índice de conteúdo guardados neste navegador, e desliga a busca por conteúdo. Suas fotos não são tocadas.", ok: "Apagar tudo", input: false })) return;
    this.stop(); this.kill(); localStorage.removeItem(CS_KEY); this.load();
    for (const p of state.photos) delete p.cv;
    this.q.clear(); state.filter.sim = null;
    await Idx.dropContent();
    try { if (window.caches) await caches.delete(CS_CACHE); } catch (e) {}
    renderAll(); this.panel(); this.prog();
    toast(T("Dados da busca por conteúdo apagados. Suas fotos continuam no lugar."));
  },
  /* ---------- Web Worker ---------- */
  /* a biblioteca vem do cache "photoview-conteudo" (ou da internet, na primeira vez) e entra no worker como blob */
  async libURL() {
    let c = null; try { if (window.caches) c = await caches.open(CS_CACHE); } catch (e) {}
    let r = c && await c.match(CS_LIB);
    if (!r) { r = await fetch(CS_LIB, { mode: "cors", credentials: "omit" }); if (!r.ok) throw new Error("biblioteca " + r.status); if (c) await c.put(CS_LIB, r.clone()); }
    return URL.createObjectURL(new Blob([await r.blob()], { type: "text/javascript" }));
  },
  worker() {
    if (!this.wp) this.wp = (async () => {
      const lib = await this.libURL(), src = URL.createObjectURL(new Blob([`(${csWorker})();`], { type: "text/javascript" }));
      const w = this.w = new Worker(src, { name: "photoview-conteudo" });
      w.onmessage = e => {
        const m = e.data;
        if (m.t === "dl") { this.dl = { a: m.a, b: m.b }; this.prog(); return; }
        if (m.t === "dev") { this.dev = m.dev; return; }
        if (m.dev) this.dev = m.dev;
        const p = this.wait.get(m.id); if (!p) return; this.wait.delete(m.id);
        m.err ? p.rej(new Error(m.err)) : p.res(m.ok);
      };
      w.onerror = e => { e.preventDefault && e.preventDefault(); for (const p of this.wait.values()) p.rej(new Error(e.message || "worker")); this.wait.clear(); };
      const r = await this.call({ t: "init", lib, cdn: CS_LIB, model: CS_MODEL, cache: CS_CACHE });
      this.dev = r.dev; return w;
    })().catch(e => { this.kill(); throw e; });
    return this.wp;
  },
  call(m, tr = []) { const id = ++this.seq; return new Promise((res, rej) => { this.wait.set(id, { res, rej }); this.w.postMessage({ ...m, id }, tr); }); },
  async ask(m, tr) { await this.worker(); return this.call(m, tr); },
  kill() { if (this.w) this.w.terminate(); this.w = null; this.wp = null; for (const p of this.wait.values()) p.rej(new Error("parado")); this.wait.clear(); this.dl = null; },
  /* ---------- análise ---------- */
  /* entram fotos e vídeos com miniatura (sem cópias e sem os exemplos) */
  eligible: p => !p.sample && !hiddenItem(p) && !!(p.tb || p.thumb || p.file || p.fh),
  count() { let n = 0, done = 0; for (const p of state.photos) if (this.eligible(p)) { n++; if (p.cv) done++; } return { n, done }; },
  /* a miniatura (até 320 px) como imagem; o modelo reduz para 256 px */
  async image(p) {
    if (!p.thumb && !p.tb) await loadThumb(p);
    const b = p.tb || (p.thumb ? await (await fetch(p.thumb)).blob() : null);
    return b ? createImageBitmap(b) : null;
  },
  after() {
    if (!this.P.on || this.P.paused) return;
    clearTimeout(this.at); this.at = setTimeout(() => this.start(), 500);
  },
  async start() {
    if (this.busy || !this.P.on || this.P.paused) return;
    const list = state.photos.filter(p => this.eligible(p) && !p.cv && !this.doing.has(p));
    if (!list.length) { this.prog(); return; }
    this.busy = true; this.err = null; const gen = ++this.gen;
    this.prog();
    try { await this.ask({ t: "warm", part: "vision" }); }
    catch (e) {
      console.warn("Conteúdo", e); this.busy = false; this.err = e;
      if (gen === this.gen) { toast(T("Não foi possível baixar o modelo de busca por conteúdo. Verifique a internet e toque em Continuar.")); this.prog(); this.panel(); }
      return;
    }
    this.dl = null;
    let lastUpd = performance.now(), lastRender = performance.now();
    while (list.length && gen === this.gen && this.P.on) {
      const p = list.shift(); if (p.cv || this.doing.has(p) || !state.byId.has(p.id)) continue;
      this.doing.add(p);
      try { const bmp = await this.image(p); if (bmp) { const v = await this.ask({ t: "img", bmp }, [bmp]); this.stats.img++; p.cv = csPack(v); } else p.cv = { v: CS_V, m: CS_MODEL.id, none: 1 }; }
      catch (e) { if (gen !== this.gen) { this.doing.delete(p); break; } console.warn("Conteúdo", p.name, e); p.cv = { v: CS_V, m: CS_MODEL.id, none: 1 }; }
      finally { this.doing.delete(p); }
      /* pausou no meio desta foto: o resultado vale e fica guardado; some só se os dados foram apagados */
      if (gen !== this.gen || !this.P.on) { if (this.P.on) Idx.put(p); else delete p.cv; break; }
      Idx.put(p);
      if (performance.now() - lastUpd > 500) { lastUpd = performance.now(); this.prog(); }
      /* com uma busca na tela, mostra as fotos novas que já entram nela */
      if ((state.filter.q.trim() || state.filter.sim) && performance.now() - lastRender > 3000) { lastRender = performance.now(); renderAll(); }
      await new Promise(r => setTimeout(r, 0));
    }
    if (gen !== this.gen) return;
    this.busy = false; this.prog(); this.panel();
    if (state.filter.q.trim() || state.filter.sim) renderAll();
    if (this.P.on && state.photos.some(p => this.eligible(p) && !p.cv && !this.doing.has(p))) setTimeout(() => this.start(), 0);
  },
  stop() { this.gen++; this.busy = false; },
  pause() { this.P.paused = true; this.save(); this.stop(); this.prog(); this.panel(); },
  resume() { this.P.paused = false; this.save(); this.err = null; this.start(); this.prog(); this.panel(); },
  status() {
    const { n, done } = this.count(), paused = this.P.paused || !!this.err, mb = x => fNum.format(Math.round(x / 1048576));
    if (!this.P.on || !n) return null;
    if (done >= n && !this.busy) return { text: tx`Pronto: ${plural(done, "foto analisada", "fotos analisadas")}.`, done, n, end: true };
    if (paused) return { text: tx`Análise de conteúdo pausada: ${fNum.format(done)} de ${fNum.format(n)}`, done, n, paused };
    if (this.dl && this.dl.b) return { text: tx`Baixando o modelo de busca por conteúdo: ${mb(this.dl.a)} de ${mb(this.dl.b)} MB`, done: this.dl.a, n: this.dl.b };
    if (this.busy && !this.w) return { text: T("Preparando a busca por conteúdo…"), done, n };
    return { text: tx`Analisando conteúdo: ${fNum.format(done)} de ${fNum.format(n)}`, done, n };
  },
  /* barra de progresso abaixo do cabeçalho e no painel */
  prog() {
    const s = this.status(), el = $("#csProg");
    el.hidden = !s || s.end;
    for (const [t, b, btn] of [["#csProgText", "#csProgBar", "#csPause"], ["#cspText", "#cspBar", "#cspPause"]]) {
      const te = $(t); if (!te) continue;
      te.textContent = s ? s.text : ""; $(b).style.width = (s && s.n ? Math.min(100, s.done / s.n * 100) : 0) + "%";
      const bt = $(btn); bt.hidden = !s || s.end;
      bt.innerHTML = s && s.paused ? ic("play") + T("Continuar") : ic("pause") + T("Pausar"); bt.dataset.csAct = s && s.paused ? "resume" : "pause";
    }
    const pb = $("#cspProg"); if (pb) pb.hidden = !s;
  },
  /* ---------- busca ---------- */
  /* vetor do texto; enquanto calcula, devolve null e a busca é refeita quando ele chegar */
  vec(text) {
    if (!text || !this.P.on) return null;
    if (this.q.has(text)) return this.q.get(text);
    this.q.set(text, null);
    this.ask({ t: "txt", text }).then(v => { this.stats.txt++; this.q.set(text, v); if (state.filter.q.trim()) renderAll(); })
      .catch(e => { console.warn("Conteúdo", e); this.q.delete(text); });
    return null;
  },
  pending: false,
  /* "Fotos parecidas com esta" (visualizador): mostra as fotos com vetor parecido, da mais parecida para a menos */
  similar(p) {
    if (!csOk(p)) return;
    state.filter.sim = { k: adjKey(p), when: dShort(p.date) }; state.filter.q = ""; state.rankBy = "sim";
    applyFilters(); go("linha");
  },
  /* painel da busca por conteúdo (botão na busca e menu ⋯): aviso, ativar, progresso e apagar */
  openPanel() { this.panel(true); Menu.toggle($("#csBtn"), $("#csPanel"), true); },
  panel(force) {
    const el = $("#csBody"); $("#csBtn").classList.toggle("on", this.P.on);
    if ($("#csPanel").hidden && !force) return;
    const li = (icon, b, t) => `<li>${ic(icon)}<span><b>${b}</b> ${t}</span></li>`;
    const wipe = this.hasData() ? `<button class="btn ghost danger mini" type="button" data-cs-act="wipe">${ic("trash-2")}${T("Apagar dados da busca por conteúdo")}</button>` : "";
    const head = `<h3>${ic("sparkles")}${T("Busca por conteúdo")}</h3>`;
    if (!this.P.on) {
      el.innerHTML = head + `<p>${T("Encontre fotos pelo que aparece nelas: praia, cachorro, pôr do sol, bolo de aniversário…")}</p>
        <ul class="pplpriv">
          ${li("download", tx`Baixa um modelo de IA de ${fNum.format(CS_MB)} MB, uma única vez.`, T("Depois funciona sem internet."))}
          ${li("shield-check", T("A análise roda só neste computador."), T("Cada foto é olhada dentro do navegador, sem servidor."))}
          ${li("cloud-off", T("Nenhuma foto é enviada."), T("Nem as fotos nem o que você busca saem do seu computador."))}
          ${li("hard-drive", T("Os dados ficam no navegador."), T("Você pode apagar o modelo e o índice quando quiser, com um botão."))}
        </ul>
        <div class="acts"><button class="btn primary" type="button" data-cs-act="on">${ic("sparkles")}${T("Ativar busca por conteúdo")}</button>${wipe}</div>`;
      return;
    }
    el.innerHTML = head + `<div class="progress csprog" id="cspProg" role="status"><span id="cspText"></span><div class="bar"><i id="cspBar"></i></div><button class="btn mini" type="button" id="cspPause"></button></div>
      <p>${T("Escreva na busca o que aparece na foto: objetos, lugares, animais, comidas, cores, clima ou hora do dia. Ex.: praia, cachorro, pôr do sol, bolo de aniversário.")}</p>
      <p class="note">${ic("shield-check")} ${T("A análise roda só neste computador. Nenhuma foto é enviada.")}${this.dev ? " " + T(this.dev === "webgpu" ? "Usando a placa de vídeo (WebGPU)." : "Usando o processador (WASM).") : ""}</p>
      <div class="acts">${wipe}</div>`;
    this.prog();
  },
  /* barra acima dos resultados: quantos, ordem (mais parecidas ou por data) e "procurando…" */
  rankBar() {
    const el = $("#rankBar"), on = state.view === "linha" && (state.ranked || this.unknown.length > 0 || (this.pending && !!state.filter.q.trim()));
    el.hidden = !on; if (!on) return;
    const n = state.V.length, by = state.rankBy;
    el.innerHTML = (state.ranked ? `<b>${state.filter.sim ? plural(n, "foto parecida", "fotos parecidas") : plural(n, "resultado", "resultados")}</b>
      <div class="seg" role="group" aria-label="${T("Ordem dos resultados")}"><button type="button" data-rank="sim" aria-pressed="${by !== "data"}">${T("Mais parecidas primeiro")}</button><button type="button" data-rank="data" aria-pressed="${by === "data"}">${T("Por data")}</button></div>` : "")
      + (this.pending ? `<span>${T("Procurando pelo conteúdo das fotos…")}</span>` : "")
      + (this.unknown.length ? `<span class="cshint" id="csHint">${ic("info")}${tx`Não conheço “${this.unknown.join(" ")}”. Tente uma palavra mais simples ou em inglês.`}</span>` : "");
  },
  /* plano da busca: palavras que são ano, palavras conhecidas (lugar, pessoa, câmera, mês) e o que sobra,
     que vai para a busca por conteúdo. "praia 2024 ana" = conteúdo "praia" + ano 2024 + Ana */
  unknown: [],
  plan(raw) {
    this.pending = false; this.unknown = [];
    const words = raw.trim().split(/\s+/).filter(Boolean), stop = ["de", "do", "da", "em"];
    const toks = words.map(norm).filter(t => t && !stop.includes(t));
    const years = toks.filter(t => /^(19|20)\d\d$/.test(t)), rest = toks.filter(t => !years.includes(t));
    const out = { toks, years, rest, cs: null };
    if (!this.P.on || !rest.length) return out;
    const ps = state.photos.filter(p => !hiddenItem(p)), known = t => ps.some(p => known1(p).includes(t));
    /* palavras conhecidas (lugar, pessoa, mês) viram exigência de texto; as do dicionário ("praia", mesmo existindo
       Praia Grande) e as desconhecidas vão para o conteúdo. Só nomes ("roma", "ana") não usam o conteúdo. */
    const dic = t => LANG !== "en" && csInDic(t), need = rest.filter(t => known(t) && !dic(t)), want = rest.filter(t => !need.includes(t));
    if (!want.length) return out;
    const kept = words.filter(w => { const n = norm(w); return !years.includes(n) && !need.includes(n); });
    const text = (LANG === "en" ? kept.join(" ") : csTranslate(kept.join(" "))).trim();
    /* palavra em português que o dicionário não conhece: segue como foi escrita (serve se for inglês) e aparece uma dica */
    if (LANG !== "en") this.unknown = csUnknown(kept.join(" "));
    if (text) out.cs = { text, need, vec: this.vec(CS_TPL + text) };
    this.pending = !!(out.cs && !out.cs.vec);
    return out;
  }
};
Content.load();
/* texto "conhecido" de uma foto (sem o caminho do arquivo): nomes de pessoas, lugar, país, câmera e mês */
function known1(p) {
  if (p._k) return p._k;
  const l = loc(p), d = p.date, names = p.ppl ? p.ppl.filter(x => x.name).map(x => x.name).join(" ") : "";
  return p._k = norm([names, l ? [l.place.label, l.place.city, l.place.country, l.place.uf].join(" ") : "", camName(p), p.make || "", fMonth.format(d), MES[d.getMonth()], p.video ? "vídeo video" : "foto photo"].join(" | "));
}
