// Números: a grade de cartões não deixa um cartão sozinho numa linha
import { test, expect } from "@playwright/test";
import { abrir, semErros } from "./ajuda.mjs";

/* agrupa os cartões por linha (mesma altura na tela) */
const linhas = (page, sel) => page.evaluate(sel => {
  const box = document.querySelector(sel), W = box.clientWidth, rows = new Map();
  for (const el of box.children) { const r = el.getBoundingClientRect(), k = Math.round(r.top); if (!rows.has(k)) rows.set(k, []); rows.get(k).push(r.width / W); }
  return [...rows.values()];
}, sel);

for (const w of [1500, 1400, 1200, 1100, 1000, 900, 800, 600, 420, 375]) {
  test(`cartões equilibrados com ${w} px de largura`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    const erros = await abrir(page, { aba: "numeros" });
    await expect(page.locator(".kpi")).toHaveCount(7);
    const kpis = await linhas(page, "#stats .kpis");
    expect(kpis.flat()).toHaveLength(7);
    for (const r of kpis) expect(r.length, `linha de números com ${w}px: ${JSON.stringify(kpis.map(x => x.length))}`).toBeGreaterThan(1);
    const sizes = kpis.map(r => r.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    /* painéis: se algum ficar sozinho, ele ocupa a linha inteira */
    for (const r of await linhas(page, "#stats .charts")) if (r.length === 1) expect(r[0]).toBeGreaterThan(.95);
    semErros(erros);
  });
}

test("continua equilibrado ao mudar o tamanho da janela", async ({ page }) => {
  await abrir(page, { aba: "numeros" });
  await page.setViewportSize({ width: 1050, height: 900 });
  await expect.poll(async () => (await linhas(page, "#stats .kpis")).every(r => r.length > 1)).toBe(true);
  await page.setViewportSize({ width: 1460, height: 900 });
  await expect.poll(async () => (await linhas(page, "#stats .kpis")).every(r => r.length > 1)).toBe(true);
});
