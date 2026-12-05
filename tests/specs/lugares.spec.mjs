// Nomes de lugar e rótulos do mapa: bairros e ilhas contam como a cidade principal
import { test, expect } from "@playwright/test";
import { abrir, abrirPasta, pasta, semErros } from "./ajuda.mjs";

test("bairros viram a cidade principal; cidades vizinhas grandes mantêm o nome", async ({ page }) => {
  const erros = await abrir(page);
  const nomes = await page.evaluate(() => Object.fromEntries([
    ["giudecca", 45.4245, 12.3205], ["lido", 45.4185, 12.37], ["veneza", 45.437, 12.333], ["niteroi", -22.883, -43.104],
    ["guarulhos", -23.454, -46.534], ["rio", -22.97, -43.19], ["sp", -23.55, -46.63], ["pinda", -22.92, -45.46], ["almada", 38.68, -9.157]
  ].map(([k, la, lo]) => [k, placeOf(la, lo).city])));
  expect(nomes).toMatchObject({ giudecca: "Veneza", lido: "Veneza", veneza: "Veneza", niteroi: "Niterói", guarulhos: "Guarulhos", rio: "Rio de Janeiro", sp: "São Paulo", pinda: "Pindamonhangaba" });
  semErros(erros);
});

test("fotos na Giudecca e no Lido aparecem como Veneza", async ({ page }) => {
  await abrir(page);
  await abrirPasta(page, pasta("Viagem"), 15);
  const r = await page.evaluate(() => state.photos.filter(p => /veneza|lido/.test(p.name)).map(p => p.place.label));
  expect(r).toEqual(["Veneza, Itália", "Veneza, Itália"]);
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
