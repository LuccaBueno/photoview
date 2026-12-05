// Gera data/cidades.json: [nome, país, uf, população, lat, lon, nomeOriginal ou 0], em ordem de população.
//  - Mundo: pacote npm all-the-cities (GeoNames, CC BY 4.0).
//  - Brasil: todos os municípios da lista oficial do IBGE (API de localidades), com a posição da sede municipal
//    ("Localidades do Brasil 2022") e a estimativa de população mais recente (SIDRA, tabela 6579). Esses têm 0 no último campo: o app nunca os junta
//    a uma cidade vizinha. Do GeoNames ficam só os lugares do Brasil que não são município (distritos, bairros).
// Uso: npm i all-the-cities@3.1.0 pbf@3  &&  node scripts/gerar-cidades.js
// Os arquivos do IBGE são baixados uma vez e guardados na pasta temporária do sistema.
const fs = require("fs"), path = require("path"), os = require("os"), zlib = require("zlib");
const Pbf = require("pbf");

const IBGE_LOCALIDADES = "https://geoftp.ibge.gov.br/organizacao_do_territorio/estrutura_territorial/localidades/Localidades_do_Brasil/2022/Localidades_Brasil_shp.zip";
const IBGE_MUNICIPIOS = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios?view=nivelado";
const IBGE_POPULACAO = "https://apisidra.ibge.gov.br/values/t/6579/n6/all/v/9324/p/last";   // estimativa mais recente
const CACHE = path.join(os.tmpdir(), "photoview-ibge");
// códigos de estado do GeoNames (admin1) → sigla
const UF_GN = { "01": "AC", "02": "AL", "03": "AP", "04": "AM", "05": "BA", "06": "CE", "07": "DF", "08": "ES", "11": "MS", "13": "MA", "14": "MT", "15": "MG", "16": "PA", "17": "PB", "18": "PR", "20": "PI", "21": "RJ", "22": "RN", "23": "RS", "24": "RO", "25": "RR", "26": "SC", "27": "SP", "28": "SE", "29": "GO", "30": "PE", "31": "TO" };

async function baixar(url, nome) {
  fs.mkdirSync(CACHE, { recursive: true });
  const f = path.join(CACHE, nome);
  if (!fs.existsSync(f)) {
    console.log("Baixando " + url);
    const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
  return fs.readFileSync(f);
}

/* tira um arquivo de dentro de um .zip (diretório central + deflate) */
function doZip(zip, fim) {
  let e = zip.length - 22; while (e >= 0 && zip.readUInt32LE(e) !== 0x06054b50) e--;
  let p = zip.readUInt32LE(e + 16); const n = zip.readUInt16LE(e + 10);
  for (let i = 0; i < n; i++) {
    const met = zip.readUInt16LE(p + 10), tam = zip.readUInt32LE(p + 20), ln = zip.readUInt16LE(p + 28), lx = zip.readUInt16LE(p + 30), lc = zip.readUInt16LE(p + 32), off = zip.readUInt32LE(p + 42);
    const nome = zip.toString("utf8", p + 46, p + 46 + ln);
    if (nome.toLowerCase().endsWith(fim)) {
      const ini = off + 30 + zip.readUInt16LE(off + 26) + zip.readUInt16LE(off + 28), dado = zip.subarray(ini, ini + tam);
      return met === 0 ? dado : zlib.inflateRawSync(dado);
    }
    p += 46 + ln + lx + lc;
  }
  throw new Error("Arquivo " + fim + " não encontrado no zip");
}

/* lê uma tabela .dbf (texto em UTF-8; se não for, Latin-1) */
function lerDbf(b) {
  const n = b.readUInt32LE(4), hl = b.readUInt16LE(8), rl = b.readUInt16LE(10), campos = [];
  for (let o = 32, x = 1; b[o] !== 0x0d; o += 32) { const l = b[o + 16]; campos.push({ nome: b.toString("latin1", o, o + 11).replace(/\0.*$/, ""), x, l }); x += l; }
  const utf8 = new TextDecoder("utf-8", { fatal: true }), txt = s => { try { return utf8.decode(s); } catch (e) { return s.toString("latin1"); } };
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = b.subarray(hl + i * rl, hl + (i + 1) * rl); if (r[0] === 0x2a) continue;   // apagado
    const o = {}; for (const c of campos) o[c.nome] = txt(r.subarray(c.x, c.x + c.l)).trim(); out.push(o);
  }
  return out;
}

async function municipios() {
  const lista = JSON.parse((await baixar(IBGE_MUNICIPIOS, "municipios.json")).toString("utf8"));
  const pop = new Map(JSON.parse((await baixar(IBGE_POPULACAO, "populacao.json")).toString("utf8")).slice(1).map(r => [r.D1C, +r.V]));
  /* posição da sede: a localidade com o mesmo código do município (de preferência a "Cidade") */
  const sede = new Map();
  for (const r of lerDbf(doZip(await baixar(IBGE_LOCALIDADES, "Localidades_Brasil_shp.zip"), ".dbf"))) {
    if (r.CD_LOCALID !== r.CD_MUN) continue;
    const o = sede.get(r.CD_MUN); if (!o || (o.CT_LOCALID !== "Cidade" && r.CT_LOCALID === "Cidade")) sede.set(r.CD_MUN, r);
  }
  const ms = lista.map(m => { const cod = String(m["municipio-id"]), s = sede.get(cod) || {}; return { cod, name: m["municipio-nome"], uf: m["UF-sigla"], pop: pop.get(cod), lat: +s.LAT_LOCALI, lon: +s.LONG_LOCAL }; });
  const ruins = ms.filter(m => !m.name || !m.uf || !(m.pop > 0) || !isFinite(m.lat) || !isFinite(m.lon) || !m.lat || !m.lon);
  if (ms.length < 5570 || new Set(ms.map(m => m.cod)).size !== ms.length || ruins.length) throw new Error(`Lista do IBGE inesperada: ${ms.length} municípios, incompletos: ${ruins.map(m => m.name || m.cod).join(", ")}`);
  return ms;
}

function geonames() {
  const pbfPath = process.argv[2] || require.resolve("all-the-cities/cities.pbf");
  const pbf = new Pbf(fs.readFileSync(pbfPath));
  let lastLat = 0, lastLon = 0; const cs = [];
  function rd(tag, c, p) {
    if (tag === 2) c.name = p.readString(); else if (tag === 3) c.cc = p.readString();
    else if (tag === 7) c.fc = p.readString(); else if (tag === 8) c.adm = p.readString();
    else if (tag === 9) c.pop = p.readVarint();
    else if (tag === 10) { lastLon += p.readSVarint(); c.lon = lastLon / 1e5; }
    else if (tag === 11) { lastLat += p.readSVarint(); c.lat = lastLat / 1e5; }
    else if (tag === 1) p.readSVarint(); else if (tag >= 4 && tag <= 6) p.readString();
  }
  while (pbf.pos < pbf.length) cs.push(pbf.readMessage(rd, { name: "", cc: "", fc: "", adm: "", pop: 0 }));
  return cs.filter(c => !["PPLX", "PPLH", "PPLQ", "PPLW", "PPLCH"].includes(c.fc) &&
    (c.pop >= 5000 || (c.cc === "BR" && c.pop >= 1000) || ["PPLC", "PPLA"].includes(c.fc)));
}

/* lugares do Brasil com posição ou estado errados no GeoNames (o município certo já vem do IBGE) */
const ERRADOS_GN = new Set(["Pôsto Fiscal Rolim de Moura|RO", "Lucas|MT", "Juàzeirinho|PB", "Campo Verde|MS", "Ipueiras|PI",
  "Colônia Leopoldina|PE", "Pôrto Barra do Ivinheima|MS", "Freguesia do Ribeirao da Ilha|SC"]);
const norm = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[-'’`´.]/g, " ").replace(/\s+/g, " ").trim();
const km = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const r3 = v => Math.round(v * 1e3) / 1e3;

(async () => {
  const PT = require("./nomes-pt.json");   // nomes em português para cidades conhecidas (país|nome em inglês)
  const ms = await municipios(), gn = geonames();
  const porNome = new Map(ms.map(m => [norm(m.name) + "|" + m.uf, m]));
  const out = [];
  let tr = 0, iguais = 0, perto = 0, ficam = 0;
  for (const c of gn) {
    if (c.cc === "BR") {
      const uf = UF_GN[c.adm] || "";
      /* o mesmo município no GeoNames: mesmo nome e estado (às vezes com a posição errada), nome parecido
         a até 20 km (Jaboatão → Jaboatão dos Guararapes) ou qualquer lugar a até 3 km da sede: fica a versão do IBGE */
      const n = norm(c.name), pal = n.split(" ");
      if (porNome.has(n + "|" + uf)) { iguais++; continue; }
      if (ERRADOS_GN.has(c.name + "|" + uf) || ms.some(m => m.uf === uf && (km(c.lat, c.lon, m.lat, m.lon) < 3 ||
        (km(c.lat, c.lon, m.lat, m.lon) < 20 && pal.every(w => norm(m.name).split(" ").includes(w)))))) { perto++; continue; }
      ficam++;
      out.push([c.name, "BR", uf, c.pop, r3(c.lat), r3(c.lon)]);
      continue;
    }
    const pt = PT[c.cc + "|" + c.name];
    const row = [pt || c.name, c.cc, "", c.pop, r3(c.lat), r3(c.lon)];
    if (pt) { row.push(c.name); tr++; }
    out.push(row);
  }
  for (const m of ms) out.push([m.name, "BR", m.uf, m.pop, r3(m.lat), r3(m.lon), 0]);
  out.sort((a, b) => b[3] - a[3]);
  fs.writeFileSync(path.join(__dirname, "..", "data", "cidades.json"), JSON.stringify(out));
  console.log(`${out.length} cidades, ${tr} nomes traduzidos`);
  console.log(`Brasil: ${ms.length} municípios do IBGE; do GeoNames, ${iguais + perto} repetidos ou errados saíram e ${ficam} distritos e bairros ficaram`);
  const missing = Object.keys(PT).filter(k => !gn.some(c => c.cc + "|" + c.name === k));
  if (missing.length) console.log("Sem correspondência:", missing.join(", "));
})().catch(e => { console.error(e.message); process.exit(1); });
