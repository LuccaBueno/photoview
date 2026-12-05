// Visualizador: navegação por toda a lista da vista atual
import { test, expect } from "@playwright/test";
import { abrir, ir, semErros } from "./ajuda.mjs";

test("setas percorrem toda a lista filtrada da linha do tempo, não só o dia", async ({ page }) => {
  const erros = await abrir(page);
  const { total, dia } = await page.evaluate(() => ({ total: state.V.length, dia: ord(state.V).filter(p => dayKey(p.date) === dayKey(ord(state.V)[0].date)).length }));
  await page.click("#timeline .tile >> nth=0");
  await expect(page.locator("#lbPos")).toHaveText(`1 de ${total}`);
  for (let i = 0; i < dia + 2; i++) await page.keyboard.press("ArrowRight");
  await expect(page.locator("#lbPos")).toHaveText(`${dia + 3} de ${total}`);
  expect(await page.evaluate(() => LB.list[LB.i] === ord(state.V)[LB.i])).toBe(true);
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#lbPos")).toHaveText(`${dia + 2} de ${total}`);
  await page.keyboard.press("Escape");

  // com filtro: só as fotos filtradas, na mesma ordem da tela
  await page.fill("#fQ", "2022");
  await page.keyboard.press("Enter");
  const n = await page.evaluate(() => state.V.length);
  await page.click("#timeline .tile >> nth=0");
  await expect(page.locator("#lbPos")).toHaveText(`1 de ${n}`);
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#lbPos")).toHaveText(`${n} de ${n}`);
  expect(await page.evaluate(() => LB.list.every(p => p.date.getFullYear() === 2022))).toBe(true);
  semErros(erros);
});

test("em Neste dia as setas passam de um ano para o outro", async ({ page }) => {
  await abrir(page);
  await ir(page, "neste-dia");
  await page.fill("#odDate", "2026-01-05");
  await page.dispatchEvent("#odDate", "change");
  const n = await page.evaluate(() => state.V.filter(p => p.date.getMonth() === 0 && p.date.getDate() === 5).length);
  await page.click("#odList .tile >> nth=0");
  await expect(page.locator("#lbPos")).toHaveText(`1 de ${n}`);
  const anos = new Set();
  for (let i = 0; i < n; i++) { anos.add(await page.evaluate(() => LB.list[LB.i].date.getFullYear())); await page.keyboard.press("ArrowRight"); }
  expect([...anos].sort()).toEqual([2020, 2026]);
});
