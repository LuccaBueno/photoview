// Fotos de exemplo, abas, tema, atalhos, busca e filtros
import { test, expect } from "@playwright/test";
import { abrir, semErros, toast } from "./ajuda.mjs";

test("abre com as fotos de exemplo e a linha do tempo virtual", async ({ page }) => {
  const erros = await abrir(page);
  const info = await page.evaluate(() => ({ n: state.photos.length, V: state.V.length, viagens: state.trips.length, tiles: document.querySelectorAll("#timeline .tile").length }));
  expect(info.V).toBeGreaterThan(100);
  expect(info.viagens).toBeGreaterThan(2);
  expect(info.tiles).toBeGreaterThan(10);
  expect(info.tiles).toBeLessThan(info.V);   // só o que está perto da tela é criado
  await expect(page.locator("#n-linha")).toHaveText(/\d+/);
  semErros(erros);
});

test("cartão inicial, faixa e preferência salva", async ({ page }) => {
  await abrir(page, { inicio: "cartao" });
  await expect(page.locator("#welcome")).toBeVisible();
  await page.click("#wSample");
  await expect(page.locator("#welcome")).toBeHidden();
  await expect(page.locator("#notice")).toBeVisible();
  await page.click("#noticeClose");
  await expect(page.locator("#notice")).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("pv-inicio"))).toBe('"oculto"');
});

test("abas pelo teclado, tema e lista de atalhos", async ({ page }) => {
  const erros = await abrir(page);
  await page.keyboard.press("2");
  await expect(page.locator("#view-mapa")).toBeVisible();
  await page.keyboard.press("3");
  await expect(page.locator("#view-viagem")).toBeVisible();
  await page.keyboard.press("6");
  await expect(page.locator("#view-numeros")).toBeVisible();
  await page.keyboard.press("1");
  await expect(page.locator("#view-linha")).toBeVisible();
  await page.keyboard.press("t");
  expect(await page.evaluate(() => [Theme.pref, localStorage.getItem("pv-tema")])).toEqual(["auto", '"auto"']);
  await page.click("#btnTheme");
  await page.click('[data-theme-set="claro"]');
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.keyboard.press("?");
  await expect(page.locator("#keysDlg")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#keysDlg")).toBeHidden();
  semErros(erros);
});

test("agrupar, tamanho das miniaturas e ordem", async ({ page }) => {
  await abrir(page);
  await page.click('#grpSeg [data-g="ano"]');
  await expect(page.locator(".ycard").first()).toBeVisible();
  await page.click('#grpSeg [data-g="mes"]');
  await expect(page.locator(".mcard").first()).toBeVisible();
  await page.click('#grpSeg [data-g="momento"]');
  await expect(page.locator("#timeline .dayhead").first()).toBeVisible();
  await page.click('#grpSeg [data-g="dia"]');
  const antes = await page.evaluate(() => state.size);
  await page.click("#zoomIn");
  await expect.poll(() => page.evaluate(() => state.size)).toBe(antes + 1);
  await page.click("#btnMore");
  await page.click('[data-ord="asc"]');
  const primeira = await page.evaluate(() => +document.querySelector("#timeline .tile").dataset.open);
  expect(await page.evaluate(id => state.byId.get(id).date.getFullYear(), primeira)).toBe(2019);
});

test("busca e filtros com etiquetas removíveis", async ({ page }) => {
  const erros = await abrir(page);
  const total = await page.evaluate(() => state.V.length);
  await page.fill("#fQ", "roma");
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => state.V.length)).toBeLessThan(total);
  expect(await page.evaluate(() => state.V.every(p => /Roma/.test(loc(p).place.label)))).toBe(true);
  await expect(page.locator("#fChips .fchip")).toHaveCount(1);
  await page.click("#fChips [data-rmf='0']");
  await expect.poll(() => page.evaluate(() => state.V.length)).toBe(total);
  await page.click("#btnFilters");
  await page.click("label.chip:has(input[data-per='tarde'])");
  await expect(page.locator("#fBadge")).toHaveText("1");
  expect(await page.evaluate(() => state.V.every(p => p.date.getHours() >= 12 && p.date.getHours() < 18))).toBe(true);
  await page.click("#fClear");
  await expect(page.locator("#fBadge")).toBeHidden();
  semErros(erros);
});

test("seleção e ajuste de datas", async ({ page }) => {
  await abrir(page);
  await page.keyboard.press("s");
  await expect(page.locator("#selbar")).toBeVisible();
  const id = await page.evaluate(() => +document.querySelector("#timeline .tile").dataset.open);
  await page.click(`#timeline .tile[data-open="${id}"]`);
  await expect(page.locator("#selN")).toHaveText("1 selecionada");
  await page.fill("#adjH", "2");
  await page.click("#adjApply");
  await expect(toast(page)).toContainText("ajustadas");
  expect(await page.evaluate(id => { const p = state.byId.get(id); return (p.date - p.origDate) / 36e5; }, id)).toBe(2);
});
