// Busca por conteúdo com o modelo real (Transformers.js + MobileCLIP-S0 do Hugging Face), à parte dos outros testes:
// baixa na hora fotos CC0 do Wikimedia Commons (paisagens, animais e comidas; nenhuma pessoa) para
// tests/.conteudo-real/ (fora do git). Precisa de internet. Mede o download, confere as buscas em português, "Fotos
// parecidas" e o funcionamento sem internet. Com CAPTURAS=1 também grava as capturas (tema escuro) em
// tests/.conteudo-real/capturas/.
// Rodar: CONTEUDO_REAL=1 npx playwright test conteudo-real   (PowerShell: $env:CONTEUDO_REAL=1; npx playwright test conteudo-real)
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { abrir, semErros } from "./ajuda.mjs";

const PASTA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", ".conteudo-real"), CAPT = path.join(PASTA, "capturas");
/* nome local → arquivo no Wikimedia Commons (todas CC0, conferidas sem pessoas) */
const FOTOS = {
  "praia-1.jpg": "Parasols, Evening, Beach, Rincon de la Victoria, Andalusia, Spain.jpg", "praia-2.jpg": "Dominican Republic Beach Bavaro Tropics.jpg", "praia-3.jpg": "Komos site baie Crète.jpg",
  "cachorro-1.jpg": "Mixed-breed dogs in Serles.jpg", "cachorro-2.jpg": "Dog in Chacachacare.jpg", "cachorro-3.jpg": "Smithfield dog, NZ.jpg", "cachorro-4.jpg": "Dog on dirt road.jpg", "cachorro-5.jpg": "Dog in a muzzle.jpg",
  "por-do-sol-1.jpg": "Juan Griego Sunset.jpg", "por-do-sol-2.jpg": "Grand Canyon South Rim at Sunset.jpg", "por-do-sol-3.jpg": "Backlit Margarita Island Sunset in Las Guevaras, Venezuela CaptureNX2.jpg", "por-do-sol-4.jpg": "Sunset from Dresser Hill, Charlton MA 2026-05-10.jpg",
  "bolo-1.jpg": "Icing around Cherry Topping on a Birthday Cake with Candles.jpg", "bolo-2.jpg": "Baked Elements on the Quarter Cut of a Birthday Cake At the Side View.jpg", "bolo-3.jpg": "Birthday cake with seven candles.jpg",
  "gato-1.jpg": "Tabby cat with blue eyes-3336579.jpg", "gato-2.jpg": "Domestic shorthair cat portrait in grass.jpg",
  "montanha-1.jpg": "Snowy Annapurna Range - panorama.jpg", "montanha-2.jpg": "Snowy mountain range.jpg",
  "cidade-1.jpg": "Hong Kong skyscrapers in a night of typhoon.jpg", "cidade-2.jpg": "Ho Chi Minh City Skyline at Night.jpg",
  "flores-1.jpg": "Flowers - Lan Su Chinese Garden - Portland, Oregon - DSC01252.jpg", "flores-2.jpg": "20250818 garden flowers Katowice.jpg",
  "floresta-1.jpg": "Spruce forest at Holma.jpg", "floresta-2.jpg": "Nature-forest-trees-fog.jpg",
  "pizza-1.jpg": "Tomato onion pizza.jpg", "pizza-2.jpg": "Pizza 14.jpg",
  "cachoeira-1.jpg": "Parc de la Chute-Montmorency 001.jpg", "cachoeira-2.jpg": "Peaceful waterfall (Unsplash).jpg",
};
const UA = "PhotoView-testes/1.0 (teste automatizado)";
const espera = ms => new Promise(r => setTimeout(r, ms));
async function pegar(u, bin) {
  for (let k = 0; k < 6; k++) { const r = await fetch(u, { headers: { "User-Agent": UA } }); if (r.ok) return bin ? Buffer.from(await r.arrayBuffer()) : r.json(); await espera(4000 * (k + 1)); }
  throw new Error("falhou: " + u);
}
/* no disco, nomes neutros (IMG_0001.jpg…): a busca não pode achar nada pelo nome do arquivo */
const NOMES = Object.keys(FOTOS), arqDe = nome => `IMG_${String(NOMES.indexOf(nome) + 1).padStart(4, "0")}.jpg`;
const CAT = Object.fromEntries(NOMES.map(n => [arqDe(n), n.replace(/-\d\.jpg$/, "")]));
async function baixar() {
  fs.mkdirSync(PASTA, { recursive: true });
  for (const [nome, arq] of Object.entries(FOTOS)) {
    const out = path.join(PASTA, arqDe(nome));
    if (fs.existsSync(out) && fs.statSync(out).size > 10000) continue;
    await espera(1000);
    const api = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent("File:" + arq)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1024&iiextmetadatafilter=LicenseShortName&format=json`;
    const info = Object.values((await pegar(api)).query.pages)[0].imageinfo[0];
    expect(info.extmetadata.LicenseShortName.value, arq).toMatch(/^(CC0|Public domain)/);
    fs.writeFileSync(out, await pegar(info.thumburl, true));
  }
  return NOMES.map(n => path.join(PASTA, arqDe(n)));
}

test.skip(!process.env.CONTEUDO_REAL, "teste do modelo real: rode com CONTEUDO_REAL=1");
test.use({ viewport: { width: 1440, height: 900 } });
/* CONTEUDO_WASM=1: sem placa de vídeo (WebGPU desligada), para conferir o caminho WASM */
if (process.env.CONTEUDO_WASM) test.use({ launchOptions: { args: ["--disable-features=WebGPU,Vulkan", "--disable-gpu", "--disable-webgpu"] } });

test("modelo real: buscas em português, fotos parecidas, tamanho do download e uso sem internet", async ({ page, context }) => {
  test.setTimeout(900_000);
  const arquivos = await baixar(), n = arquivos.length;
  const erros = await abrir(page, { tema: "escuro" });
  page.on("console", m => { if (/Conteúdo|worker|onnx/i.test(m.text())) console.log("CONSOLE", m.type(), m.text().slice(0, 400)); });
  await page.setInputFiles("#fileInput", arquivos);
  await page.waitForFunction(n => !state.sample && document.getElementById("progress").hidden && state.photos.length === n, n);
  await page.click("#csBtn"); await page.click('#csPanel [data-cs-act="on"]');
  await page.waitForFunction(n => !Content.busy && Content.count().done === n, n, { timeout: 800_000, polling: 1000 });
  await page.keyboard.press("Escape");
  console.log("aparelho:", await page.evaluate(() => Content.dev));
  if (process.env.CONTEUDO_WASM) expect(await page.evaluate(() => Content.dev)).toBe("wasm");

  const buscar = async q => { await page.fill("#fQ", q); await page.press("#fQ", "Enter"); await page.waitForFunction(() => !Content.pending, null, { timeout: 120_000 }); await page.waitForTimeout(300);
    return page.evaluate(() => rankedList().map(p => p.name)).then(l => l.map(x => CAT[x])); };
  const capt = async nome => { if (!process.env.CAPTURAS) return; fs.mkdirSync(CAPT, { recursive: true });
    await page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach(t => t.remove())); await page.mouse.move(720, 890); await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(CAPT, nome) }); };
  const casos = { praia: ["praia", 3], cachorro: ["cachorro", 5], "pôr do sol": ["por-do-sol", 4], "bolo de aniversário": ["bolo", 3], gato: ["gato", 2], "cidade à noite": ["cidade", 2], cachoeira: ["cachoeira", 2], "montanha com neve": ["montanha", 2], flores: ["flores", 2], pizza: ["pizza", 2] };
  const notas = {};
  for (const [q, [cat, k]] of Object.entries(casos)) {
    const r = await buscar(q); notas[q] = r.join(" ");
    // os primeiros resultados são da categoria certa, e a maior parte da categoria aparece
    expect(r.slice(0, Math.min(2, k)), q).toEqual(Array(Math.min(2, k)).fill(cat));
    expect(r.filter(x => x === cat).length, q).toBeGreaterThanOrEqual(Math.ceil(k * .6));
    expect(r.filter(x => x !== cat).length, q).toBeLessThanOrEqual(2);
    if (["praia", "cachorro", "pôr do sol"].includes(q)) await capt(`busca-${cat}.png`);
  }
  console.log("resultados:", JSON.stringify(notas, null, 1));
  // o que foi baixado (modelo de imagem e de texto, biblioteca e ONNX Runtime) fica todo no cache; o painel mostra esse tamanho
  const cache = await page.evaluate(async () => { const c = await caches.open("photoview-conteudo"); let b = 0; const l = [];
    for (const k of await c.keys()) { const s = (await (await c.match(k)).blob()).size; b += s; l.push([k.url.replace(/^.*\//, ""), Math.round(s / 1048576)]); } return { mb: b / 1048576, l }; });
  console.log(`download: ${cache.mb.toFixed(1)} MB`, JSON.stringify(cache.l));
  expect(Math.abs(cache.mb - await page.evaluate(() => CS_MB))).toBeLessThan(3);
  await expect(page.locator("#timeline .tile .csb").first()).toBeVisible();
  // nada de resultado ruim para o que não está nas fotos
  expect(await buscar("elefante")).toEqual([]);
  expect(await buscar("avião")).toEqual([]);

  // fotos parecidas com uma praia: a própria primeiro e mais praias que outras coisas
  await page.fill("#fQ", ""); await page.press("#fQ", "Enter");
  await page.evaluate(n => LB.open(state.photos.find(p => p.name === n).id, state.V), arqDe("praia-2.jpg"));
  await expect(page.locator("#lbSim")).toBeVisible();
  await capt("visualizador-parecidas.png");
  await page.click("#lbSim");
  const par = await page.evaluate(() => rankedList().map(p => p.name));
  console.log("parecidas com praia-2:", par.map(x => CAT[x]).join(" "));
  expect(par[0]).toBe(arqDe("praia-2.jpg"));
  expect(par.filter(x => CAT[x] === "praia").length).toBeGreaterThanOrEqual(2);
  await capt("resultado-parecidas.png");
  await page.click('#fChips [data-rmf="0"]');

  // sem internet: um worker novo carrega o modelo do cache "photoview-conteudo"
  await context.setOffline(true);
  await page.evaluate(() => { Content.kill(); Content.q.clear(); });
  expect((await buscar("cachorro")).slice(0, 3)).toEqual(["cachorro", "cachorro", "cachorro"]);
  await context.setOffline(false);
  semErros(erros);
});
