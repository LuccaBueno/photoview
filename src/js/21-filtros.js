/* PhotoView · Busca e filtros */
const NONE = "__none";
const WD = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const SIZES = { p: ["Arquivos pequenos (até 1 MB)", 0, 1048576], m: ["Arquivos médios (1 a 5 MB)", 1048576, 5242880], g: ["Arquivos grandes (5 a 20 MB)", 5242880, 20971520], gg: ["Arquivos enormes (mais de 20 MB)", 20971520, Infinity] };
const ORIENT = { retrato: "Em pé (retrato)", paisagem: "Deitadas (paisagem)", quadrada: "Quadradas" };
function orientOf(p) {
  let w = p.w, h = p.h; if (!w || !h) return null;
  if (p.rot >= 5) [w, h] = [h, w];
  return w > h * 1.05 ? "paisagem" : h > w * 1.05 ? "retrato" : "quadrada";
}
const placeKey = p => placeName(loc(p)) || NONE;
let placeOpts = [];
function buildFilterOptions(prim) {
  const f = state.filter;
  placeOpts = d3.rollups(prim, v => v.length, placeKey).sort((a, b) => b[1] - a[1]);
  const pk = new Set(placeOpts.map(x => x[0])); f.places = f.places.filter(x => pk.has(x));
  renderPlaceOpts();
  const cams = d3.rollups(prim, v => v.length, camName).sort((a, b) => b[1] - a[1]);
  $("#fCam").innerHTML = `<option value="">${T("Todas as câmeras")}</option>` + cams.map(([n, c]) => `<option value="${esc(n)}">${esc(n)} (${c})</option>`).join("");
  if (!cams.some(x => x[0] === f.cam)) f.cam = "";
  const ts = state.allTrips.slice().reverse();
  $("#fTrip").innerHTML = `<option value="">${T("Todas as viagens e dias em casa")}</option>` + ts.map(t => `<option value="${t.key}">${esc(t.name)} · ${esc(t.when)} (${t.ps.length})</option>`).join("");
  $("#fTrip").hidden = !ts.length;
  if (!ts.some(t => t.key === f.trip)) f.trip = "";
  buildAlbumOpts();
  renderPeopleOpts();
}
/* filtro Quem: pessoas com rosto encontrado (Pessoas ligada) */
function renderPeopleOpts() {
  const all = People.list.filter(x => !x.hidden);
  $("#fPeopleRow").hidden = !all.length;
  const q = norm($("#fPeopleQ").value.trim()), sel = new Set(state.filter.people);
  const list = all.filter(x => !q || norm(People.label(x)).includes(q)).slice(0, 300);
  $("#fPeopleOpts").innerHTML = list.length ? list.map(x => { const id = x.man ? x.man.id : x.id;
    return `<label><input type="checkbox" data-people="${esc(id)}"${sel.has(id) || sel.has(x.id) ? " checked" : ""}>${avatarHTML(x.cover)}<span class="pn">${x.name ? esc(x.name) : `<i>${T("Sem nome")}</i>`}</span><span>${fNum.format(x.n)}</span></label>`; }).join("")
    : `<p class="note" style="padding:4px 6px">${T("Nenhuma pessoa com esse nome.")}</p>`;
}
function renderPlaceOpts() {
  const q = norm($("#fPlacesQ").value.trim()), sel = new Set(state.filter.places);
  const list = placeOpts.filter(([n]) => !q || norm(n === NONE ? T("sem localização") : n).includes(q)).slice(0, 400);
  $("#fPlacesOpts").innerHTML = list.length ? list.map(([n, c]) => `<label><input type="checkbox" data-place="${esc(n)}"${sel.has(n) ? " checked" : ""}>${n === NONE ? `<i>${T("Sem localização")}</i>` : esc(n)}<span>${fNum.format(c)}</span></label>`).join("") : `<p class="note" style="padding:4px 6px">${T("Nenhum lugar com esse nome.")}</p>`;
}
/* texto onde a busca procura: lugar, país, câmera, nome e pasta do arquivo, mês e ano */
function hay(p) {
  if (p._h) return p._h;
  const l = loc(p), d = p.date, mm = String(d.getMonth() + 1).padStart(2, "0");
  const names = p.ppl ? p.ppl.filter(x => x.name).map(x => x.name).join(" ") : "";
  return p._h = norm([names, l ? [l.place.label, l.place.city, l.place.country, l.place.uf].join(" ") : T("sem localização"), camName(p), p.make || "", p.path,
    fMonth.format(d), MES[d.getMonth()], `${mm}/${d.getFullYear()}`, `${d.getMonth() + 1}/${d.getFullYear()}`, p.video ? "vídeo video" : "foto photo"].join(" | "));
}
function matchQ(p, toks) {
  for (const t of toks) {
    if (/^(19|20)\d\d$/.test(t)) { if (p.date.getFullYear() !== +t) return false; }
    else if (!hay(p).includes(t)) return false;
  }
  return true;
}
/* busca por conteúdo e "fotos parecidas": notas de semelhança da última busca (id → nota) e as fotos achadas só pelo conteúdo */
state.score = new Map(); state.csOnly = new Set(); state.ranked = false;
function visible() {
  const f = state.filter, from = f.from ? new Date(f.from + "T00:00") : null, to = f.to ? new Date(f.to + "T23:59:59") : null;
  const S = Content.plan(f.q), toks = S.toks, places = f.places.length ? new Set(f.places) : null;
  const cs = S.cs && S.cs.vec, sim = f.sim && Content.on ? state.photos.find(p => adjKey(p) === f.sim.k && csOk(p)) : null;
  const score = new Map(), only = new Set();
  const trip = f.trip ? state.allTrips.find(t => t.key === f.trip) : null, per = f.per.length ? new Set(f.per) : null, wd = f.wd.length ? new Set(f.wd.map(Number)) : null;
  const sz = f.size && SIZES[f.size], alb = f.album && Lib.get(f.album), albK = alb ? new Set(alb.keys) : null;
  /* pessoas: a foto precisa ter todas as escolhidas ("fotos com Ana e João") */
  const ppl = f.people.length ? f.people.map(id => People.get(id)) : null;
  const out = state.photos.filter(p => {
    if (f.fav && !Lib.fav.has(adjKey(p))) return false;
    if (albK && !albK.has(adjKey(p))) return false;
    if (hiddenItem(p)) return false;
    if (ppl && !(p.ppl && ppl.every(x => x && p.ppl.includes(x)))) return false;
    if (f.type === "foto" && p.video) return false;
    if (f.type === "video" && !p.video) return false;
    if (places && !places.has(placeKey(p))) return false;
    if (f.cam && camName(p) !== f.cam) return false;
    if (f.trip && (!trip || !trip.ids.has(p.id))) return false;
    if (per && !per.has(PER(p.date.getHours()))) return false;
    if (wd && !wd.has(p.date.getDay())) return false;
    if (f.orient && orientOf(p) !== f.orient) return false;
    if (sz && !(p.size >= sz[1] && p.size < sz[2])) return false;
    if (sim) { if (!csOk(p)) return false; const x = p === sim ? 1 : csDot2(sim.cv, p.cv); if (x < CS_THR.SIM) return false; score.set(p.id, x); }
    if (toks.length) {
      const sc = cs && csOk(p) ? csDot(cs, p.cv) : null;
      if (!matchQ(p, toks)) {
        /* sem o texto: vale pelo conteúdo, com o ano e as palavras conhecidas (lugar, pessoa) da busca */
        if (sc == null || sc < CS_THR.MIN || !S.years.every(y => p.date.getFullYear() === +y) || !S.cs.need.every(t => hay(p).includes(t))) return false;
        only.add(p.id);
      }
      if (sc != null) score.set(p.id, sc);
    }
    if (from && p.date < from) return false;
    if (to && p.date > to) return false;
    if (f.noGps && p.lat != null) return false;
    if (f.est && !p.est) return false;
    if (f.noExif && p.exifDate) return false;
    if (f.dups && !p.copies.length) return false;
    if (f.area) { const l = loc(p); if (!l || !inBox(f.area, l.lat, l.lon)) return false; }
    return true;
  });
  /* limite de relevância: as achadas só pelo conteúdo precisam ficar perto da melhor nota */
  let res = out;
  if (only.size) {
    let top = 0; for (const id of only) top = Math.max(top, score.get(id));
    res = out.filter(p => !only.has(p.id) || score.get(p.id) >= top - CS_THR.GAP);
    for (const id of [...only]) if (score.get(id) < top - CS_THR.GAP) { only.delete(id); score.delete(id); }
  }
  state.score = score; state.csOnly = only; state.ranked = !!sim || only.size > 0;
  return res;
}
/* resultados por semelhança: primeiro o que bate pelo texto (lugar, pessoa, arquivo), depois pela nota */
function rankedList() {
  const sc = state.score, only = state.csOnly, k = p => (only.has(p.id) ? 0 : 1) + (sc.get(p.id) ?? 0);
  return state.V.slice().sort((a, b) => k(b) - k(a) || b.date - a.date);
}
/* retângulo {s,w,n,e}; a longitude pode passar de ±180 quando o mapa dá a volta no mundo */
function inBox(b, lat, lon) {
  if (lat < b.s || lat > b.n) return false;
  if (b.e - b.w >= 360) return true;
  return ((lon - b.w) % 360 + 360) % 360 <= b.e - b.w;
}
/* filtros ativos como etiquetas removíveis */
const fDate = s => s.split("-").reverse().join("/");
function activeFilters() {
  const f = state.filter, out = [], add = (label, rm) => out.push({ label, rm });
  if (f.q.trim()) add(tx`Busca: “${f.q.trim()}”`, () => { f.q = ""; });
  if (f.type) add(T(f.type === "foto" ? "Só fotos" : "Só vídeos"), () => { f.type = ""; });
  for (const n of f.places) add(n === NONE ? T("Sem localização") : tx`Lugar: ${n}`, () => { f.places = f.places.filter(x => x !== n); });
  if (f.trip) { const tr = state.allTrips.find(x => x.key === f.trip); add(tx`Viagem: ${tr ? tr.name + " · " + tr.when : "?"}`, () => { f.trip = ""; }); }
  if (f.area) add(tx`Área do mapa: ${f.area.label}`, () => { f.area = null; MapView.keepView = true; });
  if (f.cam) add(tx`Câmera: ${f.cam}`, () => { f.cam = ""; });
  if (f.from || f.to) add(f.from && f.to ? tx`De ${fDate(f.from)} até ${fDate(f.to)}` : f.from ? tx`A partir de ${fDate(f.from)}` : tx`Até ${fDate(f.to)}`, () => { f.from = f.to = ""; });
  for (const x of f.per) add(T(cap(x)), () => { f.per = f.per.filter(y => y !== x); });
  for (const x of f.wd) add(T(cap(WD[+x])), () => { f.wd = f.wd.filter(y => y !== x); });
  if (f.orient) add(T(ORIENT[f.orient]), () => { f.orient = ""; });
  if (f.size) add(T(SIZES[f.size][0]), () => { f.size = ""; });
  if (f.noGps) add(T("Sem GPS"), () => { f.noGps = false; });
  if (f.est) add(T("Local estimado"), () => { f.est = false; });
  if (f.noExif) add(T("Data sem EXIF"), () => { f.noExif = false; });
  if (f.dups) add(T("Com cópias"), () => { f.dups = false; });
  if (f.fav) add(T("★ Só favoritos"), () => { f.fav = false; });
  for (const id of f.people) { const x = People.get(id); add(tx`Pessoa: ${x ? People.label(x) : "?"}`, () => { f.people = f.people.filter(y => y !== id); }); }
  if (f.album) { const a = Lib.get(f.album); add(tx`Álbum: ${a ? a.name : "?"}`, () => { f.album = ""; }); }
  if (f.sim) add(tx`Parecidas com a foto de ${f.sim.when}`, () => { f.sim = null; });
  return out;
}
const filterCount = () => activeFilters().length;
let chipFns = [];
function renderChips() {
  const a = activeFilters(), el = $("#fChips"); chipFns = a.map(x => x.rm);
  el.hidden = !a.length;
  el.innerHTML = `<span class="lbl">${T("Filtrando por:")}</span>` + a.map((x, i) => `<span class="fchip">${esc(x.label)}<button type="button" data-rmf="${i}" aria-label="${esc(tx`Tirar o filtro ${x.label}`)}" title="${T("Tirar este filtro")}">×</button></span>`).join("") +
    (a.length > 1 ? `<button class="btn mini ghost" type="button" data-rmf="all">${T("Limpar todos")}</button>` : "");
}
function syncFilterUI() {
  const f = state.filter;
  if (document.activeElement !== $("#fQ")) $("#fQ").value = f.q;
  for (const [id, k] of Object.entries(FMAP)) { const el = $("#" + id); if (el.type === "checkbox") el.checked = !!f[k]; else el.value = f[k] || ""; }
  document.querySelectorAll("[data-per]").forEach(c => c.checked = f.per.includes(c.dataset.per));
  document.querySelectorAll("#filters [data-wd]").forEach(c => c.checked = f.wd.includes(c.dataset.wd));
  document.querySelectorAll("#fPlacesOpts [data-place]").forEach(c => c.checked = f.places.includes(c.dataset.place));
  const n = f.places.length;
  const np = f.people.length, p1 = np === 1 && People.get(f.people[0]);
  $("#fPeopleSum").textContent = !np ? T("Todas as pessoas") : p1 ? People.label(p1) : tx`${fNum.format(np)} pessoas juntas`;
  document.querySelectorAll("#fPeopleOpts [data-people]").forEach(c => c.checked = f.people.includes(c.dataset.people));
  $("#fPlacesSum").textContent = !n ? T("Todos os lugares") : n === 1 ? (f.places[0] === NONE ? T("Sem localização") : f.places[0]) : plural(n, "lugar", "lugares");
}
function applyFilters() { Trip.stop(); Trip.i = 0; renderAll(); }
const geoV = () => state.V.filter(p => loc(p));
