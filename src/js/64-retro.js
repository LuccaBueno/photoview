/* PhotoView · Retrospectiva do ano
   Uma página com números, lugares, viagens e as melhores fotos de um ano, e um pôster em PNG
   desenhado num canvas (tudo no navegador; nada é enviado). */
const Retro = {
  year: null, data: null,
  years() { return [...new Set(state.V.map(p => p.date.getFullYear()))].sort((a, b) => b - a); },
  open(y) {
    const ys = this.years();
    if (!ys.length) { toast("Não há fotos para montar a retrospectiva."); return; }
    this.year = ys.includes(+y) ? +y : ys.includes(this.year) ? this.year : ys[0];
    $("#rtYear").innerHTML = ys.map(v => `<option value="${v}">${v}</option>`).join("");
    $("#rtYear").value = this.year;
    $("#retro").hidden = false; document.body.style.overflow = "hidden";
    this.render(); $("#rtClose").focus();
  },
  close() { if ($("#retro").hidden) return; $("#retro").hidden = true; document.body.style.overflow = ""; },
  /* números do ano e as melhores fotos (favoritas primeiro, depois a mais nítida de cada momento) */
  async compute(y) {
    const ps = state.V.filter(p => p.date.getFullYear() === y);
    const photos = ps.filter(p => !p.video), geo = ps.filter(p => p.lat != null), all = ps.map(loc).filter(Boolean);
    let km = 0; for (let i = 1; i < geo.length; i++) km += hav(geo[i - 1].lat, geo[i - 1].lon, geo[i].lat, geo[i].lon);
    const places = d3.rollups(all, v => v.length, placeName).sort((a, b) => b[1] - a[1]);
    const countries = d3.rollups(all, v => v.length, l => l.place.country).filter(x => x[0]).sort((a, b) => b[1] - a[1]);
    const trips = state.trips.filter(t => t.a.getFullYear() === y || t.b.getFullYear() === y);
    const months = d3.range(12).map(m => ps.filter(p => p.date.getMonth() === m).length);
    const days = new Set(ps.map(p => dayKey(p.date))).size;
    /* candidatas: fotos de câmera (sem prints); a nota de qualidade sai das miniaturas */
    const cand = pickEven(photos.filter(p => !isScreenshot(p) && (p.thumb || p.file || p.fh || p.sample)), 240);
    for (const p of cand) if (!p.q) { try { if (!p.thumb) await loadThumb(p); if (p.thumb) { p.q = await analyzeThumb(p); Idx.put(p); } } catch (e) {} }
    const tripIds = new Set(trips.flatMap(t => t.ps.map(p => p.id)));
    const score = p => (Lib.isFav(p) ? 2 : 0) + qScore(p) + (tripIds.has(p.id) ? .3 : 0) + (p.q && p.q.b >= 40 && p.q.s >= RV.BLUR ? .2 : -1);
    const ok = cand.filter(p => p.thumb), best = [], used = new Set(), moms = new Set();
    for (const p of ok.filter(p => Lib.isFav(p)).sort((a, b) => score(b) - score(a))) { if (best.length >= 9) break; best.push(p); used.add(p.id); moms.add(p.mom); }
    const byMom = d3.groups(ok.filter(p => !used.has(p.id)), p => p.mom).sort((a, b) => b[1].length - a[1].length);
    for (const [m, list] of byMom) { if (best.length >= 9) break; if (moms.has(m)) continue; const b = list.reduce((a, c) => score(c) > score(a) ? c : a); best.push(b); used.add(b.id); moms.add(m); }
    for (const p of ok.filter(p => !used.has(p.id)).sort((a, b) => score(b) - score(a))) { if (best.length >= 9) break; best.push(p); used.add(p.id); }
    best.sort((a, b) => score(b) - score(a));
    const hero = best[0] || null; best.sort((a, b) => a.date - b.date);
    return { y, ps, n: ps.length, people: People.top(ps, 6), nPhotos: photos.length, nVideos: ps.length - photos.length, days, km: Math.round(km), places, countries, trips, months, best, hero,
      first: ps[0] && ps[0].date, last: ps[ps.length - 1] && ps[ps.length - 1].date };
  },
  async render() {
    const y = this.year, el = $("#rtPage");
    el.innerHTML = `<div class="empty"><span class="ei">${ic("sparkles")}</span><b>${tx`Montando a retrospectiva de ${y}…`}</b><p>Escolhendo as melhores fotos pelas miniaturas.</p></div>`;
    const d = await this.compute(y);
    if (this.year !== y || $("#retro").hidden) return;
    this.data = d;
    const kpi = (v, t) => `<div class="kpi"><b>${v}</b><span>${t}</span></div>`;
    const maxM = Math.max(1, ...d.months), topM = d.months.indexOf(Math.max(...d.months));
    const filt = filterCount() ? `<p class="note rtnote">${ic("filter")}Com os filtros ligados: só as fotos mostradas entram na retrospectiva.</p>` : "";
    el.innerHTML = `<header class="rthero">${d.hero ? `<img src="${d.hero.thumb}" alt="">` : ""}<div class="rtht">
        <span class="eyebrow">Retrospectiva</span><h2 id="rtTitle">${y}</h2>
        <p>${tx`${plural(d.n, "item", "itens")} em ${plural(d.days, "dia", "dias")}`}${d.places.length ? tx`, em ${plural(d.places.length, "lugar", "lugares")}` : ""}${d.trips.length ? tx` e ${plural(d.trips.length, "viagem", "viagens")}` : ""}.</p></div></header>
      ${filt}
      <div class="kpis rtkpis">${kpi(fNum.format(d.nPhotos), d.nPhotos === 1 ? "foto" : "fotos")}${kpi(fNum.format(d.nVideos), d.nVideos === 1 ? "vídeo" : "vídeos")}${kpi(fNum.format(d.days), "dias com fotos")}
        ${kpi(fNum.format(d.places.length), d.places.length === 1 ? "lugar" : "lugares")}${kpi(fNum.format(d.countries.length), d.countries.length === 1 ? "país" : "países")}${kpi(fNum.format(d.km), "km entre as fotos")}</div>
      <section class="rtsec"><h3>Melhores fotos</h3>${d.best.length ? `<div class="rtbest" data-list="${d.best.map(p => p.id).join(",")}">${d.best.map(p => tileHTML(p)).join("")}</div>` : '<p class="muted">Sem fotos para escolher neste ano.</p>'}</section>
      ${d.people.length ? `<section class="rtsec" id="rtPeople"><h3>${T("Pessoas que mais apareceram")}</h3><div class="rtppl">${d.people.map(({ x, c }) =>
        `<article class="pcard"><button class="pface" type="button" data-ppl-open="${esc(x.id)}" aria-label="${esc(tx`Ver as fotos de ${x.name || T("pessoa sem nome")}`)}">${avatarHTML(x.cover)}</button><div class="pmeta"><b>${x.name ? esc(x.name) : `<span class="muted">${T("Sem nome")}</span>`}</b><span>${plural(c, "foto", "fotos")}</span></div></article>`).join("")}</div></section>` : ""}
      <div class="rtcols">
        <section class="rtsec panel"><h3>Lugares</h3><div class="hbars">${d.places.length ? d.places.slice(0, 6).map(([n, c]) => `<div class="hrow"><span class="lab">${esc(n)}</span><span class="val">${fNum.format(c)}</span><div class="track"><i style="width:${c / d.places[0][1] * 100}%"></i></div></div>`).join("") : '<p class="muted">Nenhuma foto com local.</p>'}</div></section>
        <section class="rtsec panel"><h3>Viagens</h3>${d.trips.length ? `<div class="triplist">${d.trips.slice().reverse().map(t => `<button type="button" data-trip="${t.i}"><b>${ic("route")}${esc(t.name)}</b><span>${esc(t.when)} · ${plural(t.ps.length, "item", "itens")} · ${T("toque para reproduzir")}</span></button>`).join("")}</div>` : '<p class="muted">Nenhuma viagem neste ano.</p>'}</section>
        <section class="rtsec panel"><h3>Fotos por mês</h3><div class="cols">${d.months.map((c, m) => `<div class="${m === topM && c ? "hi" : ""}" style="height:${c / maxM * 100}%" title="${cap(fMonthOnly.format(new Date(y, m, 1)))}: ${c}"></div>`).join("")}</div>
          <div class="colx">${MES.map(m => `<span>${m[0].toUpperCase()}</span>`).join("")}</div>
          ${d.months[topM] ? `<p class="fact muted" style="margin:10px 0 0">Mês com mais fotos: <b>${esc(fMonthOnly.format(new Date(y, topM, 1)))}</b> (${fNum.format(d.months[topM])}).</p>` : ""}</section>
      </div>
      <p class="note rtfoot">${ic("shield-check")}Feita no seu computador com as suas fotos. Nada foi enviado.</p>`;
    balanceGrid($(".rtkpis", el), innerWidth < 600 ? 96 : 140);
    observeThumbs(el);
  },
  /* pôster em PNG (1080 px de largura), desenhado no canvas com as mesmas informações */
  async png() {
    const d = this.data; if (!d) return;
    const btn = $("#rtPng"); btn.disabled = true;
    try {
      await document.fonts.ready;
      const W = 1080, P = 64, F = '"Hanken Grotesk",system-ui,sans-serif';
      const imgs = await Promise.all(d.best.map(async p => { try { return await createImageBitmap(p.tb || await (await fetch(p.thumb)).blob()); } catch (e) { return null; } }));
      const nb = imgs.length, cols = 3, cell = (W - 2 * P - (cols - 1) * 12) / cols, gridH = nb ? Math.ceil(nb / cols) * (cell + 12) : 0;
      const places = d.places.slice(0, 5), trips = d.trips.slice().reverse().slice(0, 4);
      /* pessoas que mais apareceram: fotos redondas lado a lado */
      const ppl = d.people.slice(0, 5), pims = await Promise.all(ppl.map(async o => { try { return o.x.cover.f.c ? await createImageBitmap(o.x.cover.f.c) : null; } catch (e) { return null; } }));
      const pplH = ppl.length ? 260 : 0;
      const H = 470 + 300 + 70 + gridH + pplH + 70 + Math.max(places.length * 54, trips.length * 62, 60) + 140;
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d");
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#0d1b33"); bg.addColorStop(.5, "#101521"); bg.addColorStop(1, "#0b0d12");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
      const cover = (im, x, y, w, h, r) => { g.save(); rr(x, y, w, h, r); g.clip(); const k = Math.max(w / im.width, h / im.height); g.drawImage(im, x + (w - im.width * k) / 2, y + (h - im.height * k) / 2, im.width * k, im.height * k); g.restore(); };
      /* topo com a melhor foto */
      const heroIm = d.hero ? imgs[d.best.indexOf(d.hero)] : null;
      if (heroIm) { cover(heroIm, 0, 0, W, 470, 0); const sh = g.createLinearGradient(0, 120, 0, 470); sh.addColorStop(0, "rgba(13,27,51,0)"); sh.addColorStop(1, "rgba(13,27,51,1)"); g.fillStyle = sh; g.fillRect(0, 0, W, 470); }
      g.fillStyle = "#ff9a5c"; g.font = `600 26px ${F}`; g.fillText(T("RETROSPECTIVA"), P, 300);
      g.fillStyle = "#fff"; g.font = `700 120px ${F}`; g.fillText(String(d.y), P - 4, 410);
      g.fillStyle = "#c6cedb"; g.font = `500 28px ${F}`;
      g.fillText(tx`${plural(d.n, "item", "itens")} em ${plural(d.days, "dia", "dias")}` + (d.trips.length ? " · " + plural(d.trips.length, "viagem", "viagens") : ""), P, 455);
      /* números */
      const ks = [[fNum.format(d.nPhotos), "fotos"], [fNum.format(d.nVideos), "vídeos"], [fNum.format(d.days), "dias com fotos"], [fNum.format(d.places.length), "lugares"], [fNum.format(d.countries.length), "países"], [fNum.format(d.km), "km entre as fotos"]];
      const kw = (W - 2 * P - 2 * 16) / 3; let y = 510;
      ks.forEach(([v, t], i) => { const x = P + (i % 3) * (kw + 16), yy = y + Math.floor(i / 3) * 132; g.fillStyle = "rgba(255,255,255,.06)"; rr(x, yy, kw, 116, 20); g.fill();
        g.fillStyle = "#fff"; g.font = `600 46px ${F}`; g.fillText(v, x + 24, yy + 62); g.fillStyle = "#a4acba"; g.font = `500 22px ${F}`; g.fillText(T(t), x + 24, yy + 96); });
      y += 300;
      /* melhores fotos */
      g.fillStyle = "#fff"; g.font = `600 32px ${F}`; g.fillText(T("Melhores fotos"), P, y + 30); y += 60;
      imgs.forEach((im, i) => { const x = P + (i % cols) * (cell + 12), yy = y + Math.floor(i / cols) * (cell + 12); if (im) cover(im, x, yy, cell, cell, 16); else { g.fillStyle = "#1c2129"; rr(x, yy, cell, cell, 16); g.fill(); } });
      y += gridH + 30;
      if (ppl.length) {
        g.fillStyle = "#fff"; g.font = `600 32px ${F}`; g.fillText(T("Pessoas que mais apareceram"), P, y + 30);
        const cw2 = (W - 2 * P) / 5, R = 64;
        ppl.forEach((o, i) => { const cx = P + cw2 * i + cw2 / 2, cy = y + 70 + R, im = pims[i];
          g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip();
          if (im) g.drawImage(im, cx - R, cy - R, 2 * R, 2 * R); else { g.fillStyle = "#1c2129"; g.fillRect(cx - R, cy - R, 2 * R, 2 * R); }
          g.restore(); g.textAlign = "center";
          const nm = o.x.name || T("Sem nome"); g.fillStyle = "#e8ebf1"; g.font = `600 24px ${F}`; g.fillText(nm.length > 14 ? nm.slice(0, 13) + "…" : nm, cx, cy + R + 36);
          g.fillStyle = "#a4acba"; g.font = `500 20px ${F}`; g.fillText(plural(o.c, "foto", "fotos"), cx, cy + R + 64); g.textAlign = "left"; });
        pims.forEach(im => im && im.close && im.close());
        y += pplH;
      }
      /* lugares e viagens lado a lado */
      const cw = (W - 2 * P - 32) / 2;
      g.fillStyle = "#fff"; g.font = `600 32px ${F}`; g.fillText(T("Lugares"), P, y + 30); g.fillText(T("Viagens"), P + cw + 32, y + 30);
      let yl = y + 70;
      places.forEach(([n, c]) => { g.fillStyle = "#e8ebf1"; g.font = `500 24px ${F}`; g.fillText(n.length > 24 ? n.slice(0, 23) + "…" : n, P, yl); g.fillStyle = "#a4acba"; g.textAlign = "right"; g.fillText(fNum.format(c), P + cw, yl); g.textAlign = "left";
        g.fillStyle = "rgba(255,255,255,.1)"; rr(P, yl + 12, cw, 8, 4); g.fill(); g.fillStyle = "#6aa5ff"; rr(P, yl + 12, Math.max(8, cw * c / places[0][1]), 8, 4); g.fill(); yl += 54; });
      if (!places.length) { g.fillStyle = "#a4acba"; g.font = `500 24px ${F}`; g.fillText(T("Nenhuma foto com local"), P, yl); }
      let yt = y + 70; const xt = P + cw + 32;
      trips.forEach(t => { g.fillStyle = "#ff9a5c"; g.beginPath(); g.arc(xt + 8, yt - 8, 7, 0, 7); g.fill(); g.fillStyle = "#e8ebf1"; g.font = `600 24px ${F}`; g.fillText(t.name.length > 22 ? t.name.slice(0, 21) + "…" : t.name, xt + 26, yt);
        g.fillStyle = "#a4acba"; g.font = `500 20px ${F}`; g.fillText(`${t.when} · ${plural(t.ps.length, "item", "itens")}`, xt + 26, yt + 28); yt += 62; });
      if (!trips.length) { g.fillStyle = "#a4acba"; g.font = `500 24px ${F}`; g.fillText(T("Nenhuma viagem"), xt, yt); }
      /* rodapé */
      g.fillStyle = "#78808f"; g.font = `500 22px ${F}`; g.fillText(T("Feita com o PhotoView, no meu computador"), P, H - 56);
      imgs.forEach(im => im && im.close && im.close());
      const blob = await new Promise(r => cv.toBlob(r, "image/png"));
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `photoview-retrospectiva-${d.y}.png`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(tx`Imagem da retrospectiva de ${d.y} salva na pasta de downloads.`);
    } catch (e) { console.warn(e); toast(T("Não foi possível criar a imagem.")); }
    finally { btn.disabled = false; }
  }
};
