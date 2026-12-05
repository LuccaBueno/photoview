// Funções comuns aos testes do PhotoView
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "@playwright/test";

export const FOTOS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", ".fotos");
export const pasta = (...p) => path.join(FOTOS, ...p);

/* abre o PhotoView com as fotos de exemplo; prefs vira localStorage (com JSON) antes de a página carregar */
export async function abrir(page, { aba = "linha", tema = "escuro", inicio = "oculto", prefs = {} } = {}) {
  const erros = [];
  page.on("pageerror", e => erros.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|ERR_|tile/i.test(m.text())) erros.push(m.text()); });
  await page.addInitScript(({ tema, inicio, prefs }) => {
    if (sessionStorage.getItem("pv-teste")) return;
    sessionStorage.setItem("pv-teste", "1");
    localStorage.clear();
    localStorage.setItem("pv-tema", JSON.stringify(tema));
    localStorage.setItem("pv-inicio", JSON.stringify(inicio));
    for (const [k, v] of Object.entries(prefs)) localStorage.setItem(k, JSON.stringify(v));
  }, { tema, inicio, prefs });
  await page.goto("/index.html#" + aba);
  await page.waitForFunction(() => typeof state !== "undefined" && state.photos.length > 100 && state.photos.every(p => p.copyOf || p.thumb));
  return erros;
}

/* abre uma pasta de fotos de teste pelo campo de pasta (como "Abrir pasta" sem pasta lembrada) */
export async function abrirPasta(page, dir, min = 1) {
  await page.setInputFiles("#dirInput", dir);
  await page.waitForFunction(n => !state.sample && document.getElementById("progress").hidden && state.photos.length >= n, min);
}

/* adiciona arquivos soltos (botão "Adicionar fotos") */
export async function adicionar(page, arquivos) {
  const antes = await page.evaluate(() => state.photos.length);
  await page.setInputFiles("#fileInput", arquivos);
  await page.waitForFunction(() => document.getElementById("progress").hidden && !!document.querySelector("#toasts .toast"));
  return antes;
}

export const toast = page => page.locator("#toasts .toast").last();
export const semErros = erros => expect(erros, "erros no console").toEqual([]);
export const ir = (page, aba) => page.click(`#tab-${aba}`);
