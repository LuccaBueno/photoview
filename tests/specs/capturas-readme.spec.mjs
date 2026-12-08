// Capturas do README para Pessoas, com personagens ilustrados (fotos desenhadas por fotos/gerar-fotos.mjs,
// claramente fictícias) e o detector de teste. Nenhuma foto de pessoa real entra no repositório.
// Rodar: CAPTURAS=1 npx playwright test capturas-readme   (PowerShell: $env:CAPTURAS=1; npx playwright test capturas-readme)
import { test } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { abrir, abrirPasta, ir, pasta } from "./ajuda.mjs";
import { detectorFalso } from "./rostos-falso.mjs";

const ASSETS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "assets");
test.skip(!process.env.CAPTURAS, "gera as capturas do README: rode com CAPTURAS=1");
test.use({ viewport: { width: 1440, height: 900 } });

test("capturas de Pessoas para o README (tema escuro)", async ({ page }) => {
  await detectorFalso(page);
  await abrir(page, { aba: "pessoas", tema: "escuro" });
  await abrirPasta(page, pasta("Ilustradas"), 12);
  await page.click("#pplOn");
  await page.waitForFunction(() => !Faces.busy && Faces.count().done === 12);
  const nomes = { "IMG_20250112_161000.jpg": "Lia", "IMG_20250420_152000.jpg": "Tomás", "IMG_20250501_120000.jpg": "Nina", "IMG_20250202_110000.jpg": "Rui" };
  for (const [foto, nome] of Object.entries(nomes)) {
    const id = await page.evaluate(([f, n]) => People.list.find(x => !x.name && x.photos.some(p => p.name === f)).id, [foto, nome]);
    await page.evaluate(([id, n]) => { const m = People.man(People.get(id)); m.name = n; People.save(); People.changed(); }, [id, nome]);
  }
  const limpar = () => page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach(t => t.remove()));
  await page.mouse.move(720, 880); await page.waitForTimeout(500); await limpar();
  await page.screenshot({ path: path.join(ASSETS, "tela-pessoas.png") });

  await ir(page, "linha");
  await page.click("#btnFilters"); await page.click("#fPeopleSum");
  await page.check("#fPeopleOpts label:has-text('Lia') input");
  await page.check("#fPeopleOpts label:has-text('Nina') input");
  await page.keyboard.press("Escape"); await page.mouse.click(720, 880);
  await page.click('#grpSeg [data-g="dia"]');
  await page.waitForTimeout(800); await limpar();
  await page.screenshot({ path: path.join(ASSETS, "tela-pessoas-filtro.png") });

  await page.evaluate(() => LB.open(state.photos.find(p => p.name === "IMG_20251005_111500.jpg").id, state.V));
  await page.waitForTimeout(800);
  await page.hover("#lbMeta .lbface:has-text('Nina')");
  await page.waitForTimeout(300); await limpar();
  await page.screenshot({ path: path.join(ASSETS, "tela-pessoas-visualizador.png") });
});
