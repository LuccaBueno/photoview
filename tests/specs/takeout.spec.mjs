// Google Takeout: data e local vindos do .json ao lado da foto
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { abrir, abrirPasta, adicionar, pasta, semErros } from "./ajuda.mjs";

const lerTudo = page => page.evaluate(() => Object.fromEntries(state.photos.map(p => [p.name, { src: p.dateSource, quando: p.date.toISOString(), gps: p.lat != null ? [+p.lat.toFixed(3), +p.lon.toFixed(3)] : null, gs: p.gpsSrc || null, lugar: p.place ? p.place.city : null }])));

function confere(r) {
  expect(r["IMG_TK1.jpg"]).toEqual({ src: "Google Takeout", quando: "2019-06-15T14:20:00.000Z", gps: [48.858, 2.295], gs: "Google Takeout", lugar: "Paris" });
  // tem data no EXIF: a data continua do EXIF, só o local vem do Takeout
  expect(r["IMG_TK2.jpg"]).toMatchObject({ src: "EXIF da câmera", quando: "2019-06-16T12:00:00.000Z", gs: "Google Takeout", lugar: "Londres" });
  // nome com (1) e local zerado no .json: só a data
  expect(r["IMG_TK3(1).jpg"]).toMatchObject({ src: "Google Takeout", quando: "2019-06-17T18:45:00.000Z", gps: null });
  // nome longo cortado pelo Takeout
  expect(r["Foto_do_grupo_de_amigos_na_praia_de_domingo_a_tarde.jpg"]).toMatchObject({ src: "Google Takeout", lugar: "Marselha" });
}

test("abrir a pasta do Takeout usa photoTakenTime e geoData dos .json", async ({ page }) => {
  const erros = await abrir(page);
  await abrirPasta(page, pasta("Takeout"), 4);
  expect(await page.evaluate(() => state.photos.length)).toBe(4);
  confere(await lerTudo(page));
  await page.click("#tab-linha");
  await page.click('#timeline .tile >> nth=-1');
  await expect(page.locator("#lbMeta")).toContainText("Data vinda deGoogle Takeout");
  semErros(erros);
});

test("Adicionar fotos com os .json escolhidos junto", async ({ page }) => {
  await abrir(page);
  const dir = pasta("Takeout", "Google Fotos", "Paris");
  await adicionar(page, fs.readdirSync(dir).map(f => `${dir}/${f}`));
  confere(await lerTudo(page));
});
