// Pessoas: fotos agrupadas por rosto, tudo no navegador. Vem desligada; ativar e apagar tudo
import { test, expect } from "@playwright/test";
import { abrir, ir, semErros, toast } from "./ajuda.mjs";

test("vem desligada, explica a privacidade e não baixa nada até ativar", async ({ page }) => {
  const pedidos = [];
  page.on("request", r => { if (/face-api|human/.test(r.url())) pedidos.push(r.url()); });
  const erros = await abrir(page, { aba: "pessoas" });
  await expect(page.locator("#view-pessoas")).toBeVisible();
  await expect(page.locator(".pplintro")).toContainText("Roda só neste computador.");
  await expect(page.locator(".pplintro")).toContainText("Nada é enviado.");
  await expect(page.locator(".pplintro")).toContainText("Os dados ficam no navegador.");
  await expect(page.locator("#pplOn")).toHaveText("Ativar Pessoas");
  await expect(page.locator("#pplWipe")).toBeHidden();
  expect(await page.evaluate(() => People.on)).toBe(false);
  await ir(page, "linha"); await page.keyboard.press("8");
  await expect(page.locator("#view-pessoas")).toBeVisible();
  expect(pedidos).toEqual([]);
  semErros(erros);
});

test("ativar fica salvo em pv-pessoas; apagar tudo limpa o navegador e desliga", async ({ page }) => {
  const erros = await abrir(page, { aba: "pessoas" });
  await page.click("#pplOn");
  await expect(toast(page)).toContainText("Pessoas ativada");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("pv-pessoas")).on)).toBe(true);
  await page.reload();
  await page.waitForFunction(() => typeof People !== "undefined" && People.on);
  await expect(page.locator("#pplWipe")).toBeVisible();
  await page.click("#pplWipe");
  await expect(page.locator("#dlgT")).toHaveText("Apagar todos os dados de rostos?");
  await page.click("#dlgOk");
  await expect(toast(page)).toContainText("Dados de rostos apagados");
  expect(await page.evaluate(() => localStorage.getItem("pv-pessoas"))).toBeNull();
  await expect(page.locator(".pplintro")).toBeVisible();
  await expect(page.locator("#pplWipe")).toBeHidden();
  semErros(erros);
});
