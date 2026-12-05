/* PhotoView · Fotos de exemplo desenhadas no navegador */
/* ---------- fotos de exemplo ---------- */
const SAMPLE_CITIES = { "Pindamonhangaba": [-22.9246, -45.4613, "cidade"], "Taubaté": [-23.0264, -45.5553, "cidade"], "Campos do Jordão": [-22.7396, -45.5912, "serra"],
  "Ubatuba": [-23.4336, -45.0838, "mar"], "Paraty": [-23.2178, -44.7131, "mar"], "São Luiz do Paraitinga": [-23.2219, -45.3103, "campo"], "Rio de Janeiro": [-22.9068, -43.1729, "mar"],
  "Foz do Iguaçu": [-25.5163, -54.5854, "campo"], "Buenos Aires": [-34.6037, -58.3816, "cidade"], "Florianópolis": [-27.5954, -48.548, "mar"], "São Paulo": [-23.5505, -46.6333, "cidade"],
  "Lisboa": [38.7223, -9.1393, "cidade"], "Porto": [41.1579, -8.6291, "cidade"], "Ilhabela": [-23.7781, -45.3581, "mar"], "Roma": [41.8902, 12.4922, "cidade"], "Florença": [43.7696, 11.2558, "cidade"], "Veneza": [45.4371, 12.3326, "mar"] };
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
function drawScene(type, hour, seed, W, H, fx) {
  const R = rng(seed), cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  const night = hour < 6 || hour >= 19, gold = (hour >= 17 && hour < 19) || (hour >= 6 && hour < 8);
  const sky = g.createLinearGradient(0, 0, 0, H * .7);
  if (night) { sky.addColorStop(0, "#0b1430"); sky.addColorStop(1, "#2a2f5a"); }
  else if (gold) { sky.addColorStop(0, "#5b7cc4"); sky.addColorStop(.6, "#f2a46b"); sky.addColorStop(1, "#f7d29a"); }
  else { sky.addColorStop(0, "#3f86d6"); sky.addColorStop(1, "#bfe0f6"); }
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  if (type === "tela") {
    g.fillStyle = "#f4f6fa"; g.fillRect(W * .3, 0, W * .4, H);
    for (let i = 0; i < 9; i++) { g.fillStyle = i % 3 ? "#dfe5ee" : "#4f86d9"; g.fillRect(W * .33, 20 + i * 50, W * (.18 + R() * .16), 30); }
    return new Promise(res => cv.toBlob(b => res(URL.createObjectURL(b)), "image/jpeg", .82));
  }
  g.fillStyle = night ? "#f3f1e2" : gold ? "#ffd27a" : "#fff7d6";
  g.beginPath(); g.arc(W * (.2 + R() * .6), H * (gold ? .5 : .18 + R() * .1), night ? 22 : 34, 0, 7); g.fill();
  if (night) for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${.3 + R() * .6})`; g.fillRect(R() * W, R() * H * .6, 2, 2); }
  else for (let i = 0; i < 4; i++) { g.fillStyle = "rgba(255,255,255,.75)"; const cx = R() * W, cy = H * (.1 + R() * .25);
    for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(cx + k * 26, cy + (k % 2) * 6, 34, 16, 0, 0, 7); g.fill(); } }
  if (type === "mar") {
    const hz = H * .58, sea = g.createLinearGradient(0, hz, 0, H);
    sea.addColorStop(0, night ? "#1a2550" : gold ? "#c98a6e" : "#2a78b8"); sea.addColorStop(1, night ? "#0d1430" : "#1d5d94");
    g.fillStyle = sea; g.fillRect(0, hz, W, H - hz);
    g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 2;
    for (let i = 0; i < 18; i++) { const y = hz + 8 + R() * (H * .25), x = R() * W; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 + R() * 50, y); g.stroke(); }
    g.fillStyle = night ? "rgba(10,14,30,.9)" : "#3d6b3a"; g.beginPath(); g.moveTo(0, hz); g.quadraticCurveTo(W * .15, hz - 70 - R() * 50, W * .35, hz); g.fill();
    g.fillStyle = night ? "#2b2a3a" : "#e9d3a3"; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * .86); g.quadraticCurveTo(W * .5, H * .78, W, H * .9); g.lineTo(W, H); g.fill();
  } else if (type === "serra") {
    (night ? ["#1c2440", "#151b33", "#0e1326"] : ["#7e9cb8", "#4f7a5a", "#2f5a3c"]).forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, H);
      g.lineTo(0, H * (.45 + i * .1)); for (let x = 0; x <= W; x += W / 8) g.lineTo(x, H * (.38 + i * .12) + (R() - .5) * 70); g.lineTo(W, H); g.fill(); });
    for (let i = 0; i < 9; i++) { const x = R() * W, base = H * (.8 + R() * .15), h = 70 + R() * 70;
      g.fillStyle = night ? "#05070f" : "#1f3a28"; g.fillRect(x - 2, base - h, 4, h);
      for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(x, base - h + k * 9, 30 - k * 6, 8, 0, 0, 7); g.fill(); } }
  } else if (type === "cidade") {
    let x = 0; while (x < W) { const bw = 40 + R() * 70, bh = H * (.25 + R() * .45);
      g.fillStyle = night ? "#141a30" : ["#8e9bb0", "#a7b2c2", "#6f7d96", "#c4b8a6"][Math.floor(R() * 4)];
      g.fillRect(x, H - bh, bw - 4, bh);
      for (let wy = H - bh + 10; wy < H - 14; wy += 16) for (let wx = x + 6; wx < x + bw - 12; wx += 12)
        if (R() > (night ? .55 : .3)) { g.fillStyle = night ? "#ffd773" : "rgba(30,50,80,.45)"; g.fillRect(wx, wy, 6, 8); }
      x += bw; }
  } else {
    (night ? ["#1a2a24", "#0f1a16"] : ["#8fbf5a", "#5d9a3f"]).forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 20) g.lineTo(x, H * (.6 + i * .12) + Math.sin(x / 90 + seed + i) * 26); g.lineTo(W, H); g.fill(); });
  }
  const img = g.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (R() - .5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  /* efeitos para a aba Revisar: foto da mesma sequência (um pouco deslocada), borrada ou escura */
  if (fx) {
    const c2 = document.createElement("canvas"); c2.width = W; c2.height = H; const g2 = c2.getContext("2d");
    if (fx.blur) g2.filter = `blur(${fx.blur}px)`;
    g2.drawImage(cv, fx.shift || 0, 0); if (fx.shift) g2.drawImage(cv, 0, 0, fx.shift, H, 0, 0, fx.shift, H);
    g2.filter = "none";
    if (fx.dark) { g2.fillStyle = "rgba(4,6,10,.9)"; g2.fillRect(0, 0, W, H); }
    return new Promise(res => c2.toBlob(b => res(URL.createObjectURL(b)), "image/jpeg", .82));
  }
  return new Promise(res => cv.toBlob(b => res(URL.createObjectURL(b)), "image/jpeg", .82));
}
async function loadSamples() {
  const EV = [["2019-02-16", "Ubatuba", 6], ["2019-07-13", "Campos do Jordão", 7], ["2019-11-07", "Pindamonhangaba", 3], ["2020-01-04", "Paraty", 6], ["2020-01-05", "Paraty", 4],
    ["2020-08-22", "São Luiz do Paraitinga", 4], ["2021-04-03", "Taubaté", 3], ["2021-11-10", "Pindamonhangaba", 4], ["2022-01-15", "Rio de Janeiro", 7], ["2022-01-15", null, 2],
    ["2022-07-09", "Foz do Iguaçu", 6], ["2022-07-11", "Buenos Aires", 5], ["2022-07-12", "Buenos Aires", 4], ["2023-02-18", "Florianópolis", 6], ["2023-02-18", null, 2],
    ["2023-05-20", "Pindamonhangaba", 3], ["2023-11-07", "São Paulo", 4], ["2024-03-02", "Taubaté", 4], ["2024-08-10", "Pindamonhangaba", 3], ["2024-12-21", "Ubatuba", 5],
    ["2025-06-14", "Campos do Jordão", 5], ["2025-09-20", "Lisboa", 6], ["2025-09-21", "Lisboa", 4], ["2025-09-23", "Porto", 5], ["2025-10-18", "Pindamonhangaba", 3],
    ["2026-01-04", "Roma", 8], ["2026-01-05", "Roma", 6], ["2026-01-07", "Florença", 6], ["2026-01-09", "Veneza", 7], ["2026-01-09", null, 2],
    ["2026-04-05", "Pindamonhangaba", 4], ["2026-10-10", "Ilhabela", 4], ["2020-05-09", null, 2], ["2021-09-18", null, 2], ["2025-01-25", null, 1]];
  const R = rng(42), list = [];
  for (const [ds, place, n] of EV) {
    const city = place && SAMPLE_CITIES[place], [y, m, d] = ds.split("-").map(Number);
    let hour = 9 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      hour = Math.min(21, hour + Math.floor(R() * 2)); const min = Math.floor(R() * 60);
      const date = new Date(y, m - 1, d, hour, min, Math.floor(R() * 60));
      const cam = y < 2022 ? ["Motorola", "moto g(8)"] : y < 2025 ? ["Samsung", "Galaxy A52"] : ["Samsung", "Galaxy M54 5G"];
      const stampN = `${ds.replace(/-/g, "")}_${String(hour).padStart(2, "0")}${String(min).padStart(2, "0")}${String(i).padStart(2, "0")}`;
      const name = city ? `${stampN}.jpg` : `Screenshot_${stampN}.jpg`;
      const p = { id: state.nextId++, name, path: (city ? "Celular/DCIM/Camera/" : "Celular/Pictures/Screenshots/") + name,
        size: 2100000 + Math.floor(R() * 2600000), date, origDate: date, exifDate: !!city,
        dateSource: city ? "EXIF da câmera" : "nome do arquivo", make: city ? cam[0] : null, model: city ? cam[1] : null, w: city ? 4000 : 1080, h: city ? 3000 : 2400,
        exp: city ? { t: 1 / (60 + Math.floor(R() * 900)), f: [1.8, 2.2, 2.8][Math.floor(R() * 3)], iso: [50, 100, 200, 400][Math.floor(R() * 4)], fl: 4.7 } : {},
        sample: true, type: city ? city[2] : "tela", hour, seed: Math.floor(R() * 1e6), viewable: true };
      if (city) { p.lat = city[0] + (R() - .5) * .03; p.lon = city[1] + (R() - .5) * .03; p.place = placeOf(p.lat, p.lon); }
      list.push(p);
    }
  }
  for (const k of [2, 9, 30, 31, 55]) { const o = list[k]; if (o) list.push({ ...o, id: state.nextId++, path: `HD Backup/${o.date.getFullYear()}/${o.name}`, copyOf: o }); }
  /* para a aba Revisar: uma sequência de fotos quase iguais em Lisboa, uma foto tremida em Porto e uma escura em Roma */
  const at = (y, m, d) => list.find(p => p.lat != null && !p.copyOf && p.date.getFullYear() === y && p.date.getMonth() === m - 1 && p.date.getDate() === d);
  const seq = at(2025, 9, 20);
  if (seq) for (const k of [1, 2]) list.push({ ...seq, id: state.nextId++, name: seq.name.replace(".jpg", `_${k}.jpg`), path: seq.path.replace(".jpg", `_${k}.jpg`),
    date: new Date(+seq.date + k * 2000), origDate: new Date(+seq.date + k * 2000), size: seq.size + k * 1311, fx: { shift: k * 3, blur: k === 2 ? 2.5 : 0 } });
  const tremida = at(2025, 9, 23), escura = at(2026, 1, 5);
  if (tremida) tremida.fx = { blur: 7 };
  if (escura) escura.fx = { dark: true };
  for (const p of list) { state.photos.push(p); state.byId.set(p.id, p); }
  derive(); renderAll();
  for (const p of list) {
    if (p.copyOf || !state.sample) continue;
    p.thumb = await drawScene(p.type, p.hour, p.seed, p.type === "tela" ? 360 : 640, p.type === "tela" ? 640 : 480, p.fx); p.full = p.thumb; updateThumb(p);
  }
  for (const p of list) if (p.copyOf) { p.thumb = p.copyOf.thumb; p.full = p.copyOf.full; }
  if (state.view === "viagem") Trip.show(Trip.i, true);
}
