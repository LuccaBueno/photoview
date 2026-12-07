/* PhotoView · Menu de cada pessoa (aba Pessoas): dar nome, juntar, não é esta pessoa, capa e esconder */
const PplMenu = {
  x: null,
  open(btn, x) {
    this.x = x; const el = $("#pplMenu");
    const mi = (act, icon, t) => `<button class="mi" type="button" role="menuitem" data-ppl-act="${act}">${ic(icon)}${T(t)}</button>`;
    el.innerHTML = `<b>${esc(People.label(x))}</b>` + mi("name", "user-pen", x.name ? "Mudar o nome" : "Dar nome") + mi("merge", "merge", "Juntar com…") +
      (x.n > 1 ? mi("not", "user-x", "Não é esta pessoa…") : "") + mi("cover", "image", "Escolher a foto de capa") + mi("hide", x.hidden ? "eye" : "eye-off", x.hidden ? "Mostrar de novo" : "Esconder");
    el.hidden = false;
    const r = btn.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.right - w)) + "px";
    el.style.top = (r.bottom + h + 8 < innerHeight ? r.bottom + 6 : Math.max(10, r.top - h - 6)) + "px";
    const f = el.querySelector(".mi"); f && f.focus({ preventScroll: true });
  },
  close() { $("#pplMenu").hidden = true; },
  act(a) {
    const x = this.x; this.close(); if (!x) return;
    if (a === "name") People.rename(x); else if (a === "merge") People.mergeAsk(x); else if (a === "not") People.notThisAsk(x);
    else if (a === "cover") People.coverAsk(x); else if (a === "hide") People.hide(x);
  }
};
