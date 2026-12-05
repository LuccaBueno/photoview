// Retrospectiva do ano (página e imagem PNG) e "Gravar vídeo" na viagem no tempo
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { abrir, ir, semErros } from "./ajuda.mjs";

const pngTamanho = b => ({ ok: b.slice(1, 4).toString() === "PNG", w: b.readUInt32BE(16), h: b.readUInt32BE(20) });

test("monta a retrospectiva do ano e salva como PNG", async ({ page }) => {
  const erros = await abrir(page, { aba: "numeros" });
  await page.click("#btnRetro");
  await expect(page.locator("#retro")).toBeVisible();
  await expect(page.locator("#rtYear")).toHaveValue("2026");
  await page.selectOption("#rtYear", "2025");
  await expect(page.locator("#rtTitle")).toHaveText("2025");
  const esperado = await page.evaluate(() => { const ps = state.V.filter(p => p.date.getFullYear() === 2025);
    return { fotos: ps.filter(p => !p.video).length, dias: new Set(ps.map(p => dayKey(p.date))).size, viagens: state.trips.filter(t => t.a.getFullYear() === 2025 || t.b.getFullYear() === 2025).length }; });
  const kpis = await page.locator(".rtkpis .kpi b").allTextContents();
  expect(kpis[0]).toBe(String(esperado.fotos));
  expect(kpis[2]).toBe(String(esperado.dias));
  await expect(page.locator(".rtsec .triplist button")).toHaveCount(esperado.viagens);
  await expect(page.locator(".rtbest .tile")).toHaveCount(9);
  // as melhores fotos não incluem prints, a foto borrada nem a escura
  const melhores = await page.evaluate(() => Retro.data.best.map(p => ({ print: isScreenshot(p), s: p.q.s, b: p.q.b })));
  expect(melhores.every(m => !m.print && m.s >= 8 && m.b >= 40)).toBe(true);
  // favorita entra entre as melhores
  const fav = await page.evaluate(() => { const p = state.V.find(p => p.date.getFullYear() === 2025 && !p.video && !isScreenshot(p) && !Retro.data.best.includes(p) && p.q && p.q.s >= 8 && p.q.b >= 40); Lib.setFav([p], true); return p.id; });
  await page.selectOption("#rtYear", "2024"); await page.selectOption("#rtYear", "2025");
  await expect.poll(() => page.evaluate(id => Retro.data && Retro.data.y === 2025 && Retro.data.best.some(p => p.id === id), fav)).toBe(true);

  const [down] = await Promise.all([page.waitForEvent("download"), page.click("#rtPng")]);
  expect(down.suggestedFilename()).toBe("photoview-retrospectiva-2025.png");
  const png = pngTamanho(fs.readFileSync(await down.path()));
  expect(png.ok).toBe(true);
  expect(png.w).toBe(1080);
  expect(png.h).toBeGreaterThan(1500);
  await page.keyboard.press("Escape");
  await expect(page.locator("#retro")).toBeHidden();
  semErros(erros);
});

test("cartão do ano abre a retrospectiva daquele ano", async ({ page }) => {
  await abrir(page);
  await page.click('#grpSeg [data-g="ano"]');
  await page.click('[data-retro="2022"]');
  await expect(page.locator("#rtTitle")).toHaveText("2022");
  await page.click(".rtbest .tile >> nth=0");
  await expect(page.locator("#lb")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#lb")).toBeHidden();
  await expect(page.locator("#retro")).toBeVisible();
});

test("viagem no tempo: Gravar vídeo exporta a reprodução em WebM", async ({ page }) => {
  const erros = await abrir(page, { aba: "viagem" });
  await page.selectOption("#scPace", "h1");
  await page.selectOption("#pSpeed", "350");
  const n = await page.evaluate(() => Trip.L.length);
  expect(n).toBeGreaterThan(0);
  const [down] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.click("#pRec")]);
  expect(down.suggestedFilename()).toMatch(/^photoview-viagem-.*\.webm$/);
  const b = fs.readFileSync(await down.path());
  expect(b.slice(0, 4).toString("hex")).toBe("1a45dfa3");   // começo de todo arquivo WebM
  expect(b.length).toBeGreaterThan(5000);
  await expect(page.locator("#pRec")).toHaveText("Gravar vídeo");
  semErros(erros);
});
