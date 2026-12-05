// Abrir uma pasta de fotos geradas: datas, GPS, lugares, viagens, visualizador e planilha
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { abrir, abrirPasta, pasta, semErros, toast } from "./ajuda.mjs";

test("lê data e GPS do EXIF, data do nome e encontra a viagem", async ({ page }) => {
  const erros = await abrir(page);
  await abrirPasta(page, pasta("Viagem"), 14);
  await expect(toast(page)).toContainText("14 arquivos lidos");
  const r = await page.evaluate(() => {
    const by = n => state.photos.find(p => p.name === n);
    const a = by("IMG_20250310_11.jpg"), s = by("Screenshot_20230105_101500.jpg");
    return { n: state.photos.length, src: a.dateSource, quando: a.date.toISOString(), lugar: a.place.label, cam: camName(a),
      print: [s.dateSource, s.date.getFullYear(), s.date.getMonth(), s.date.getHours()], viagens: state.trips.map(t => t.name) };
  });
  expect(r.n).toBe(14);
  expect(r.src).toBe("EXIF da câmera");
  expect(r.quando).toBe("2025-03-10T13:00:00.000Z");
  expect(r.lugar).toBe("Roma, Itália");
  expect(r.cam).toBe("Samsung Galaxy Teste");
  expect(r.print).toEqual(["nome do arquivo", 2023, 0, 10]);
  expect(r.viagens).toContain("Itália");
  semErros(erros);
});

test("visualizador mostra os dados da foto", async ({ page }) => {
  await abrir(page);
  await abrirPasta(page, pasta("Viagem"), 14);
  await page.click("#timeline .tile >> nth=0");
  await expect(page.locator("#lb")).toBeVisible();
  await expect(page.locator("#lbMeta")).toContainText("Data vinda de");
  await expect(page.locator("#lbImg")).toHaveJSProperty("complete", true);
  expect(await page.locator("#lbImg").evaluate(i => i.naturalWidth)).toBe(640);
  await page.keyboard.press("f");
  await expect(page.locator("#lbFav")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page.locator("#lb")).toBeHidden();
});

test("baixar lista em CSV", async ({ page }) => {
  await abrir(page);
  await abrirPasta(page, pasta("Viagem"), 14);
  await page.click("#btnMore");
  const [down] = await Promise.all([page.waitForEvent("download"), page.click("#btnCsv")]);
  const txt = fs.readFileSync(await down.path(), "utf8");
  expect(txt.split("\r\n")[0]).toContain('"Arquivo";"Data";"Local"');
  expect(txt).toContain("IMG_20250310_11.jpg");
  expect(txt.trim().split("\r\n")).toHaveLength(15);
});
