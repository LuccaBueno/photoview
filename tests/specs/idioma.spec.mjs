// Idioma: Português / English, salvo em pv-idioma; em inglês, nenhum texto da interface fica em português
import { test, expect } from "@playwright/test";
import { abrir, abrirPasta, ir, pasta, semErros } from "./ajuda.mjs";

/* textos visíveis (e title/aria-label) que parecem português, tirando nomes de lugares, arquivos e álbuns */
const sobras = page => page.evaluate(() => {
  const ign = new Set();
  for (const p of state.photos) {
    for (const s of [p.name, p.path, p.make, p.model, p.place && p.place.label, p.place && p.place.city, p.place && p.place.country]) if (s) ign.add(s);
    const l = loc(p); if (l) { ign.add(l.place.label); ign.add(placeName(l)); }
  }
  for (const t of state.allTrips) ign.add(t.name);
  for (const a of Lib.albums) ign.add(a.name);
  const lim = [...ign].filter(s => s.length > 2).sort((a, b) => b.length - a.length);
  const PT = /[ãõç]|\b(de|do|da|dos|das|em|com|sem|para|não|você|seu|sua|fotos?|vídeos?|itens?|lugares|viagens?|abrir|toque|mostrar|nenhum|nenhuma|todas|todos|até|mês|dias?|anos?|ou|só)\b/i;
  const clean = s => { for (const x of lim) s = s.split(x).join(" "); return s; };
  const vis = el => { for (let e = el; e && e !== document.body; e = e.parentElement) { if (e.hidden) return false; const cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden") return false; } return true; };
  const out = new Set();
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) { const p = n.parentElement; if (!p || p.closest("script,style,[data-noi18n],.leaflet-control-attribution,option") || !vis(p)) continue; const s = clean(n.nodeValue).trim(); if (s && PT.test(s)) out.add(s); }
  for (const el of document.querySelectorAll("[title],[aria-label],[placeholder]")) { if (el.closest("[data-noi18n]") || !vis(el)) continue; for (const a of ["title", "aria-label", "placeholder"]) { const v = el.getAttribute(a); if (v && PT.test(clean(v))) out.add(`${a}: ${v}`); } }
  return [...out];
});
/* textos que o app procurou no dicionário e não achou (sem os nomes de lugares) */
const faltando = page => page.evaluate(() => {
  const lugares = new Set(); for (const p of state.photos) { const l = loc(p); if (l) { lugares.add(placeName(l)); lugares.add(l.place.label); } }
  const lim = [...lugares].filter(Boolean).sort((a, b) => b.length - a.length);
  return [...i18nMiss].filter(s => { for (const x of lim) s = s.split(x).join(" "); return /[ãõçáéíóúâêô]|(de|do|da|em|com|sem|para|não|ou)/i.test(s); });
});

test("em inglês, todas as telas e janelas ficam sem português", async ({ page }) => {
  test.setTimeout(150_000);
  const erros = await abrir(page, { prefs: { "pv-idioma": "en" } });
  const achado = new Set(), junta = async onde => { for (const s of await sobras(page)) achado.add(`${onde}: ${s}`); };
  await expect(page.locator("#tab-linha .long")).toHaveText("Timeline");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await junta("linha");
  await page.click("#btnFilters"); await junta("filtros"); await page.keyboard.press("Escape");
  await page.click("#btnMore"); await junta("menu"); await page.keyboard.press("Escape");
  await page.click("#btnTheme"); await junta("tema"); await page.keyboard.press("Escape");
  for (const g of ["ano", "mes", "momento", "dia"]) { await page.click(`#grpSeg [data-g="${g}"]`); await junta("agrupar " + g); }
  await page.keyboard.press("s"); await page.click("#timeline .tile >> nth=0"); await junta("seleção"); await page.keyboard.press("Escape");
  await page.click("#timeline .tile >> nth=0"); await junta("foto"); await page.click("#lbAlb"); await junta("álbum"); await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.keyboard.press("?"); await junta("atalhos"); await page.keyboard.press("Escape");
  await ir(page, "mapa"); await page.waitForTimeout(800); await junta("mapa");
  await page.click("#btnCfg"); await junta("config mapa"); await page.keyboard.press("Escape");
  await page.click('#mapSide [data-tab="paises"]'); await junta("países");
  await page.selectOption("#mapTrip", { index: 1 }); await page.waitForTimeout(500); await junta("rota");
  await page.fill("#mapSearch", "rom"); await junta("busca mapa"); await page.keyboard.press("Escape");
  await ir(page, "viagem"); await page.waitForTimeout(800); await junta("viagem");
  await ir(page, "albuns"); await junta("álbuns");
  await ir(page, "neste-dia"); await junta("neste dia");
  await ir(page, "numeros"); await junta("números");
  await page.click("#btnRetro"); await page.waitForFunction(() => Retro.data); await junta("retrospectiva"); await page.keyboard.press("Escape");
  await ir(page, "revisar"); await page.waitForFunction(() => !Review.busy && Review.res); await junta("revisar");
  await ir(page, "pessoas"); await junta("pessoas");
  await page.evaluate(() => Show.start(state.V)); await page.mouse.move(300, 300); await junta("apresentação"); await page.keyboard.press("Escape");
  await page.fill("#fQ", "zzzz"); await page.keyboard.press("Enter"); await ir(page, "linha"); await junta("vazio");
  expect(await faltando(page), "textos sem tradução").toEqual([]);
  expect([...achado], "português na tela").toEqual([]);
  semErros(erros);
});

test("datas, números e lugares no idioma escolhido; troca sem recarregar e fica salvo", async ({ page }) => {
  await abrir(page);
  await expect(page.locator("#tab-mapa .long")).toHaveText("Mapa");
  await page.click("#btnLang");
  await page.click('[data-lang-set="en"]');
  await expect(page.locator("#tab-mapa .long")).toHaveText("Map");
  expect(await page.evaluate(() => localStorage.getItem("pv-idioma"))).toBe('"en"');
  const r = await page.evaluate(() => { const p = state.photos.find(p => p.place && p.place.city === "Rome"); return { lugar: p.place.label, data: fLong.format(new Date(2026, 0, 5)), n: fNum.format(12345), mes: MES[1], viagens: state.trips.map(t => t.name) }; });
  expect(r).toMatchObject({ lugar: "Rome, Italy", data: "Monday, January 5, 2026", n: "12,345", mes: "Feb" });
  expect(r.viagens).toContain("Italy");
  await expect(page.locator("#fCount")).toContainText("items");
  // abre já em inglês depois de recarregar
  await page.reload();
  await page.waitForFunction(() => typeof state !== "undefined" && state.photos.length > 100);
  await expect(page.locator("#tab-viagem .long")).toHaveText("Time travel");
  // e volta para português
  await page.click("#btnLang");
  await page.click('[data-lang-set="pt"]');
  await expect(page.locator("#tab-viagem .long")).toHaveText("Viagem no tempo");
  await expect(page.locator("#btnFiles .lbl")).toHaveText("Adicionar fotos");
  expect(await page.evaluate(() => state.photos.find(p => p.place && p.place.city === "Roma").place.label)).toBe("Roma, Itália");
  expect(await faltando(page)).toEqual([]);
});

test("pasta de fotos em inglês: visualizador e planilha", async ({ page }) => {
  await abrir(page, { prefs: { "pv-idioma": "en" } });
  await abrirPasta(page, pasta("Viagem"), 15);
  await expect(page.locator("#toasts .toast").last()).toContainText("15 files read");
  await page.click("#timeline .tile >> nth=0");
  await expect(page.locator("#lbMeta")).toContainText("Date from");
  await expect(page.locator("#lbMeta")).toContainText("camera EXIF");
  await expect(page.locator("#lbPos")).toHaveText(/^1 of 15$/);
  expect(await sobras(page)).toEqual([]);
});
