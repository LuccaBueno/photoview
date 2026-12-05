// Mapa, viagem no tempo, favoritos, álbuns e apresentação
import { test, expect } from "@playwright/test";
import { abrir, ir, semErros, toast } from "./ajuda.mjs";

test("mapa: pontos, configuração e filtro por área", async ({ page }) => {
  const erros = await abrir(page, { aba: "mapa" });
  await expect(page.locator("#mapEl .leaflet-marker-icon").first()).toBeVisible();
  await page.click("#btnCfg");
  await expect(page.locator("#mapCfg")).toBeVisible();
  await page.click('[data-style="simples"]');
  expect(await page.evaluate(() => MapView.gm.key)).toBe("simples");
  await page.keyboard.press("Escape");
  const total = await page.evaluate(() => state.V.length);
  await page.evaluate(() => { MapView.gm.map.setView([41.89, 12.49], 11, { animate: false }); });
  await page.click("#btnArea");
  await expect.poll(() => page.evaluate(() => state.V.length)).toBeLessThan(total);
  await expect(page.locator("#fChips")).toContainText("Área do mapa");
  semErros(erros);
});

test("viagem no tempo reproduz e avança", async ({ page }) => {
  const erros = await abrir(page, { aba: "viagem" });
  await expect(page.locator("#tWhen")).not.toBeEmpty();
  await page.selectOption("#pSpeed", "350");
  await page.click("#pPlay");
  await expect.poll(() => page.evaluate(() => Trip.i), { timeout: 5000 }).toBeGreaterThan(1);
  await page.keyboard.press(" ");
  expect(await page.evaluate(() => Trip.timer)).toBeNull();
  semErros(erros);
});

test("favoritos, álbum e apresentação", async ({ page }) => {
  const erros = await abrir(page);
  await page.click("#timeline .tile >> nth=0");
  await page.click("#lbFav");
  await page.click("#lbAlb");
  await page.fill("#albNewName", "Praias");
  await page.click("#albNewGo");
  await expect(toast(page)).toContainText("Praias");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await ir(page, "albuns");
  await expect(page.locator(".acard")).toHaveCount(2);
  expect(await page.evaluate(() => [JSON.parse(localStorage.getItem("pv-favoritos")).length, JSON.parse(localStorage.getItem("pv-albuns"))[0].name])).toEqual([1, "Praias"]);
  await page.click('[data-alb-show="__fav"]');
  await expect(page.locator("#show")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#show")).toBeHidden();
  semErros(erros);
});

test("neste dia e números", async ({ page }) => {
  const erros = await abrir(page, { aba: "numeros" });
  await expect(page.locator(".kpi")).toHaveCount(7);
  await ir(page, "neste-dia");
  await page.fill("#odDate", "2026-01-05");
  await page.dispatchEvent("#odDate", "change");
  await expect(page.locator("#odList .ago")).toHaveCount(2);   // 2026 (Roma) e 2020 (Paraty)
  semErros(erros);
});

test("mini mapa da viagem no estilo Simples não aproxima além do nível 8", async ({ page }) => {
  const erros = await abrir(page, { aba: "viagem", prefs: { "pv-mapa": { style: "simples" } } });
  await expect.poll(() => page.evaluate(() => Trip.gm && Trip.gm.key)).toBe("simples");
  expect(await page.evaluate(() => Trip.gm.map.getMaxZoom())).toBe(8);
  await page.selectOption("#pSpeed", "350");
  await page.click("#pPlay");
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(400); expect(await page.evaluate(() => Trip.gm.map.getZoom())).toBeLessThanOrEqual(8); }
  await page.evaluate(() => { Trip.stop(); Trip.gm.map.stop(); });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { Trip.gm.map.setView([41.9, 12.5], 15, { animate: false }); });
  expect(await page.evaluate(() => Trip.gm.map.getZoom())).toBe(8);
  // outro estilo: volta a aproximar normalmente
  await page.evaluate(() => { MapCfg.style = "claro"; MapView.applyCfg(true); });
  expect(await page.evaluate(() => Trip.gm.map.getMaxZoom())).toBe(19);
  semErros(erros);
});
