// Cópias: arquivos iguais vindos de outro lugar viram cópias; o mesmo arquivo lido de novo é pulado
import { test, expect } from "@playwright/test";
import { abrir, adicionar, pasta, semErros, toast } from "./ajuda.mjs";

test("Adicionar fotos: mesmo arquivo é pulado, arquivo igual de outra pasta vira cópia", async ({ page }) => {
  const erros = await abrir(page);
  const original = pasta("Viagem", "roma", "IMG_20250310_11.jpg");
  await adicionar(page, [original]);
  await expect(toast(page)).toHaveText("1 arquivo lido.");

  await adicionar(page, [original]);
  await expect(toast(page)).toHaveText("0 arquivos lidos, 1 já estava na lista.");
  expect(await page.evaluate(() => state.photos.length)).toBe(1);

  await adicionar(page, [pasta("Copias", "IMG_20250310_11.jpg")]);
  await expect(toast(page)).toHaveText("1 arquivo lido, 1 cópia encontrada.");
  const r = await page.evaluate(() => ({ n: state.photos.length, V: state.V.length, copias: state.V[0].copies.length }));
  expect(r).toEqual({ n: 2, V: 1, copias: 1 });

  await page.click("#timeline .tile >> nth=0");
  await expect(page.locator("#lbMeta")).toContainText("Cópias (1)");
  semErros(erros);
});
