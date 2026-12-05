// Live Photos: foto e vídeo curto com o mesmo nome e horário viram um item só
import { test, expect } from "@playwright/test";
import { abrir, abrirPasta, pasta, semErros, toast } from "./ajuda.mjs";

test("junta foto e vídeo com o mesmo nome e horário, com selo Live", async ({ page }) => {
  const erros = await abrir(page);
  await abrirPasta(page, pasta("Live"), 6);
  const r = await page.evaluate(() => ({ V: state.V.map(p => p.name).sort(), live: state.photos.filter(p => p.live).map(p => p.name + "+" + p.live.name).sort() }));
  expect(r.live).toEqual(["IMG_1234.JPG+IMG_1234.MOV", "IMG_1236.JPG+IMG_1236.MOV"]);
  expect(r.V).toEqual(["IMG_1234.JPG", "IMG_1235.JPG", "IMG_1235.MOV", "IMG_1236.JPG"]);
  await expect(page.locator("#timeline .tile .bdg .live")).toHaveCount(2);
  await expect(page.locator("#n-linha")).toHaveText("4");

  const id = await page.evaluate(() => state.photos.find(p => p.name === "IMG_1234.JPG").id);
  await page.click(`#timeline .tile[data-open="${id}"]`);
  await expect(page.locator("#lbLive")).toBeVisible();
  await expect(page.locator("#lbMeta")).toContainText("Live Photo");
  await expect(page.locator("#lbMeta")).toContainText("Live/IMG_1234.MOV");
  // o .MOV de teste não é um vídeo de verdade: avisa e volta para a foto
  await page.keyboard.press("l");
  await expect(toast(page)).toContainText("não conseguiu tocar o movimento");
  await expect(page.locator("#lbImg")).toBeVisible();
  const outra = await page.evaluate(() => state.photos.find(p => p.name === "IMG_1235.JPG").id);
  await page.evaluate(id => { LB.i = LB.list.findIndex(p => p.id === id); LB.show(); }, outra);
  await expect(page.locator("#lbLive")).toBeHidden();
  semErros(erros);
});

test("tocar o movimento mostra o vídeo e volta para a foto no fim", async ({ page }) => {
  await abrir(page);
  // cria no próprio navegador uma foto e um vídeo WebM de 1 s com o mesmo nome
  await page.evaluate(async () => {
    const c = document.createElement("canvas"); c.width = 320; c.height = 240; const g = c.getContext("2d");
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: "video/webm" }), parts = [];
    rec.ondataavailable = e => parts.push(e.data);
    const fim = new Promise(r => rec.onstop = r); rec.start();
    const t0 = performance.now();
    await new Promise(r => { const f = () => { const t = performance.now() - t0; g.fillStyle = `hsl(${t / 3},70%,50%)`; g.fillRect(0, 0, 320, 240); if (t < 1000) requestAnimationFrame(f); else r(); }; f(); });
    rec.stop(); await fim;
    const foto = await new Promise(r => c.toBlob(r, "image/jpeg", .9)), quando = Date.now();
    await importFiles([new File([foto], "IMG_9000.JPG", { lastModified: quando }), new File(parts, "IMG_9000.MOV", { lastModified: quando })]);
  });
  expect(await page.evaluate(() => state.V.length)).toBe(1);
  await page.click("#timeline .tile >> nth=0");
  /* o vídeo de teste tem 1 s: guarda o estado no instante em que começa a tocar e quando termina */
  await page.evaluate(() => { window.__live = []; const v = document.getElementById("lbVid");
    v.addEventListener("playing", () => __live.push(["tocando", !v.hidden, document.getElementById("lbImg").hidden, document.getElementById("lbLive").getAttribute("aria-pressed")]));
    v.addEventListener("ended", () => __live.push(["fim"])); });
  await page.click("#lbLive");
  await expect.poll(() => page.evaluate(() => __live.map(x => x[0]).join(" ")), { timeout: 15000 }).toContain("tocando");
  expect(await page.evaluate(() => __live.find(x => x[0] === "tocando").slice(1))).toEqual([true, true, "true"]);
  await expect(page.locator("#lbImg")).toBeVisible({ timeout: 10000 });
  await expect(page.locator("#lbLive")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#lbVid")).toBeHidden();
});
