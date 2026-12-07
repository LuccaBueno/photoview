/* PhotoView · Pessoas: fotos agrupadas por rosto
   Vem desligada. Quando a pessoa ativa, os rostos são encontrados no navegador (65-rostos.js) e os parecidos
   viram uma pessoa. Nomes e correções ficam em pv-pessoas; rostos e assinaturas, no índice (IndexedDB).
   Nada é enviado: só os modelos de reconhecimento são baixados, uma vez. */
const PPL_KEY = "pv-pessoas";
const People = {
  P: null,
  load() {
    const v = LS.get(PPL_KEY, null) || {};
    this.P = { on: v.on === true, paused: v.paused === true, thr: Number.isFinite(v.thr) ? v.thr : null, ppl: Array.isArray(v.ppl) ? v.ppl : [], no: v.no && typeof v.no === "object" ? v.no : {} };
  },
  save() { LS.set(PPL_KEY, this.P); },
  get on() { return this.P.on; },
  enable() {
    this.P.on = true; this.P.paused = false; this.save();
    this.render(); Faces.start();
    toast(T("Pessoas ativada. Tudo acontece neste computador."));
  },
  /* apaga rostos, assinaturas, nomes e ajustes (IndexedDB e localStorage) e desliga a função */
  async wipe() {
    if (!await ask("Apagar todos os dados de rostos?", { text: "Apaga os rostos encontrados, as assinaturas, os nomes e os ajustes guardados neste navegador, e desliga a função Pessoas. Suas fotos não são tocadas.", ok: "Apagar tudo", input: false })) return;
    Faces.stop(); localStorage.removeItem(PPL_KEY); this.load();
    for (const p of state.photos) { delete p.faces; p._h = null; }
    await Idx.dropFaces();
    try { if (window.caches) await caches.delete("photoview-modelos"); } catch (e) {}
    this.compute(); this.render();
    toast(T("Dados de rostos apagados. Suas fotos continuam no lugar."));
  },
  /* depois de abrir fotos (renderAll): continua a análise sozinha, se estiver ligada e não pausada */
  after() {
    if (!this.P.on || this.P.paused) return;
    clearTimeout(this.at); this.at = setTimeout(() => Faces.start(), 400);
  },
  THR: .55, MIN: 3,
  thr() { return this.P.thr ?? this.THR; },
  list: [], of: new Map(), byId: new Map(),
  /* agrupa os rostos parecidos. Primeiro entram as pessoas que você corrigiu (nome, junção, "não é esta pessoa"):
     os rostos delas ficam com elas. Depois cada rosto vai para a pessoa mais parecida (distância entre as
     assinaturas menor que o limite de Precisão) ou começa uma pessoa nova. Por último, grupos automáticos que
     ficaram perto de outro são juntados (a ordem de chegada pode separar a mesma pessoa). */
  compute() {
    this.list = []; this.of.clear(); this.byId.clear();
    for (const p of state.photos) { p.ppl = null; p._h = null; }
    if (!this.P.on) return;
    const thr = this.thr(), no = this.P.no, faces = [], byKey = new Map();
    for (const p of state.photos) {
      if (hiddenItem(p) || !p.faces) continue;
      const pk = adjKey(p);
      p.faces.l.forEach((f, i) => { const x = { k: pk + "#" + i, p, i, f, q: f.s * Math.sqrt(f.w * f.h) }; faces.push(x); byKey.set(x.k, x); });
    }
    if (!faces.length) return;
    const D = faces[0].f.d.length, cls = [];
    const mk = man => { const c = { man, sum: new Float64Array(D), c: new Float32Array(D), n: 0, faces: [] }; cls.push(c); return c; };
    const add = (c, x) => { const d = x.f.d; c.n++; for (let j = 0; j < D; j++) { c.sum[j] += d[j]; c.c[j] = c.sum[j] / c.n; } c.faces.push(x); };
    const banned = (x, c) => !!(c.man && no[x.k] && no[x.k].includes(c.man.id));
    const taken = new Set();
    for (const m of this.P.ppl) { const c = mk(m); for (const k of m.keys) { const x = byKey.get(k); if (x && !taken.has(k) && !banned(x, c)) { add(c, x); taken.add(k); } } }
    for (const x of faces.filter(x => !taken.has(x.k)).sort((a, b) => b.q - a.q)) {
      let best = null, bd = thr;
      for (const c of cls) { if (!c.n || banned(x, c)) continue; const d = fdist(c.c, x.f.d); if (d < bd) { bd = d; best = c; } }
      add(best || mk(null), x);
    }
    for (const a of cls.filter(c => !c.man).sort((a, b) => a.n - b.n)) {
      if (!a.n) continue;
      let best = null, bd = thr;
      for (const c of cls) { if (c === a || !c.n || (!c.man && c.n < a.n) || a.faces.some(x => banned(x, c))) continue; const d = fdist(a.c, c.c); if (d < bd) { bd = d; best = c; } }
      if (best) { for (const x of a.faces) add(best, x); a.faces = []; a.n = 0; }
    }
    for (const c of cls) {
      if (!c.n) continue;
      const m = c.man, photos = [...new Set(c.faces.map(x => x.p))].sort((a, b) => a.date - b.date);
      const cover = (m && m.cover && c.faces.find(x => x.k === m.cover)) || c.faces.reduce((a, b) => b.q > a.q ? b : a);
      const pr = { id: m ? m.id : "a:" + c.faces[0].k, name: (m && m.name) || "", hidden: !!(m && m.hidden), man: m || null, faces: c.faces, photos, n: photos.length, cover };
      this.list.push(pr); this.byId.set(pr.id, pr);
      for (const x of c.faces) { this.of.set(x.k, pr); if (!x.p.ppl) x.p.ppl = []; if (!x.p.ppl.includes(pr)) x.p.ppl.push(pr); }
    }
    this.list.sort((a, b) => (!!b.name - !!a.name) || b.n - a.n || a.photos[0].date - b.photos[0].date);
  },
  /* pessoa pelo id; o id de um grupo automático ("a:" + rosto) continua valendo se o grupo mudar */
  get(id) { return this.byId.get(id) || (id && id.startsWith("a:") ? this.of.get(id.slice(2)) : null) || null; },
  label(x) { return x.name || T("Sem nome"); },
  setThr(v) { this.P.thr = Math.round(v * 100) / 100; this.save(); this.changed(); },
  /* rostos novos ou correções: refaz o agrupamento e a tela */
  changed() { this.compute(); if (state.view === "pessoas" && $("#pplGrid")) { this.renderGrid(); this.count(); } else this.render(); },
  count() {
    const n = this.list.filter(x => !x.hidden && (x.name || x.n >= this.MIN)).length;
    $("#n-pessoas").textContent = this.P.on && n ? fNum.format(n) : "";
  },
  hasData() { return this.P.on || this.P.ppl.length > 0 || state.photos.some(p => p.faces); },
  render() {
    $("#pplWipe").hidden = !this.hasData(); this.count();
    if (state.view !== "pessoas") return;
    const el = $("#pplBody");
    if (!this.P.on) { el.innerHTML = this.introHTML(); return; }
    if (!state.photos.some(p => Faces.eligible(p))) { el.innerHTML = this.progHTML() + emptyHTML("users", "Nenhuma foto ainda", "Abra a pasta das suas fotos para encontrar as pessoas nelas.", openDirBtn()) + this.privHTML(); Faces.prog(); return; }
    el.innerHTML = this.progHTML() + this.ctlHTML() + '<div id="pplGrid"></div>' + this.privHTML();
    this.renderGrid(); Faces.prog();
  },
  ctlHTML() {
    return `<div class="pplctl"><label for="pplThr">${T("Precisão")}</label><span class="muted">${T("mais separado")}</span>
      <input type="range" id="pplThr" min="0.4" max="0.7" step="0.01" value="${this.thr()}" aria-describedby="pplThrHelp"><span class="muted">${T("mais junto")}</span>
      <p class="note" id="pplThrHelp">${T("Se a mesma pessoa aparece em vários grupos, puxe para “mais junto”. Se pessoas diferentes ficaram juntas, puxe para “mais separado”. Nomes e correções feitas por você não mudam.")}</p></div>`;
  },
  card(x) {
    return `<article class="pcard" data-pid="${esc(x.id)}"><span class="pface">${avatarHTML(x.cover)}</span>
      <div class="pmeta"><b>${x.name ? esc(x.name) : `<span class="muted">${T("Sem nome")}</span>`}</b><span>${plural(x.n, "foto", "fotos")}</span></div></article>`;
  },
  renderGrid() {
    const el = $("#pplGrid"); if (!el) return;
    const shown = this.list.filter(x => !x.hidden), main = shown.filter(x => x.name || x.n >= this.MIN), others = shown.filter(x => !x.name && x.n < this.MIN), hid = this.list.filter(x => x.hidden);
    const nf = this.of.size, np = state.photos.filter(p => p.ppl).length;
    if (!this.list.length) { el.innerHTML = Faces.busy || Faces.count().done < Faces.count().n ? `<p class="muted pplhd">${T("Procurando rostos nas suas fotos…")}</p>` : emptyHTML("scan-face", "Nenhum rosto encontrado", "As pessoas aparecem aqui quando houver rostos nítidos nas fotos abertas."); return; }
    el.innerHTML = `<p class="muted pplhd" id="pplFound">${tx`${plural(nf, "rosto encontrado", "rostos encontrados")} em ${plural(np, "foto", "fotos")}.`}</p>
      ${main.length ? `<div class="pgrid" id="pplMain">${main.map(x => this.card(x)).join("")}</div>` : ""}
      ${others.length ? `<section class="pplsec" id="pplOthers"><h3>${T("Outras pessoas")}</h3><p class="note">${T("Rostos que aparecem em poucas fotos. Dê um nome para trazer alguém para cima.")}</p><div class="pgrid sm">${others.map(x => this.card(x)).join("")}</div></section>` : ""}
      ${hid.length ? `<details class="pplsec" id="pplHidden"><summary>${tx`Pessoas escondidas (${hid.length})`}</summary><div class="pgrid sm">${hid.map(x => this.card(x)).join("")}</div></details>` : ""}`;
  },
  progHTML() {
    return `<div class="progress pplprog" id="pplProg" role="status" hidden><span id="pplProgText"></span><div class="bar"><i id="pplProgBar"></i></div>
      <button class="btn mini" type="button" id="pplPause"></button></div>`;
  },
  privHTML() { return `<p class="note pplfoot">${ic("shield-check")}${T("O reconhecimento roda só neste computador. Nenhuma foto, rosto ou nome é enviado.")}</p>`; },
  introHTML() {
    const li = (icon, b, t) => `<li>${ic(icon)}<span><b>${T(b)}</b> ${T(t)}</span></li>`;
    return `<div class="pplintro"><span class="ei">${ic("scan-face")}</span>
      <h3>${T("Encontre as pessoas nas suas fotos")}</h3>
      <p>${T("O PhotoView pode juntar as fotos de cada pessoa pelo rosto. Depois é só dar um nome para ver todas as fotos da Ana ou do João de uma vez.")}</p>
      <ul class="pplpriv">
        ${li("shield-check", "Roda só neste computador.", "O reconhecimento acontece dentro do navegador, sem servidor.")}
        ${li("cloud-off", "Nada é enviado.", "Nenhuma foto, rosto ou nome sai do seu computador.")}
        ${li("hard-drive", "Os dados ficam no navegador.", "Você pode apagar tudo quando quiser, com um botão.")}
        ${li("download", "Na primeira vez, o navegador baixa os modelos de reconhecimento (cerca de 13 MB).", "Depois, funciona sem internet.")}
      </ul>
      <div class="acts"><button class="btn primary lg" type="button" id="pplOn">${ic("scan-face")}${T("Ativar Pessoas")}</button></div></div>`;
  }
};
People.load();
const fdist = (a, b) => { let s = 0; for (let j = 0; j < a.length; j++) { const d = a[j] - b[j]; s += d * d; } return Math.sqrt(s); };
/* foto redonda de um rosto ({ f } de People.faces); sem recorte, um ícone */
const avatarHTML = (x, cls = "") => { const u = x && faceURL(x.f); return u ? `<img class="av${cls ? " " + cls : ""}" src="${u}" alt="" loading="lazy" decoding="async">` : `<span class="av none${cls ? " " + cls : ""}">${ic("user-round")}</span>`; };
