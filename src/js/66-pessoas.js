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
    this.render();
    toast(T("Dados de rostos apagados. Suas fotos continuam no lugar."));
  },
  /* depois de abrir fotos (renderAll): continua a análise sozinha, se estiver ligada e não pausada */
  after() {
    $("#n-pessoas").textContent = "";
    if (!this.P.on || this.P.paused) return;
    clearTimeout(this.at); this.at = setTimeout(() => Faces.start(), 400);
  },
  /* rostos novos ou correções: refaz a tela */
  changed() { this.render(); },
  hasData() { return this.P.on || this.P.ppl.length > 0 || state.photos.some(p => p.faces); },
  render() {
    $("#pplWipe").hidden = !this.hasData();
    if (state.view !== "pessoas") return;
    const el = $("#pplBody");
    if (!this.P.on) { el.innerHTML = this.introHTML(); return; }
    const nf = d3.sum(state.photos, p => p.faces ? p.faces.l.length : 0), np = state.photos.filter(p => p.faces && p.faces.l.length).length;
    el.innerHTML = this.progHTML() + (!state.photos.some(p => Faces.eligible(p))
      ? emptyHTML("users", "Nenhuma foto ainda", "Abra a pasta das suas fotos para encontrar as pessoas nelas.", openDirBtn())
      : `<p class="muted" id="pplFound">${nf ? tx`${plural(nf, "rosto encontrado", "rostos encontrados")} em ${plural(np, "foto", "fotos")}.` : T("Nenhum rosto encontrado ainda.")}</p>`) + this.privHTML();
    Faces.prog();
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
