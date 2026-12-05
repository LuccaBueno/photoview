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

const centro = page => page.locator("#lbImg").evaluate(i => { const r = i.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });

test("zoom com a roda do mouse, duplo clique e arrastar quando ampliada", async ({ page }) => {
  const erros = await abrir(page);
  await page.click("#timeline .tile >> nth=0");
  const c = await centro(page);
  await page.mouse.move(c.x + 50, c.y);
  await page.mouse.wheel(0, -400);
  await expect.poll(() => page.evaluate(() => Zoom.s)).toBeGreaterThan(1.5);
  expect(await page.locator("#lbImg").evaluate(i => i.style.transform)).toContain("scale(");
  // arrastar move a foto e não fecha nem troca de foto
  const x0 = await page.evaluate(() => Zoom.x);
  await page.mouse.down(); await page.mouse.move(c.x - 80, c.y + 20, { steps: 5 }); await page.mouse.up();
  expect(await page.evaluate(() => Zoom.x)).not.toBe(x0);
  await expect(page.locator("#lb")).toBeVisible();
  expect(await page.evaluate(() => LB.i)).toBe(0);
  // duplo clique volta ao normal e amplia de novo
  await page.mouse.dblclick(c.x, c.y);
  await expect.poll(() => page.evaluate(() => Zoom.s)).toBe(1);
  await page.waitForTimeout(700);   // senão o navegador conta como clique triplo
  await page.mouse.dblclick(c.x, c.y);
  await expect.poll(() => page.evaluate(() => Zoom.s)).toBe(2.5);
  // trocar de foto volta ao tamanho normal; teclas + e 0
  await page.keyboard.press("ArrowRight");
  expect(await page.evaluate(() => Zoom.s)).toBe(1);
  await page.keyboard.press("+");
  expect(await page.evaluate(() => Zoom.s)).toBeCloseTo(1.6);
  await page.keyboard.press("0");
  expect(await page.evaluate(() => Zoom.s)).toBe(1);
  semErros(erros);
});

test("mini mapa no painel e painel recolhível", async ({ page }) => {
  const erros = await abrir(page);
  const id = await page.evaluate(() => ord(state.V).find(p => p.lat != null).id);
  await page.evaluate(id => LB.open(id, ord(state.V)), id);
  await expect(page.locator("#lbMini")).toBeVisible();
  await expect(page.locator("#lbMini .leaflet-container, #lbMini.leaflet-container")).toHaveCount(1);
  const r = await page.evaluate(id => { const p = state.byId.get(id), c = LB.gm.map.getCenter(); return [Math.abs(c.lat - p.lat) < .01, Math.abs(c.lng - p.lon) < .01]; }, id);
  expect(r).toEqual([true, true]);
  // sem local: sem mini mapa
  const sem = await page.evaluate(() => ord(state.V).find(p => !loc(p)).id);
  await page.evaluate(id => { LB.i = LB.list.findIndex(p => p.id === id); LB.show(); }, sem);
  await expect(page.locator("#lbMini")).toBeHidden();
  // recolher o painel (tecla I), lembrado na próxima foto aberta
  await page.keyboard.press("i");
  await expect(page.locator("#lbAside")).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("pv-painel"))).toBe("false");
  await page.keyboard.press("Escape");
  await page.click("#timeline .tile >> nth=1");
  await expect(page.locator("#lbAside")).toBeHidden();
  await page.click("#lbPanel");
  await expect(page.locator("#lbAside")).toBeVisible();
  // clicar no mini mapa abre o mapa grande na foto
  await page.evaluate(id => { LB.i = LB.list.findIndex(p => p.id === id); LB.show(); }, id);
  await page.click("#lbMini");
  await expect(page.locator("#view-mapa")).toBeVisible();
  semErros(erros);
});

test.describe("celular", () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  /* simula um dedo deslizando sobre a foto */
  const deslizar = (page, dx, dy) => page.evaluate(([dx, dy]) => {
    const pic = document.querySelector("#lb .pic"), r = document.getElementById("lbImg").getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2, ev = (t, cx, cy) => pic.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: "touch", clientX: cx, clientY: cy, bubbles: true, isPrimary: true }));
    ev("pointerdown", x, y); for (let k = 1; k <= 5; k++) ev("pointermove", x + dx * k / 5, y + dy * k / 5); ev("pointerup", x + dx, y + dy);
  }, [dx, dy]);
  test("deslizar troca de foto e deslizar para baixo fecha", async ({ page }) => {
    await abrir(page);
    await page.click("#timeline .tile >> nth=0");
    await deslizar(page, -150, 10);
    expect(await page.evaluate(() => LB.i)).toBe(1);
    await deslizar(page, 150, -5);
    expect(await page.evaluate(() => LB.i)).toBe(0);
    await deslizar(page, 0, 200);
    await expect(page.locator("#lb")).toBeHidden();
  });
});
