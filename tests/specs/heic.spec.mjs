// HEIC: convertido no navegador só quando a foto é exibida (visualizador, apresentação e viagem)
import { test, expect } from "@playwright/test";
import { abrir, abrirPasta, ir, pasta, semErros } from "./ajuda.mjs";

const LIB = "https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js";
/* conversor de mentira: devolve um JPEG 800×600 e conta as chamadas */
const FALSO = `window.__heic = 0; window.heic2any = async ({ blob }) => { window.__heic++;
  const c = document.createElement("canvas"); c.width = 800; c.height = 600; const g = c.getContext("2d");
  g.fillStyle = "#c33"; g.fillRect(0, 0, 800, 600); g.fillStyle = "#fff"; g.fillRect(100, 100, 200, 120);
  return new Promise(r => c.toBlob(r, "image/jpeg", .9)); };`;

test("a biblioteca só é baixada quando há HEIC para mostrar", async ({ page }) => {
  const pedidos = [];
  page.on("request", r => { if (r.url().includes("heic2any")) pedidos.push(r.url()); });
  await abrir(page);
  await ir(page, "viagem"); await ir(page, "linha");
  expect(pedidos).toEqual([]);
});

test("visualizador, apresentação e viagem mostram o HEIC em tamanho real", async ({ page }) => {
  let baixou = 0;
  await page.route(LIB, r => { baixou++; r.fulfill({ contentType: "text/javascript", body: FALSO }); });
  const erros = await abrir(page);
  await abrirPasta(page, pasta("HEIC"), 2);
  // miniatura convertida quando aparece na linha do tempo
  await expect.poll(() => page.evaluate(() => state.photos.every(p => p.thumb))).toBe(true);

  await page.click("#timeline .tile >> nth=0");
  await expect(page.locator("#lbNote")).toBeHidden();
  await expect.poll(() => page.locator("#lbImg").evaluate(i => i.naturalWidth)).toBe(800);
  await expect(page.locator("#lbMeta")).not.toContainText("Aviso");
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => page.evaluate(() => LB.i)).toBe(1);
  await expect.poll(() => page.locator("#lbImg").evaluate(i => i.naturalWidth)).toBe(800);

  await page.click("#lbShow");
  await expect(page.locator("#show")).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.getElementById(Show.front).naturalWidth)).toBe(800);
  await page.keyboard.press("Escape");

  await ir(page, "viagem");
  await page.selectOption("#scPace", "all");
  await expect.poll(() => page.evaluate(() => document.getElementById(Trip.front).naturalWidth)).toBe(800);
  expect(baixou).toBe(1);
  semErros(erros);
});

test("sem a biblioteca, mostra o aviso e a miniatura", async ({ page }) => {
  await page.route(LIB, r => r.abort());
  await abrir(page);
  await abrirPasta(page, pasta("HEIC"), 2);
  await page.click("#timeline .tile >> nth=0");
  await expect(page.locator("#lbMeta")).toContainText("Não foi possível converter esta foto HEIC");
});
