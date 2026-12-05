/* PhotoView · Neste dia e Números */
/* ---------- neste dia ---------- */
function renderOnDay() {
  const inp = $("#odDate"); if (!inp.value) { const t = new Date(); inp.value = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; }
  const [Y, M, D] = inp.value.split("-").map(Number), today = new Date();
  const isToday = Y === today.getFullYear() && M === today.getMonth() + 1 && D === today.getDate();
  $("#odTitle").textContent = isToday ? "Neste dia" : "Em " + fDay.format(new Date(2000, M - 1, D));
  const L0 = state.V;
  let hits = L0.filter(p => p.date.getMonth() === M - 1 && p.date.getDate() === D), note = "";
  if (!hits.length && L0.length) {
    const doy = d => Math.round((new Date(2001, d.getMonth(), d.getDate()) - new Date(2001, 0, 1)) / 864e5), target = doy(new Date(2001, M - 1, D));
    let best = 400; for (const p of L0) { const dd = Math.abs(doy(p.date) - target), c = Math.min(dd, 365 - dd); if (c < best) best = c; }
    if (best <= 10) { hits = L0.filter(p => { const dd = Math.abs(doy(p.date) - target); return Math.min(dd, 365 - dd) === best; });
      note = `<p class="muted">${tx`Nada exatamente em ${fDay.format(new Date(2000, M - 1, D))}. Estes são os mais próximos, a ${plural(best, "dia", "dias")} de distância.`}</p>`; }
    else { hits = L0.filter(p => p.date.getMonth() === M - 1);
      if (hits.length) note = `<p class="muted">${tx`Nada perto desse dia. Veja o mês de ${fMonthOnly.format(new Date(2000, M - 1, 1))} em outros anos.`}</p>`; }
  }
  if (!hits.length) { $("#odList").innerHTML = !state.photos.length ? emptyHTML("calendar-heart", "Nenhuma foto ainda", "Quando você abrir suas fotos, aqui aparece o que você fotografou nesta data em anos anteriores.", openDirBtn())
      : !L0.length ? emptyHTML("search-x", "Nada com esses filtros", "Tente outra busca ou tire alguns filtros.", clearFiltersBtn())
      : emptyHTML("calendar-x", "Nada perto dessa data", "Escolha outro dia no calendário acima."); return; }
  const years = d3.groups(hits, p => p.date.getFullYear()).sort((a, b) => b[0] - a[0]);
  $("#odList").innerHTML = note + `<div data-list="${years.flatMap(([, v]) => v.map(p => p.id)).join(",")}">` + years.map(([y, v]) => {
    const diff = Y - y, pl = topPlaces(v, 2), shown = v.slice(0, 40);
    const rel = diff > 0 ? tx`há ${plural(diff, "ano", "anos")}` : diff === 0 ? T("neste ano") : tx`daqui a ${plural(-diff, "ano", "anos")}`;
    return `<div class="ago"><div><div class="yr">${y}</div><div class="rel">${rel}</div><div class="pl">${esc(dRange(v[0].date, v[v.length - 1].date))}${pl.length ? "<br>" + esc(pl.join(", ")) : ""}${v.length > 40 ? `<br>${v.length} itens` : ""}</div></div>
      <div class="grid">${shown.map(p => tileHTML(p)).join("")}</div></div>`;
  }).join("") + "</div>";
}

/* ---------- números ---------- */
/* grade de cartões sem cartão sozinho numa linha: as linhas ficam com quantidades parecidas (7 cartões: 4 + 3, ou 3 + 2 + 2).
   Usa uma grade com MMC colunas e faz cada cartão ocupar a fração certa da sua linha */
const gcd = (a, b) => b ? gcd(b, a % b) : a;
function balanceGrid(el, minW) {
  const items = [...el.children], n = items.length, W = el.clientWidth;
  if (!n || !W) return;
  const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
  const c = Math.max(1, Math.min(n, Math.floor((W + gap) / (Math.min(minW, W) + gap))));
  const rows = Math.ceil(n / c), base = Math.floor(n / rows), extra = n % rows, spans = [];
  let cols;
  if (base === 1 && c >= 2) {
    /* não dá para equilibrar (ex.: 9 painéis em 2 colunas): o último ocupa a linha inteira */
    cols = c; items.forEach((_, i) => spans.push(i === n - 1 && n % c === 1 ? c : 1));
  } else {
    const big = base + (extra ? 1 : 0); cols = big * base / gcd(big, base);
    for (let r = 0; r < rows; r++) { const k = r < extra ? base + 1 : base; for (let j = 0; j < k; j++) spans.push(cols / k); }
  }
  el.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`;
  items.forEach((it, i) => { it.style.gridColumn = `span ${spans[i]}`; });
}
function balanceStats() {
  const k = $("#stats .kpis"), c = $("#stats .charts");
  if (k) balanceGrid(k, innerWidth < 600 ? 100 : 150);
  if (c) balanceGrid(c, 340);
}
if ("ResizeObserver" in window) new ResizeObserver(() => balanceStats()).observe(document.getElementById("stats"));
function renderStats() {
  const L0 = state.V, el = $("#stats");
  if (!L0.length) { el.innerHTML = !state.photos.length ? emptyHTML("chart-column", "Nenhuma foto ainda", "Abra a pasta das suas fotos para ver viagens, países, câmeras e cópias repetidas.", openDirBtn())
      : emptyHTML("search-x", "Nada com esses filtros", "Tente outra busca ou tire alguns filtros.", clearFiltersBtn()); return; }
  const geo = L0.filter(p => p.lat != null), est = L0.filter(p => p.est), vids = L0.filter(p => p.video), days = Math.round((L0[L0.length - 1].date - L0[0].date) / 864e5);
  let km = 0; for (let i = 1; i < geo.length; i++) km += hav(geo[i - 1].lat, geo[i - 1].lon, geo[i].lat, geo[i].lon);
  const all = L0.map(loc).filter(Boolean), cities = new Set(all.map(placeName));
  const ctr = d3.rollups(all, v => v.length, l => l.place.country).filter(x => x[0]).sort((a, b) => b[1] - a[1]);
  const byHour = d3.range(24).map(h => L0.filter(p => p.date.getHours() === h).length), mh = d3.max(byHour) || 1, hh = byHour.indexOf(mh);
  const wd = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"].map(T), byWd = d3.range(7).map(d => L0.filter(p => p.date.getDay() === d).length), mw = d3.max(byWd) || 1;
  const cams = d3.rollups(L0, v => v.length, camName).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const places = d3.rollups(all, v => v.length, placeName).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const busy = d3.rollups(L0, v => v.length, p => dayKey(p.date)).sort((a, b) => b[1] - a[1])[0];
  const busyL = busy ? L0.filter(p => dayKey(p.date) === busy[0]) : [];
  const srcs = d3.rollups(L0, v => v.length, p => p.edited ? "ajustada por você" : p.dateSource).sort((a, b) => b[1] - a[1]);
  const withCopies = L0.filter(p => p.copies.length), nCopies = d3.sum(withCopies, p => p.copies.length), copyBytes = d3.sum(withCopies, p => d3.sum(p.copies, c => c.size));
  const span = days > 730 ? tx`${dec(days / 365.25, 1)} anos` : plural(days, "dia", "dias");
  const bars = (arr, max) => arr.map(([n, c]) => `<div class="hrow"><span class="lab">${esc(n)}</span><span class="val">${fNum.format(c)}</span><div class="track"><i style="width:${c / max * 100}%"></i></div></div>`).join("");
  el.innerHTML = `<div class="kpis">
      <div class="kpi"><b>${fNum.format(L0.length)}</b><span>${vids.length ? tx`itens (${fNum.format(vids.length)} vídeos)` : T("fotos")}</span></div>
      <div class="kpi"><b>${fNum.format(state.trips.length)}</b><span>${tx`viagens · ${plural(state.moments.length, "momento", "momentos")}`}</span></div>
      <div class="kpi"><b>${span}</b><span>da primeira à última</span></div>
      <div class="kpi"><b>${Math.round(geo.length / L0.length * 100)}%</b><span>${tx`com GPS · +${fNum.format(est.length)} estimados`}</span></div>
      <div class="kpi"><b>${cities.size}</b><span>${tx`lugares em ${plural(ctr.length, "país", "países")}`}</span></div>
      <div class="kpi"><b>${fNum.format(Math.round(km))}</b><span>km entre fotos, em ordem</span></div>
      <div class="kpi"><b>${fNum.format(nCopies)}</b><span>${T("cópias repetidas")}${copyBytes ? " · " + fmtSize(copyBytes) : ""}</span></div>
    </div>
    <div class="charts">
      <div class="panel"><h3>Viagens</h3>${state.trips.length ? `<div class="triplist">${state.trips.slice().reverse().slice(0, 8).map(t => `<button type="button" data-trip="${t.i}"><b>${ic("route")}${esc(t.name)}</b><span>${esc(t.when)} · ${plural(t.ps.length, "item", "itens")} · ${T("toque para reproduzir")}</span></button>`).join("")}</div>` : '<p class="muted" style="margin:0">Nenhuma viagem encontrada. Viagens são dias seguidos com fotos longe do lugar onde você mais fotografa.</p>'}</div>
      <div class="panel"><h3>Lugares mais fotografados</h3><div class="hbars">${places.length ? bars(places, places[0][1]) : '<p class="muted">Nenhum item com local.</p>'}</div></div>
      <div class="panel"><h3>Países</h3><div class="hbars">${ctr.length ? bars(ctr.slice(0, 8), ctr[0][1]) : '<p class="muted">Nenhum item com local.</p>'}</div></div>
      <div class="panel"><h3>Hora do dia</h3><div class="cols">${byHour.map((c, h) => `<div class="${h === hh ? "hi" : ""}" style="height:${c / mh * 100}%" title="${h}h: ${c}"></div>`).join("")}</div>
        <div class="colx"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>23h</span></div>
        <p class="fact muted" style="margin:10px 0 0">Horário mais fotografado: <b>${hh}h às ${hh + 1}h</b>.</p></div>
      <div class="panel"><h3>Dia da semana</h3><div class="cols">${byWd.map((c, d) => `<div class="${c === mw ? "hi" : ""}" style="height:${c / mw * 100}%" title="${wd[d]}: ${c}"></div>`).join("")}</div>
        <div class="colx">${wd.map(d => `<span>${d}</span>`).join("")}</div></div>
      <div class="panel"><h3>Câmeras</h3><div class="hbars">${bars(cams, cams[0][1])}</div></div>
      <div class="panel"><h3>Dia mais movimentado</h3>${busyL.length ? `<p class="fact" style="margin:0 0 10px"><b>${cap(fLong.format(busyL[0].date))}</b><br><span class="muted">${plural(busy[1], "item", "itens")}${loc(busyL[0]) ? T(" em ") + esc(loc(busyL[0]).place.label) : ""}</span></p>
        <div class="grid" data-list="${busyL.map(p => p.id).join(",")}">${busyL.slice(0, 8).map(p => tileHTML(p, true)).join("")}</div>` : ""}</div>
      <div class="panel"><h3>Cópias repetidas</h3>${withCopies.length ? `<p class="muted" style="margin:0 0 10px;font-size:13px">${tx`${plural(withCopies.length, "item aparece", "itens aparecem")} em mais de um lugar e as cópias ocupam ${fmtSize(copyBytes)}. Nada é apagado.`}</p>
        <div class="duplist" data-list="${withCopies.map(p => p.id).join(",")}">${withCopies.slice(0, 5).map(p => `<div data-open="${p.id}" role="button" tabindex="0"><b>${esc(p.name)} · ×${p.copies.length + 1}</b>${[p, ...p.copies].map(c => `<code>${esc(c.path)}</code>`).join("")}</div>`).join("")}</div>
        ${withCopies.length > 5 ? `<p class="muted" style="font-size:13px;margin:8px 0 0">Use o filtro “Com cópias” para ver todos.</p>` : ""}` : '<p class="muted" style="margin:0">Nenhum arquivo repetido.</p>'}</div>
      <div class="panel"><h3>De onde veio a data</h3><div class="hbars">${bars(srcs, L0.length)}</div>
        <p class="muted" style="margin:10px 0 0;font-size:13px">Sem EXIF (prints, fotos do WhatsApp), a data sai do nome do arquivo ou da data de modificação. Para corrigir, use “Ajustar datas” na linha do tempo.</p></div>
    </div>`;
  balanceStats();
}
