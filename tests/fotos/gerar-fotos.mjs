// Gera as fotos de teste (JPEG com EXIF, vídeos .MOV mínimos e arquivos .json do Google Takeout).
// Uso: node fotos/gerar-fotos.mjs   (o Playwright roda sozinho antes dos testes)
// Saída: tests/.fotos/ (fora do git). Nada aqui é foto real: tudo é desenhado pelo script.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const jpeg = require("jpeg-js");
const piexif = require("piexifjs");
const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const SAIDA = path.resolve(AQUI, "..", ".fotos");

/* ---------- desenho ---------- */
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
function cena(seed, { w = 640, h = 480, shift = 0, blur = 0, dark = 1, noise = 10 } = {}) {
  const R = rng(seed), px = new Uint8Array(w * h * 4);
  const sky = [60 + R() * 60, 120 + R() * 60, 200 + R() * 50], ground = [40 + R() * 80, 110 + R() * 70, 40 + R() * 40];
  const hz = h * (.5 + R() * .2), sun = [w * (.2 + R() * .6), h * (.15 + R() * .15), 30 + R() * 20];
  const boxes = Array.from({ length: 7 }, () => [R() * w, hz - R() * h * .35, 30 + R() * 90, h, [R() * 255, R() * 255, R() * 255]]);
  for (let y = 0; y < h; y++) for (let x0 = 0; x0 < w; x0++) {
    const x = x0 - shift; let c;
    if (y < hz) { const t = y / hz; c = sky.map((v, i) => v + (255 - v) * t * .6); } else c = ground.map(v => v * (1 - (y - hz) / h * .5));
    if ((x - sun[0]) ** 2 + (y - sun[1]) ** 2 < sun[2] ** 2) c = [255, 240, 190];
    for (const [bx, by, bw, , bc] of boxes) if (x >= bx && x < bx + bw && y >= by && y < hz + 20) { c = bc; if (((x - bx) % 16 < 6) && ((y - by) % 18 < 8)) c = c.map(v => v * .55); }
    const i = (y * w + x0) * 4;
    for (let k = 0; k < 3; k++) px[i + k] = Math.max(0, Math.min(255, c[k] * dark + (R() - .5) * noise));
    px[i + 3] = 255;
  }
  for (let r = 0; r < blur; r++) caixa(px, w, h, 4);
  return { data: px, width: w, height: h };
}
/* desfoque de caixa (horizontal + vertical) */
function caixa(px, w, h, r) {
  const tmp = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) {
    let s = 0, n = 0; for (let d = -r; d <= r; d++) { const xx = x + d; if (xx >= 0 && xx < w) { s += px[(y * w + xx) * 4 + k]; n++; } } tmp[(y * w + x) * 4 + k] = s / n; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) {
    let s = 0, n = 0; for (let d = -r; d <= r; d++) { const yy = y + d; if (yy >= 0 && yy < h) { s += tmp[(yy * w + x) * 4 + k]; n++; } } px[(y * w + x) * 4 + k] = s / n; }
}

/* "rostos" para os testes de Pessoas: não dá para desenhar rostos reais por script, então cada pessoa é um
   quadrado de uma cor (com olhos e boca, para ficar nítido). O detector de teste (specs/rostos-falso.mjs)
   acha esses quadrados e dá a mesma assinatura para a mesma cor. */
export const CORES_ROSTO = [[220, 40, 40], [40, 190, 70], [40, 90, 225], [235, 200, 30]];   // Ana, João, Bia, Duda
function rostos(seed, lista, w = 640, h = 480) {
  const R = rng(seed), px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = 110 + 40 * (y / h) + (R() - .5) * 14, i = (y * w + x) * 4;
    px[i] = v; px[i + 1] = v + 4; px[i + 2] = v + 10; px[i + 3] = 255;
  }
  for (const { cor, x, y, s, blur } of lista) {
    const c = CORES_ROSTO[cor];
    for (let yy = y; yy < y + s; yy++) for (let xx = x; xx < x + s; xx++) {
      const u = (xx - x) / s, v = (yy - y) / s, i = (yy * w + xx) * 4;
      let k = c;
      if (v > .28 && v < .42 && ((u > .2 && u < .38) || (u > .62 && u < .8))) k = [15, 15, 20];   // olhos
      else if (v > .66 && v < .76 && u > .3 && u < .7) k = [245, 245, 245];                          // boca
      px[i] = k[0]; px[i + 1] = k[1]; px[i + 2] = k[2];
    }
    if (blur) { const sub = new Uint8Array(s * s * 4);
      for (let yy = 0; yy < s; yy++) sub.set(px.subarray(((y + yy) * w + x) * 4, ((y + yy) * w + x + s) * 4), yy * s * 4);
      for (let r = 0; r < blur; r++) caixa(sub, s, s, 7);
      for (let yy = 0; yy < s; yy++) px.set(sub.subarray(yy * s * 4, (yy + 1) * s * 4), ((y + yy) * w + x) * 4); }
  }
  return { data: px, width: w, height: h };
}

/* ---------- EXIF ---------- */
const p2 = n => String(n).padStart(2, "0");
const exifData = d => `${d.getFullYear()}:${p2(d.getMonth() + 1)}:${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
const dms = v => { v = Math.abs(v); const d = Math.floor(v), m = Math.floor((v - d) * 60), s = Math.round(((v - d) * 60 - m) * 60 * 100); return [[d, 1], [m, 1], [s, 100]]; };
function jpg({ seed, data, lat, lon, make = "Samsung", model = "Galaxy Teste", rostos: rs, ...op }) {
  const img = jpeg.encode(rs ? rostos(seed, rs) : cena(seed, op), 90).data;
  if (!data && lat == null) return img;
  const ex = { "0th": { [piexif.ImageIFD.Make]: make, [piexif.ImageIFD.Model]: model }, Exif: {}, GPS: {} };
  if (data) { ex.Exif[piexif.ExifIFD.DateTimeOriginal] = exifData(data); ex.Exif[piexif.ExifIFD.ExposureTime] = [1, 250]; ex.Exif[piexif.ExifIFD.FNumber] = [18, 10]; }
  if (lat != null) Object.assign(ex.GPS, { [piexif.GPSIFD.GPSLatitudeRef]: lat < 0 ? "S" : "N", [piexif.GPSIFD.GPSLatitude]: dms(lat), [piexif.GPSIFD.GPSLongitudeRef]: lon < 0 ? "W" : "E", [piexif.GPSIFD.GPSLongitude]: dms(lon) });
  return Buffer.from(piexif.insert(piexif.dump(ex), img.toString("binary")), "binary");
}

/* vídeo .MOV mínimo: só os blocos ftyp e moov/mvhd (data de criação e duração), suficiente para o PhotoView ler */
export function mov(quando, dur = 2.5) {
  const box = (type, body) => { const b = Buffer.alloc(8 + body.length); b.writeUInt32BE(8 + body.length, 0); b.write(type, 4, "latin1"); body.copy(b, 8); return b; };
  const mvhd = Buffer.alloc(100); const t = Math.floor(quando.getTime() / 1000) + 2082844800;
  mvhd.writeUInt32BE(t, 4); mvhd.writeUInt32BE(t, 8); mvhd.writeUInt32BE(600, 12); mvhd.writeUInt32BE(Math.round(dur * 600), 16); mvhd.writeUInt32BE(0x00010000, 20);
  return Buffer.concat([box("ftyp", Buffer.from("qt  \0\0\0\0qt  ", "latin1")), box("moov", box("mvhd", mvhd))]);
}

/* ---------- conjunto de fotos ---------- */
/* .json do Google Takeout (só os campos que importam) */
const tk = (title, quando, [lat, lon, alt]) => ({ title, photoTakenTime: { timestamp: String(Date.parse(quando) / 1000), formatted: quando },
  geoData: { latitude: lat, longitude: lon, altitude: alt, latitudeSpan: 0, longitudeSpan: 0 }, geoDataExif: { latitude: 0, longitude: 0, altitude: 0 } });
const CASA = [-22.9246, -45.4613], ROMA = [41.8902, 12.4922], GIUDECCA = [45.4245, 12.3205], LIDO = [45.4185, 12.37];
export const FOTOS = [
  // em casa (Pindamonhangaba), 2024
  ...[["2024-02-10T09:10:00", 1], ["2024-02-10T15:30:00", 2], ["2024-05-04T11:00:00", 3], ["2024-08-17T18:20:00", 4], ["2024-11-02T10:05:00", 5], ["2025-01-12T16:45:00", 6]]
    .map(([d, s]) => ({ arq: `Viagem/casa/IMG_${d.slice(0, 10).replace(/-/g, "")}_${s}.jpg`, seed: s, data: d, gps: CASA })),
  // viagem a Roma, 3 dias
  ...[["2025-03-10T10:00:00", 11], ["2025-03-10T14:30:00", 12], ["2025-03-11T09:15:00", 13], ["2025-03-11T17:40:00", 14], ["2025-03-12T11:20:00", 15], ["2025-03-12T12:05:00", 16]]
    .map(([d, s]) => ({ arq: `Viagem/roma/IMG_${d.slice(0, 10).replace(/-/g, "")}_${s}.jpg`, seed: s, data: d, gps: ROMA })),
  // ilha da Giudecca, em Veneza: o nome do lugar deve ser Veneza
  { arq: "Viagem/roma/IMG_20250313_veneza.jpg", seed: 17, data: "2025-03-13T10:30:00", gps: GIUDECCA },
  { arq: "Viagem/roma/IMG_20250313_lido.jpg", seed: 18, data: "2025-03-13T15:10:00", gps: LIDO },
  // print sem EXIF: a data sai do nome
  { arq: "Viagem/prints/Screenshot_20230105_101500.jpg", seed: 21 },
  // Google Takeout: fotos sem data ou sem GPS no EXIF, com o .json ao lado
  { arq: "Takeout/Google Fotos/Paris/IMG_TK1.jpg", seed: 31 },
  { arq: "Takeout/Google Fotos/Paris/IMG_TK1.jpg.supplemental-metadata.json", json: tk("IMG_TK1.jpg", "2019-06-15T14:20:00Z", [48.8584, 2.2945, 35]) },
  { arq: "Takeout/Google Fotos/Paris/IMG_TK2.jpg", seed: 32, data: "2019-06-16T09:00:00" },
  { arq: "Takeout/Google Fotos/Paris/IMG_TK2.jpg.json", json: tk("IMG_TK2.jpg", "2001-01-01T00:00:00Z", [51.5007, -0.1246, 0]) },
  { arq: "Takeout/Google Fotos/Paris/IMG_TK3(1).jpg", seed: 33 },
  { arq: "Takeout/Google Fotos/Paris/IMG_TK3.jpg(1).json", json: tk("IMG_TK3.jpg", "2019-06-17T18:45:00Z", [0, 0, 0]) },
  { arq: "Takeout/Google Fotos/Paris/Foto_do_grupo_de_amigos_na_praia_de_domingo_a_tarde.jpg", seed: 34 },
  { arq: "Takeout/Google Fotos/Paris/Foto_do_grupo_de_amigos_na_praia_de_domingo_a_t.json", json: tk("Foto_do_grupo_de_amigos_na_praia_de_domingo_a_tarde.jpg", "2019-06-18T12:00:00Z", [43.2965, 5.3698, 0]) },
  { arq: "Takeout/Google Fotos/Paris/metadados.json", json: { title: "Paris", description: "" } },
  // Live Photos: foto + vídeo curto com o mesmo nome. O .MOV guarda a hora em UTC.
  { arq: "Live/IMG_1234.JPG", seed: 41, data: "2025-06-01T10:00:00", gps: CASA },
  { arq: "Live/IMG_1234.MOV", mov: true, data: "2025-06-01T10:00:01", dur: 2.4 },
  { arq: "Live/IMG_1236.JPG", seed: 43, data: "2025-06-01T11:00:00", gps: CASA },
  { arq: "Live/IMG_1236.MOV", mov: true, data: "2025-06-01T11:00:00", utc: true, dur: 2.1 },   // celular em outro fuso
  { arq: "Live/IMG_1235.JPG", seed: 42, data: "2025-06-01T10:30:00", gps: CASA },
  { arq: "Live/IMG_1235.MOV", mov: true, data: "2025-06-01T11:47:10", dur: 2.6 },               // horário diferente: não junta
  // Revisar: sequência de fotos quase iguais (a 2 s), uma borrada, uma escura e uma normal
  { arq: "Revisar/IMG_20250705_150000.jpg", seed: 51, data: "2025-07-05T15:00:00", gps: CASA },
  { arq: "Revisar/IMG_20250705_150002.jpg", seed: 51, data: "2025-07-05T15:00:02", gps: CASA, op: { shift: 4 } },
  { arq: "Revisar/IMG_20250705_150004.jpg", seed: 51, data: "2025-07-05T15:00:04", gps: CASA, op: { shift: 8, blur: 1 } },
  { arq: "Revisar/IMG_20250705_151500.jpg", seed: 52, data: "2025-07-05T15:15:00", gps: CASA, op: { blur: 3 } },
  { arq: "Revisar/IMG_20250705_203000.jpg", seed: 53, data: "2025-07-05T20:30:00", gps: CASA, op: { dark: .1 } },
  { arq: "Revisar/IMG_20250706_100000.jpg", seed: 54, data: "2025-07-06T10:00:00", gps: CASA },
  // HEIC: só o cabeçalho (o teste troca a biblioteca de conversão por uma de mentira)
  { arq: "HEIC/IMG_20240301_101010.HEIC", heic: true },
  { arq: "HEIC/IMG_20240302_111111.HEIC", heic: true },
  // Brasil: município pequeno (lista do IBGE), distrito conhecido e cidade que o GeoNames confundia com São José (SC)
  { arq: "Brasil/IMG_20240720_100000.jpg", seed: 61, data: "2024-07-20T10:00:00", gps: [-23.2223, -45.3108] },   // praça de São Luiz do Paraitinga
  { arq: "Brasil/IMG_20240721_100000.jpg", seed: 62, data: "2024-07-21T10:00:00", gps: [-22.8625, -46.0405] },   // Monte Verde (distrito de Camanducaia)
  { arq: "Brasil/IMG_20240722_100000.jpg", seed: 63, data: "2024-07-22T10:00:00", gps: [-28.1888, -49.2237] },   // Grão-Pará
  // Pessoas: Ana (vermelho), João (verde) e Bia (azul) em 3 fotos cada; Duda (amarelo) numa só;
  // um rosto pequeno demais, um borrado e uma foto sem ninguém (nenhum dos três conta)
  ...[["2025-08-01T10:00:00", [{ cor: 0, x: 90, y: 120, s: 110 }, { cor: 1, x: 380, y: 140, s: 100 }]],
      ["2025-08-01T11:00:00", [{ cor: 0, x: 250, y: 160, s: 130 }]],
      ["2025-08-02T10:00:00", [{ cor: 0, x: 60, y: 90, s: 95 }, { cor: 2, x: 400, y: 180, s: 105 }]],
      ["2025-08-02T12:00:00", [{ cor: 1, x: 120, y: 200, s: 100 }, { cor: 2, x: 420, y: 100, s: 115 }]],
      ["2025-08-03T10:00:00", [{ cor: 1, x: 300, y: 60, s: 120 }, { cor: 2, x: 80, y: 260, s: 100 }]],
      ["2025-08-03T15:00:00", [{ cor: 3, x: 260, y: 150, s: 120 }]],
      ["2025-08-04T10:00:00", [{ cor: 0, x: 300, y: 200, s: 22 }]],
      ["2025-08-04T11:00:00", [{ cor: 1, x: 250, y: 150, s: 120, blur: 3 }]],
      ["2025-08-05T10:00:00", []]]
    .map(([d, rs], i) => ({ arq: `Pessoas/IMG_${d.slice(0, 10).replace(/-/g, "")}_${d.slice(11, 13)}0000.jpg`, seed: 70 + i, data: d, gps: CASA, op: { rostos: rs } })),
  // cópia idêntica de uma foto, em outra pasta e com outra data de modificação
  { arq: "Copias/IMG_20250310_11.jpg", copia: "Viagem/roma/IMG_20250310_11.jpg", mtime: "2020-01-01T12:00:00" },
];

export function gerar(dir = SAIDA) {
  fs.rmSync(dir, { recursive: true, force: true });
  for (const f of FOTOS) {
    const out = path.join(dir, f.arq); fs.mkdirSync(path.dirname(out), { recursive: true });
    if (f.mov) { fs.writeFileSync(out, mov(new Date(f.data + (f.utc ? "Z" : "-03:00")), f.dur)); continue; }
    if (f.json) { fs.writeFileSync(out, JSON.stringify(f.json, null, 2)); continue; }
    if (f.heic) { fs.writeFileSync(out, Buffer.from("00000018667479706865696300000000686569636d696631" + "0000001066726565" + "00".repeat(8), "hex")); continue; }
    if (f.copia) fs.copyFileSync(path.join(dir, f.copia), out);
    else fs.writeFileSync(out, jpg({ seed: f.seed, data: f.data && new Date(f.data), lat: f.gps && f.gps[0], lon: f.gps && f.gps[1], ...(f.op || {}) }));
    if (f.mtime) fs.utimesSync(out, new Date(f.mtime), new Date(f.mtime));
  }
  return dir;
}

export default async function globalSetup() { gerar(); }
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log("Fotos de teste em", gerar());
