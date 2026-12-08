/* PhotoView · Derivados: cópias, local estimado, momentos e viagens */
/* ---------- derivados: cópias, local estimado, filtros ---------- */
/* Live Photos: foto + vídeo curto com o mesmo nome na mesma pasta e o mesmo horário viram um item só
   (ex.: IMG_1234.HEIC + IMG_1234.MOV). O vídeo guarda a hora em UTC e a foto, a hora local: aceita
   diferença de até 3 s ou de fusos inteiros (múltiplos de 15 min, até 14 h). */
const LIVE_MAX_DUR = 6, LIVE_GAP = 3000;
const baseKey = p => p.path.replace(/\.[^./]+$/, "").toLowerCase();
const sureDate = p => p.dateSource === "EXIF da câmera" || p.dateSource === "metadados do vídeo";
function liveTime(a, b) {
  if (!sureDate(a) || !sureDate(b)) return true;
  const d = Math.abs(a.origDate - b.origDate), r = d % 9e5;
  return d <= LIVE_GAP || (d <= 14 * 3600e3 && (r <= LIVE_GAP || r >= 9e5 - LIVE_GAP));
}
function pairLive() {
  const vids = new Map();
  for (const p of state.photos) { p.live = null; p.liveOf = null; if (p.video && !p.sample && (!p.dur || p.dur <= LIVE_MAX_DUR)) vids.set(baseKey(p), p); }
  if (!vids.size) return;
  for (const p of state.photos) {
    if (p.video) continue;
    const v = vids.get(baseKey(p));
    if (v && !v.liveOf && liveTime(p, v)) { p.live = v; v.liveOf = p.id; }
  }
}
const hiddenItem = p => p.dupOf || p.liveOf;
function derive() {
  state.photos.sort((a, b) => a.date - b.date || a.id - b.id);
  const seen = new Map();
  pairLive();
  for (const p of state.photos) { p.copies = []; p.dupOf = null; }
  for (const p of state.photos) {
    const k = (+p.origDate) + "|" + p.size + "|" + (p.video ? "v" : "f"), q = seen.get(k);
    if (q) { p.dupOf = q.id; q.copies.push(p); } else seen.set(k, p);
  }
  const prim = state.photos.filter(p => !hiddenItem(p)), gi = [];
  prim.forEach((p, i) => { p.est = null; if (p.lat != null) gi.push(i); });
  for (let i = 0; i < prim.length; i++) {
    const p = prim[i]; if (p.lat != null) continue;
    let lo = 0, hi = gi.length; while (lo < hi) { const m = (lo + hi) >> 1; if (gi[m] < i) lo = m + 1; else hi = m; }
    let best = null, bd = 6 * 3600e3;
    for (const j of [gi[lo - 1], gi[lo]]) { if (j == null) continue; const q = prim[j], d = Math.abs(q.date - p.date); if (d < bd) { bd = d; best = q; } }
    if (best) p.est = { lat: best.lat, lon: best.lon, place: best.place, from: best.id, gap: bd };
  }
  for (const p of state.photos) p._h = p._k = null;
  state.allTrips = detectTrips(prim);
  People.compute();
  buildFilterOptions(prim);
}

/* ---------- momentos e viagens ---------- */
function topPlaces(list, n = 3) {
  return d3.rollups(list.map(loc).filter(Boolean), v => v.length, placeName).sort((a, b) => b[1] - a[1]).slice(0, n).map(d => d[0]);
}
function computeMoments(list) {
  const out = []; let cur = null, last = null;
  for (const p of list) {
    const l = loc(p);
    let brk = !cur || p.date - last.date > 3 * 3600e3;
    if (!brk && l && cur.lastLoc && hav(l.lat, l.lon, cur.lastLoc.lat, cur.lastLoc.lon) > 25) brk = true;
    if (brk) { cur = { ps: [], idx: out.length }; out.push(cur); }
    cur.ps.push(p); if (l) cur.lastLoc = l; last = p; p.mom = cur;
  }
  for (const m of out) {
    const a = m.ps[0].date, b = m.ps[m.ps.length - 1].date, pl = topPlaces(m.ps, 1)[0];
    m.place = pl || T("Sem local"); m.allEst = m.ps.every(p => p.lat == null) && !!pl;
    const same = a.toDateString() === b.toDateString();
    m.when = same ? (LANG === "en" ? `${T(PER(a.getHours()))}, ${dShort(a)}` : `${PER(a.getHours())} de ${dShort(a)}`) : dRange(a, b);
    m.range = same ? (m.ps.length > 1 ? `${fTime.format(a)}–${fTime.format(b)}` : fTime.format(a)) : plural(dayNum(b) - dayNum(a) + 1, "dia", "dias");
    m.title = `${m.place} · ${m.when}`;
  }
  return out;
}
/* viagens do conjunto filtrado: recorte das viagens achadas em todas as fotos */
function tripsIn(V) {
  const ids = new Set(V.map(p => p.id)), out = [];
  for (const t of state.allTrips) {
    const ps = t.ps.filter(p => ids.has(p.id)); if (!ps.length) continue;
    if (ps.length === t.ps.length) { out.push({ ...t, i: out.length }); continue; }
    const a = ps[0].date, b = ps[ps.length - 1].date;
    out.push({ ...t, i: out.length, ps, a, b, when: dRange(a, b), ids: new Set(ps.map(p => p.id)) });
  }
  return out;
}
function detectTrips(list) {
  const withLoc = list.filter(p => { const l = loc(p); return l && l.place.city; });
  if (withLoc.length < 3) return [];
  const months = new Map(), days = new Map(), coord = new Map();
  for (const p of withLoc) {
    const l = loc(p), c = placeName(l), mk = p.date.getFullYear() * 12 + p.date.getMonth();
    if (!months.has(c)) { months.set(c, new Set()); days.set(c, new Set()); coord.set(c, l); }
    months.get(c).add(mk); days.get(c).add(dayKey(p.date));
  }
  let home = null, bm = -1, bd = -1;
  for (const [c, s] of months) { const d = days.get(c).size; if (s.size > bm || (s.size === bm && d > bd)) { home = c; bm = s.size; bd = d; } }
  const H = coord.get(home), trips = []; let cur = null;
  for (const [, ps] of d3.groups(list, p => dayKey(p.date))) {
    const ls = ps.map(loc).filter(Boolean), dn = dayNum(ps[0].date);
    let st = "unk";
    if (ls.length) st = ls.filter(l => hav(l.lat, l.lon, H.lat, H.lon) > 60).length / ls.length > .5 ? "away" : "home";
    if (st === "away") { if (cur && dn - cur.last <= 3) { cur.ps.push(...ps); cur.last = dn; } else { cur = { ps: [...ps], last: dn }; trips.push(cur); } }
    else if (st === "home") cur = null;
    else if (cur && dn - cur.last <= 1) { cur.ps.push(...ps); cur.last = dn; }
  }
  return trips.filter(t => t.ps.length >= 3).map((t, i) => {
    const ls = t.ps.map(loc).filter(Boolean);
    const ccs = d3.rollups(ls, v => v.length, l => l.place.country).filter(x => x[0]).sort((a, b) => b[1] - a[1]);
    const foreign = ccs.filter(x => x[0] !== H.place.country);
    const name = foreign.length ? joinPt(foreign.slice(0, 3).map(x => x[0])) + (foreign.length > 3 ? " e mais" : "") : joinPt(topPlaces(t.ps, 2));
    const a = t.ps[0].date, b = t.ps[t.ps.length - 1].date;
    return { i, key: String(+a), name: name || T("Viagem"), ps: t.ps, a, b, when: dRange(a, b), ids: new Set(t.ps.map(p => p.id)) };
  });
}
