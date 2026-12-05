/* PhotoView · Favoritos e álbuns */
/* ---------- favoritos e álbuns (guardados só neste navegador) ---------- */
const Lib = {
  fav: new Set(LS.get("pv-favoritos", [])),
  albums: LS.get("pv-albuns", []),
  saveFav() { LS.set("pv-favoritos", [...this.fav]); },
  saveAlb() { LS.set("pv-albuns", this.albums); },
  isFav(p) { return this.fav.has(adjKey(p)); },
  setFav(ps, on) {
    for (const p of ps) { const k = adjKey(p); if (on) this.fav.add(k); else this.fav.delete(k); refreshTile(p); }
    this.saveFav(); this.changed();
  },
  get(id) { return this.albums.find(a => a.id === id) || null; },
  create(name) { const a = { id: "a" + Date.now().toString(36), name: name.trim() || "Álbum sem nome", keys: [], created: Date.now() }; this.albums.push(a); this.saveAlb(); return a; },
  has(a, p) { return a.keys.includes(adjKey(p)); },
  add(a, ps) { const s = new Set(a.keys); for (const p of ps) s.add(adjKey(p)); a.keys = [...s]; this.saveAlb(); this.changed(); },
  remove(a, ps) { const rm = new Set(ps.map(adjKey)); a.keys = a.keys.filter(k => !rm.has(k)); this.saveAlb(); this.changed(); },
  rename(a, name) { a.name = name.trim() || a.name; this.saveAlb(); this.changed(); },
  del(a) { this.albums = this.albums.filter(x => x !== a); this.saveAlb(); if (state.filter.album === a.id) state.filter.album = ""; this.changed(); },
  byKey() { const m = new Map(); for (const p of state.photos) if (!hiddenItem(p)) m.set(adjKey(p), p); return m; },
  photos(keys, m = this.byKey()) { const out = []; for (const k of keys) { const p = m.get(k); if (p) out.push(p); } return out.sort((a, b) => a.date - b.date); },
  changed() {
    buildAlbumOpts(); $("#n-albuns").textContent = this.fav.size || this.albums.length ? fNum.format(this.fav.size + this.albums.length) : "";
    if (state.view === "albuns") renderAlbums();
    if (state.filter.fav || state.filter.album) applyFilters(); else renderChips();
  }
};
function refreshTile(p) {
  const on = Lib.isFav(p);
  document.querySelectorAll(`.tile[data-open="${p.id}"]`).forEach(t => { t.classList.toggle("isfav", on); const f = $(".fv", t); if (on && !f) t.insertAdjacentHTML("beforeend", favIco()); else if (!on && f) f.remove(); });
  if (!$("#lb").hidden && LB.list[LB.i] === p) LB.favBtn(p);
}
function buildAlbumOpts() {
  const el = $("#fAlbum"), f = state.filter;
  if (f.album && !Lib.get(f.album)) f.album = "";
  el.hidden = !Lib.albums.length;
  el.innerHTML = `<option value="">Todos os álbuns</option>` + Lib.albums.map(a => `<option value="${esc(a.id)}">${tx`Álbum: ${esc(a.name)}`}</option>`).join("");
  el.value = f.album;
}
/* caixa de diálogo simples para nomes e confirmações */
function ask(title, { text = "", value = "", ok = "OK", input = true } = {}) {
  const d = $("#dlg");
  $("#dlgT").textContent = title; $("#dlgP").textContent = text; $("#dlgP").hidden = !text;
  $("#dlgIn").hidden = !input; $("#dlgIn").value = value; $("#dlgOk").textContent = ok;
  return new Promise(res => {
    d.onclose = () => res(d.returnValue === "ok" ? (input ? $("#dlgIn").value.trim() : true) : null);
    d.returnValue = ""; d.showModal(); if (input) { $("#dlgIn").focus(); $("#dlgIn").select(); }
  });
}
/* menu "Pôr em álbum": marca e desmarca álbuns para as fotos escolhidas */
const AlbMenu = {
  ps: [],
  open(btn, ps) {
    this.ps = ps; const el = $("#albMenu");
    if (!ps.length) { toast("Escolha pelo menos uma foto."); return; }
    const row = a => { const n = ps.filter(p => Lib.has(a, p)).length;
      return `<label><input type="checkbox" data-alb="${esc(a.id)}"${n === ps.length ? " checked" : ""}>${esc(a.name)}<span>${fNum.format(a.keys.length)}</span></label>`; };
    el.innerHTML = `<b>${ps.length > 1 ? tx`Pôr ${plural(ps.length, "foto", "fotos")} em:` : T("Pôr esta foto em:")}</b>` +
      (Lib.albums.length ? Lib.albums.map(row).join("") : `<p class="note">Você ainda não tem álbuns. Crie o primeiro abaixo.</p>`) +
      `<div class="new"><input type="text" id="albNewName" placeholder="Nome do novo álbum" maxlength="80" aria-label="Nome do novo álbum"><button class="btn mini primary" type="button" id="albNewGo">Criar</button></div>
       <button class="btn mini ghost" type="button" id="albClose">Pronto</button>`;
    el.hidden = false;
    const r = btn.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.left)) + "px";
    el.style.top = (r.bottom + h + 8 < innerHeight ? r.bottom + 6 : Math.max(10, r.top - h - 6)) + "px";
    el.querySelectorAll("[data-alb]").forEach(c => c.onchange = () => { const a = Lib.get(c.dataset.alb); if (!a) return;
      if (c.checked) { Lib.add(a, this.ps); toast(tx`${plural(this.ps.length, "foto posta", "fotos postas")} no álbum “${a.name}”.`); } else { Lib.remove(a, this.ps); toast(this.ps.length > 1 ? tx`Tiradas do álbum “${a.name}”. As fotos continuam no lugar.` : tx`Tirada do álbum “${a.name}”. A foto continua no lugar.`); }
      this.open(btn, this.ps); });
    const go = () => { const n = $("#albNewName").value.trim(); if (!n) { $("#albNewName").focus(); return; } const a = Lib.create(n); Lib.add(a, this.ps); toast(tx`Álbum “${a.name}” criado com ${plural(this.ps.length, "foto", "fotos")}.`); this.open(btn, this.ps); };
    $("#albNewGo").onclick = go;
    $("#albNewName").onkeydown = e => { if (e.key === "Enter") go(); };
    $("#albClose").onclick = () => this.close();
  },
  close() { $("#albMenu").hidden = true; }
};
/* aba Favoritos e álbuns */
function renderAlbums() {
  const m = Lib.byKey(), fav = Lib.photos([...Lib.fav], m), el = $("#albList");
  const card = (id, name, ps, total, isFav) => {
    const miss = total - ps.length;
    return `<article class="acard">
      <button class="open" type="button" data-alb-open="${esc(id)}">${ps.length ? collage(ps, 3) : `<div class="collage k1 none">${ic(isFav ? "star" : "images")}</div>`}
        <span class="cmeta"><b>${esc(name)}</b><span>${ps.length ? plural(ps.length, "foto", "fotos") + " · " + esc(dRange(ps[0].date, ps[ps.length - 1].date)) : T(isFav ? "Nenhum favorito ainda" : "Álbum vazio")}${miss > 0 ? ` · ${plural(miss, "foto não está aberta agora", "fotos não estão abertas agora")}` : ""}</span></span></button>
      <div class="acts">
        <button class="btn mini" type="button" data-alb-show="${esc(id)}"${ps.length ? "" : " disabled"}>${ic("play")}Apresentação</button>
        ${isFav ? "" : `<button class="btn mini ghost" type="button" data-alb-ren="${esc(id)}">${ic("pencil")}Renomear</button><button class="btn mini ghost" type="button" data-alb-del="${esc(id)}">${ic("trash-2")}Apagar álbum</button>`}
      </div></article>`;
  };
  el.innerHTML = `<div class="mcards">${card("__fav", "Favoritos", fav, Lib.fav.size, true)}${Lib.albums.map(a => card(a.id, a.name, Lib.photos(a.keys, m), a.keys.length)).join("")}</div>
    ${!Lib.fav.size && !Lib.albums.length ? `<div class="strip" style="margin-top:22px">${ic("info")}<span>Para começar: abra uma foto e toque em <b>Favoritar</b> ou <b>Pôr em álbum…</b>. Para várias de uma vez, use <b>Selecionar fotos</b> no menu ⋯ da linha do tempo (ou a tecla S).</span></div>` : ""}`;
  observeThumbs(el);
}
function albumPhotos(id) { return id === "__fav" ? Lib.photos([...Lib.fav]) : Lib.photos((Lib.get(id) || { keys: [] }).keys); }
