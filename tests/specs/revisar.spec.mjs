// Revisar: sequências quase iguais, fotos borradas e escuras; nada é apagado
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { abrir, abrirPasta, pasta, semErros, toast } from "./ajuda.mjs";

const pronto = page => page.waitForFunction(() => !Review.busy && Review.res);

test("encontra a sequência, a foto borrada e a escura; favorita a melhor e baixa a planilha", async ({ page }) => {
  const erros = await abrir(page);
  await abrirPasta(page, pasta("Revisar"), 6);
  await page.keyboard.press("7");
  await expect(page.locator("#view-revisar")).toBeVisible();
  await pronto(page);
  await expect(page.locator(".rvk b")).toHaveText(["1", "1", "1"]);
  await expect(page.locator(".rvseq")).toHaveCount(1);
  await expect(page.locator(".rvseq .tile")).toHaveCount(3);
  const melhor = await page.evaluate(() => Review.res.seqs[0].best.name);
  expect(["IMG_20250705_150000.jpg", "IMG_20250705_150002.jpg"]).toContain(melhor);   // a borrada da sequência nunca é a melhor
  await expect(page.locator(".rvseq .tile.best .bestb")).toHaveText("Melhor");
  expect(await page.evaluate(() => [Review.res.blur.map(p => p.name), Review.res.dark.map(p => p.name)])).toEqual([["IMG_20250705_151500.jpg"], ["IMG_20250705_203000.jpg"]]);

  // abrir uma foto da sequência percorre só a sequência
  await page.click(".rvseq .tile >> nth=1");
  await expect(page.locator("#lbPos")).toHaveText("2 de 3");
  await page.keyboard.press("Escape");

  await page.click("[data-rv-fav='0']");
  await expect(toast(page)).toContainText("virou favorita");
  expect(await page.evaluate(() => Lib.isFav(Review.res.seqs[0].best))).toBe(true);
  await expect(page.locator("[data-rv-fav='0']")).toHaveText("Melhor já é favorita");

  const [down] = await Promise.all([page.waitForEvent("download"), page.click("#rvCsv")]);
  const linhas = fs.readFileSync(await down.path(), "utf8").trim().split("\r\n");
  expect(linhas[0]).toContain('"Tipo";"Grupo";"Arquivo";"Data";"Caminho";"Nitidez";"Brilho";"Sugestão"');
  expect(linhas).toHaveLength(6);
  expect(linhas.filter(l => l.includes("melhor da sequência"))).toHaveLength(1);
  expect(linhas.some(l => l.startsWith('"Borrada"') && l.includes("IMG_20250705_151500.jpg"))).toBe(true);
  expect(linhas.some(l => l.startsWith('"Escura"') && l.includes("IMG_20250705_203000.jpg"))).toBe(true);

  // nada sumiu
  expect(await page.evaluate(() => state.photos.length)).toBe(6);
  semErros(erros);
});

test("fotos de exemplo também têm o que revisar e os filtros valem", async ({ page }) => {
  await abrir(page, { aba: "revisar" });
  await pronto(page);
  expect(await page.evaluate(() => [Review.res.seqs.length, Review.res.seqs[0].length, Review.res.blur.length, Review.res.dark.length])).toEqual([1, 3, 1, 1]);
  await page.fill("#fQ", "2024");
  await page.keyboard.press("Enter");
  await pronto(page);
  await expect(page.locator(".rvk b")).toHaveText(["0", "0", "0"]);
});

test.describe("celular", () => {
  test.use({ viewport: { width: 375, height: 800 }, isMobile: true, hasTouch: true });
  test("os três números do resumo ficam na mesma linha e as 7 abas cabem na barra", async ({ page }) => {
    await abrir(page, { aba: "revisar" });
    await pronto(page);
    const topos = await page.locator(".rvk").evaluateAll(es => es.map(e => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(topos).size).toBe(1);
    const abas = await page.locator(".rail .tab").evaluateAll(es => es.map(e => { const r = e.getBoundingClientRect(); return r.right <= innerWidth + 1 && r.width > 40; }));
    expect(abas).toEqual(Array(7).fill(true));
  });
});
