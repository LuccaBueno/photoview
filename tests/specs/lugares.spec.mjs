// Nomes de lugar e rótulos do mapa: bairros e ilhas contam como a cidade principal
import { test, expect } from "@playwright/test";
import { abrir, abrirPasta, pasta, semErros } from "./ajuda.mjs";

test("bairros viram a cidade principal; cidades vizinhas grandes mantêm o nome", async ({ page }) => {
  const erros = await abrir(page);
  const nomes = await page.evaluate(() => Object.fromEntries([
    ["giudecca", 45.4245, 12.3205], ["lido", 45.4185, 12.37], ["veneza", 45.437, 12.333], ["niteroi", -22.883, -43.104],
    ["guarulhos", -23.454, -46.534], ["rio", -22.97, -43.19], ["sp", -23.55, -46.63], ["pinda", -22.92, -45.46], ["almada", 38.68, -9.157]
  ].map(([k, la, lo]) => [k, placeOf(la, lo).city])));
  // fotos de exemplo de Foz do Iguaçu ficam no Brasil, não em Ciudad del Este (do outro lado da ponte)
  const foz = await page.evaluate(() => [...new Set(state.photos.filter(p => p.date.getFullYear() === 2022 && p.date.getMonth() === 6 && p.date.getDate() === 9 && p.place).map(p => p.place.label))]);
  expect(foz).toEqual(["Foz do Iguaçu, PR"]);
  expect(nomes).toMatchObject({ giudecca: "Veneza", lido: "Veneza", veneza: "Veneza", niteroi: "Niterói", guarulhos: "Guarulhos", rio: "Rio de Janeiro", sp: "São Paulo", pinda: "Pindamonhangaba" });
  semErros(erros);
});

test("fotos na Giudecca e no Lido aparecem como Veneza", async ({ page }) => {
  await abrir(page);
  await abrirPasta(page, pasta("Viagem"), 15);
  const r = await page.evaluate(() => state.photos.filter(p => /veneza|lido/.test(p.name)).map(p => p.place.label));
  expect(r).toEqual(["Veneza, Itália", "Veneza, Itália"]);
});

test("municípios do Brasil vêm da lista do IBGE, com a sigla do estado", async ({ page }) => {
  const erros = await abrir(page);
  await abrirPasta(page, pasta("Brasil"), 3);
  const r = await page.evaluate(() => state.photos.filter(p => p.path.startsWith("Brasil/")).sort((a, b) => a.date - b.date).map(p => p.place.label));
  expect(r).toEqual(["São Luiz do Paraitinga, SP", "Monte Verde, MG", "Grão-Pará, SC"]);
  // municípios pequenos colados numa cidade grande continuam com o próprio nome
  const n = await page.evaluate(() => ({ municipios: CDB.filter(c => c[6] === 0).length, embu: placeOf(-23.6489, -46.8522).city, guaruja: placeOf(-23.9935, -46.2564).label,
    ilhabela: placeOf(-23.778, -45.358).city, cumbica: placeOf(-23.43, -46.48).city, itaquera: placeOf(-23.54, -46.45).city, barra: placeOf(-23.0, -43.36).city }));
  expect(n.municipios).toBeGreaterThanOrEqual(5570);
  expect(n).toMatchObject({ embu: "Embu das Artes", guaruja: "Guarujá, SP", ilhabela: "Ilhabela", cumbica: "Guarulhos", itaquera: "São Paulo", barra: "Rio de Janeiro" });
  semErros(erros);
});

test("rótulos do mapa não mostram bairros como cidade", async ({ page }) => {
  const erros = await abrir(page, { aba: "mapa", prefs: { "pv-mapa": { style: "simples" } } });
  await page.evaluate(() => { MapView.gm.map.setView([45.43, 12.34], 13, { animate: false }); });
  await expect.poll(() => page.locator("#mapEl .pv-lbl").count()).toBeGreaterThan(0);
  const rot = await page.locator("#mapEl .pv-lbl").allTextContents();
  expect(rot).toContain("Veneza");
  expect(rot).not.toContain("Giudecca");
  expect(rot).not.toContain("Lido");
  semErros(erros);
});
