/* PhotoView · Geografia: países, cidades e nome do lugar de cada foto */
/* ---------- geografia: países e cidades ---------- */
const DN = (() => { try { return new Intl.DisplayNames(["pt-BR"], { type: "region" }); } catch (e) { return null; } })();
const ccName = cc => { if (!cc) return null; try { return DN ? DN.of(cc) : cc; } catch (e) { return cc; } };
const UF = { "01": "AC", "02": "AL", "03": "AP", "04": "AM", "05": "BA", "06": "CE", "07": "DF", "08": "ES", "11": "MS", "13": "MA", "14": "MT", "15": "MG", "16": "PA", "17": "PB", "18": "PR", "20": "PI", "21": "RJ", "22": "RN", "23": "RS", "24": "RO", "25": "RR", "26": "SC", "27": "SP", "28": "SE", "29": "GO", "30": "PE", "31": "TO" };
let countries = [], landFC = null, CLBL = [];
const readJSON = id => { try { return JSON.parse(document.getElementById(id).textContent); } catch (e) { return null; } };
const NUM2A2 = readJSON("num-data") || {};
const CDB = readJSON("cities-data") || [];   // [nome, país, uf, população, lat, lon, nomeOriginal?] em ordem de população
const CGRID = new Map();
CDB.forEach((c, i) => { const k = Math.floor(c[4]) * 1000 + Math.floor(c[5]); let a = CGRID.get(k); if (!a) CGRID.set(k, a = []); a.push(i); });
try {
  const world = readJSON("world-data");
  countries = topojson.feature(world, world.objects.countries).features.filter(f => f.id !== "010");
  for (const f of countries) { f.a2 = NUM2A2[f.id] || null; f.pt = ccName(f.a2) || f.properties.name; }
  landFC = { type: "FeatureCollection", features: countries };
  CLBL = countries.map(f => {
    const polys = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates.map(c => ({ type: "Polygon", coordinates: c })) : [f.geometry];
    let big = polys[0], ba = 0; for (const p of polys) { const a = d3.geoArea(p); if (a > ba) { ba = a; big = p; } }
    const [lon, lat] = d3.geoCentroid(big), b = d3.geoBounds(big);
    return { name: f.pt, lat, lon, b };
  }).filter(c => c.name && isFinite(c.lat));
} catch (e) { console.warn("Mapa simples indisponível", e); }

function nearestCity(lat, lon) {
  const la = Math.floor(lat), lo = Math.floor(lon); let best = null, bs = -1, bd = 0, near = null, nd = 1e9;
  for (let a = la - 1; a <= la + 1; a++) for (let b = lo - 1; b <= lo + 1; b++) {
    const arr = CGRID.get(a * 1000 + b); if (!arr) continue;
    for (const i of arr) { const c = CDB[i], d = hav(lat, lon, c[4], c[5]); if (d < nd) { nd = d; near = c; }
      if (d < 25) { const s = c[3] / ((d + 2) * (d + 2)); if (s > bs) { bs = s; best = c; bd = d; } } }
  }
  if (best) return { c: best, d: bd };
  return near ? { c: near, d: nd } : null;
}
const placeCache = new Map();
function placeOf(lat, lon) {
  const key = lat.toFixed(3) + "," + lon.toFixed(3);
  if (placeCache.has(key)) return placeCache.get(key);
  const n = nearestCity(lat, lon);
  let cc = n && n.d < 150 ? n.c[1] : null;
  if (!cc && typeof d3 !== "undefined") for (const f of countries) if (d3.geoContains(f, [lon, lat])) { cc = f.a2; break; }
  const country = ccName(cc), uf = cc === "BR" && n ? UF[n.c[2]] : null;
  const tail = uf ? ", " + uf : country ? ", " + country : "";
  let city = null, label;
  if (n && n.d < 25) { city = n.c[0]; label = city + tail; }
  else if (n && n.d < 70) label = "perto de " + n.c[0] + tail;
  else label = country || `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
  const r = { label, city, country, cc, uf, clat: n ? n.c[4] : lat, clon: n ? n.c[5] : lon };
  placeCache.set(key, r); return r;
}
function loc(p) {
  if (p.lat != null) return { lat: p.lat, lon: p.lon, place: p.place, est: false };
  if (p.est) return { lat: p.est.lat, lon: p.est.lon, place: p.est.place, est: true };
  return null;
}
const placeName = l => l ? (l.place.city || l.place.label) : null;
const camName = p => p.video && !p.model ? "Vídeo (sem modelo)" : p.model ? (p.make && !p.model.toLowerCase().startsWith(p.make.toLowerCase().split(" ")[0]) ? `${p.make} ${p.model}` : p.model) : "Desconhecida";
