// Biblioteca de rostos real (face-api por CDN), à parte dos outros testes: baixa 3 fotos de domínio público
// do Wikimedia Commons na hora, para tests/.rostos-reais/ (fora do git). Precisa de internet.
// Rodar: ROSTOS_REAIS=1 npx playwright test rostos-real   (no Windows/PowerShell: $env:ROSTOS_REAIS=1; npx playwright test rostos-real)
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { abrir, ir, semErros } from "./ajuda.mjs";

const PASTA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", ".rostos-reais");
/* retratos oficiais do governo dos EUA (domínio público) */
const FOTOS = {
  "obama-retrato.jpg": "President_Barack_Obama.jpg",
  "obama-familia.jpg": "Barack_Obama_family_portrait_2011.jpg",
  "biden-retrato.jpg": "Joe_Biden_presidential_portrait.jpg",
};
const UA = "PhotoView-testes/1.0 (teste automatizado)";

async function baixar() {
  fs.mkdirSync(PASTA, { recursive: true });
  for (const [nome, arq] of Object.entries(FOTOS)) {
    const out = path.join(PASTA, nome);
    if (fs.existsSync(out) && fs.statSync(out).size > 10000) continue;
    const api = `https://commons.wikimedia.org/w/api.php?action=query&titles=File:${arq}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1200&iiextmetadatafilter=LicenseShortName&format=json`;
    const info = Object.values((await (await fetch(api, { headers: { "User-Agent": UA } })).json()).query.pages)[0].imageinfo[0];
    expect(info.extmetadata.LicenseShortName.value, arq).toBe("Public domain");
    const r = await fetch(info.thumburl, { headers: { "User-Agent": UA } });
    expect(r.ok, arq).toBe(true);
    fs.writeFileSync(out, Buffer.from(await r.arrayBuffer()));
  }
  return Object.keys(FOTOS).map(n => path.join(PASTA, n));
}

test.skip(!process.env.ROSTOS_REAIS, "teste da biblioteca real: rode com ROSTOS_REAIS=1");

test("face-api real: acha os rostos, junta o mesmo rosto em duas fotos e separa outra pessoa", async ({ page }) => {
  test.setTimeout(300_000);
  const arquivos = await baixar();
  const erros = await abrir(page, { aba: "pessoas" });
  await page.setInputFiles("#fileInput", arquivos);
  await page.waitForFunction(() => !state.sample && document.getElementById("progress").hidden && state.photos.length === 3);
  await ir(page, "pessoas");
  await page.click("#pplOn");
  await page.waitForFunction(() => !Faces.busy && Faces.count().done === 3, null, { timeout: 280_000 });
  const r = await page.evaluate(() => {
    const by = n => state.photos.find(p => p.name === n), pk = p => People.list.filter(x => x.photos.includes(p));
    const o = by("obama-retrato.jpg"), f = by("obama-familia.jpg"), b = by("biden-retrato.jpg");
    return {
      rostos: Object.fromEntries(state.photos.map(p => [p.name, p.faces.l.length])),
      nitidez: state.photos.flatMap(p => p.faces.l.map(x => x.b)),
      obamaNasDuas: pk(o).some(x => x.photos.includes(f)),
      bidenSozinho: pk(b).every(x => x.photos.length === 1),
      pessoas: People.list.length,
    };
  });
  console.log("rostos reais:", JSON.stringify(r));
  expect(r.rostos["obama-retrato.jpg"]).toBe(1);
  expect(r.rostos["biden-retrato.jpg"]).toBe(1);
  expect(r.rostos["obama-familia.jpg"]).toBeGreaterThanOrEqual(3);
  expect(r.obamaNasDuas).toBe(true);
  expect(r.bidenSozinho).toBe(true);
  await expect(page.locator("#pplMain .pcard img.av, #pplOthers .pcard img.av").first()).toBeVisible();
  semErros(erros);
});
