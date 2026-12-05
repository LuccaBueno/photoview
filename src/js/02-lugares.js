/* PhotoView · Geografia: países, cidades e nome do lugar de cada foto */
/* ---------- geografia: países e cidades ---------- */
let DN = null;
const initDN = () => { try { DN = new Intl.DisplayNames([LOC()], { type: "region" }); } catch (e) { DN = null; } };
initDN();
/* nome da cidade no idioma atual: em inglês usa o nome original (Rome, Florence, Lisbon) */
const cityName = c => LANG === "en" && c[6] ? c[6] : c[0];
const ccName = cc => { if (!cc) return null; try { return DN ? DN.of(cc) : cc; } catch (e) { return cc; } };
let countries = [], landFC = null, CLBL = [];
const readJSON = id => { try { return JSON.parse(document.getElementById(id).textContent); } catch (e) { return null; } };
const NUM2A2 = readJSON("num-data") || {};
const CDB = readJSON("cities-data") || [];   // [nome, país, uf, população, lat, lon, nomeOriginal ou 0 = município do IBGE] em ordem de população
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

/* bairros, ilhas e distritos pequenos perto de uma cidade bem maior contam como essa cidade
   (ex.: Giudecca e Lido → Veneza). Pequeno = menos de 100 mil habitantes e no máximo 1/3 da cidade grande;
   perto = dentro do "raio urbano" da cidade grande, que cresce com a população (até 12 km).
   Cidades vizinhas grandes (Niterói, Guarulhos) e os municípios do Brasil (lista do IBGE) continuam com o próprio nome. */
const urbanR = pop => Math.min(12, 1.1 * Math.pow(pop / 1000, .4));
let PARENT = null;
function cityParents() {
  if (PARENT) return PARENT;
  PARENT = new Int32Array(CDB.length).fill(-1);
  for (let i = 0; i < CDB.length; i++) {
    const c = CDB[i], pop = c[3]; if (pop >= 1e5 || c[6] === 0) continue;
    const la = Math.floor(c[4]), lo = Math.floor(c[5]);
    let best = -1;
    for (let a = la - 1; a <= la + 1; a++) for (let b = lo - 1; b <= lo + 1; b++) {
      const arr = CGRID.get(a * 1000 + b); if (!arr) continue;
      for (const j of arr) {   /* a lista de cada quadrado está em ordem de população */
        const o = CDB[j]; if (o[3] < pop * 3) break;
        if ((best < 0 || o[3] > CDB[best][3]) && hav(c[4], c[5], o[4], o[5]) <= urbanR(o[3])) best = j;
      }
    }
    PARENT[i] = best;
  }
  /* cadeias (distrito → cidade média → metrópole): vai até a cidade principal */
  for (let i = 0; i < CDB.length; i++) { let p = PARENT[i], g = 0; while (p >= 0 && PARENT[p] >= 0 && g++ < 5) p = PARENT[p]; PARENT[i] = p; }
  return PARENT;
}
const CIDX = new Map(CDB.map((c, i) => [c, i]));
function mainCity(c) { const p = cityParents()[CIDX.get(c)]; return p >= 0 ? CDB[p] : c; }
function nearestCity(lat, lon) {
  const la = Math.floor(lat), lo = Math.floor(lon); let best = null, bs = -1, bd = 0, near = null, nd = 1e9, mun = null, md = 1e9;
  for (let a = la - 1; a <= la + 1; a++) for (let b = lo - 1; b <= lo + 1; b++) {
    const arr = CGRID.get(a * 1000 + b); if (!arr) continue;
    for (const i of arr) { const c = CDB[i], d = hav(lat, lon, c[4], c[5]); if (d < nd) { nd = d; near = c; }
      if (d < 25) { const s = c[3] / ((d + 1) * (d + 1));   /* população dividida pela distância ao quadrado: perto da sede de uma cidade, ela vence a metrópole vizinha */ if (s > bs) { bs = s; best = c; bd = d; }
        if (c[6] === 0 && d < md) { md = d; mun = c; } } }
  }
  /* no Brasil, a sede de município mais perto vence, a não ser que a cidade vizinha pese bem mais (3×):
     a Vila de Ilhabela fica em Ilhabela, e não em São Sebastião, do outro lado do canal */
  if (mun && best !== mun && bs <= 3 * mun[3] / ((md + 1) * (md + 1))) { best = mun; bd = md; }
  if (best) { const m = mainCity(best); return m === best ? { c: best, d: bd } : { c: m, d: hav(lat, lon, m[4], m[5]) }; }
  if (!near) return null;
  const m = mainCity(near); return { c: m, d: m === near ? nd : hav(lat, lon, m[4], m[5]) };
}
const placeCache = new Map();
function placeOf(lat, lon) {
  const key = lat.toFixed(3) + "," + lon.toFixed(3);
  if (placeCache.has(key)) return placeCache.get(key);
  const n = nearestCity(lat, lon);
  let cc = n && n.d < 150 ? n.c[1] : null;
  if (!cc && typeof d3 !== "undefined") for (const f of countries) if (d3.geoContains(f, [lon, lat])) { cc = f.a2; break; }
  const country = ccName(cc), uf = cc === "BR" && n ? n.c[2] || null : null;
  const tail = uf ? ", " + uf : country ? ", " + country : "";
  let city = null, label;
  if (n && n.d < 25) { city = cityName(n.c); label = city + tail; }
  else if (n && n.d < 70) label = tx`perto de ${cityName(n.c) + tail}`;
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
const camName = p => p.video && !p.model ? T("Vídeo (sem modelo)") : p.model ? (p.make && !p.model.toLowerCase().startsWith(p.make.toLowerCase().split(" ")[0]) ? `${p.make} ${p.model}` : p.model) : T("Desconhecida");
