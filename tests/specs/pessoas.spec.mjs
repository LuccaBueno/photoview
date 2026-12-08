// Pessoas: fotos agrupadas por rosto, tudo no navegador. Vem desligada; ativar e apagar tudo
import { test, expect } from "@playwright/test";
import { abrir, abrirPasta, ir, pasta, semErros, toast } from "./ajuda.mjs";
import { detectorFalso } from "./rostos-falso.mjs";

/* abre as fotos de Pessoas, ativa a função e espera a análise terminar */
export async function analisar(page, { prefs = {}, aba = "pessoas" } = {}) {
  const pedidos = await detectorFalso(page);
  const erros = await abrir(page, { aba, prefs });
  await abrirPasta(page, pasta("Pessoas"), 9);
  if (!(await page.evaluate(() => People.on))) { await ir(page, "pessoas"); await page.click("#pplOn"); }
  await page.waitForFunction(() => !Faces.busy && Faces.count().n === 9 && Faces.count().done === 9);
  return { erros, pedidos };
}
const rostosPorFoto = page => page.evaluate(() => Object.fromEntries(state.photos.filter(p => p.faces).map(p => [p.name.slice(4, 17), p.faces.l.length])));

test("vem desligada, explica a privacidade e não baixa nada até ativar", async ({ page }) => {
  const pedidos = [];
  page.on("request", r => { if (/face-api|human/.test(r.url())) pedidos.push(r.url()); });
  const erros = await abrir(page, { aba: "pessoas" });
  await expect(page.locator("#view-pessoas")).toBeVisible();
  await expect(page.locator(".pplintro")).toContainText("Roda só neste computador.");
  await expect(page.locator(".pplintro")).toContainText("Nada é enviado.");
  await expect(page.locator(".pplintro")).toContainText("Os dados ficam no navegador.");
  await expect(page.locator("#pplOn")).toHaveText("Ativar Pessoas");
  await expect(page.locator("#pplWipe")).toBeHidden();
  expect(await page.evaluate(() => People.on)).toBe(false);
  await ir(page, "linha"); await page.keyboard.press("8");
  await expect(page.locator("#view-pessoas")).toBeVisible();
  expect(pedidos).toEqual([]);
  semErros(erros);
});

test("ativar fica salvo em pv-pessoas; apagar tudo limpa o navegador e desliga", async ({ page }) => {
  const erros = await abrir(page, { aba: "pessoas" });
  await page.click("#pplOn");
  await expect(toast(page)).toContainText("Pessoas ativada");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("pv-pessoas")).on)).toBe(true);
  await page.reload();
  await page.waitForFunction(() => typeof People !== "undefined" && People.on);
  await expect(page.locator("#pplWipe")).toBeVisible();
  await page.click("#pplWipe");
  await expect(page.locator("#dlgT")).toHaveText("Apagar todos os dados de rostos?");
  await page.click("#dlgOk");
  await expect(toast(page)).toContainText("Dados de rostos apagados");
  expect(await page.evaluate(() => localStorage.getItem("pv-pessoas"))).toBeNull();
  await expect(page.locator(".pplintro")).toBeVisible();
  await expect(page.locator("#pplWipe")).toBeHidden();
  semErros(erros);
});

test("analisa cada foto no navegador e ignora rostos pequenos ou borrados", async ({ page }) => {
  const { erros, pedidos } = await analisar(page);
  expect(await rostosPorFoto(page)).toEqual({ "20250801_1000": 2, "20250801_1100": 1, "20250802_1000": 2, "20250802_1200": 2, "20250803_1000": 2, "20250803_1500": 1, "20250804_1000": 0, "20250804_1100": 0, "20250805_1000": 0 });
  expect(pedidos).toEqual({ lib: 1, modelos: 0 });
  expect(await page.evaluate(() => window.__rostos.modelos.sort())).toEqual(["landmarks", "recognition", "ssd"]);
  // posição relativa, assinatura de 128 números e recorte para a foto redonda
  const f = await page.evaluate(() => { const p = state.photos.find(p => p.name === "IMG_20250801_110000.jpg"), x = p.faces.l[0];
    return { x: x.x, y: x.y, w: x.w, d: x.d.length, tipo: x.c.type, nit: x.b }; });
  expect(f.x).toBeCloseTo(250 / 640, 2); expect(f.y).toBeCloseTo(160 / 480, 2); expect(f.w).toBeCloseTo(130 / 640, 2);
  expect(f.d).toBe(128); expect(f.tipo).toBe("image/jpeg");
  await expect(page.locator("#pplProg")).toBeHidden();
  semErros(erros);
});

test("Pausar e Continuar; a análise segue de onde parou", async ({ page }) => {
  await detectorFalso(page);
  const erros = await abrir(page, { aba: "pessoas" });
  await abrirPasta(page, pasta("Pessoas"), 9);
  await page.evaluate(() => { window.__rostosAtraso = 400; });
  await page.click("#pplOn");
  await expect(page.locator("#pplProgText")).toContainText(/Analisando rostos: \d de 9/);
  await page.waitForFunction(() => Faces.count().done >= 2);
  await page.evaluate(() => { window.__rostosTrava = true; });   /* segura a análise: numa máquina lenta ela poderia terminar antes do clique */
  await page.click("#pplPause");
  await expect(page.locator("#pplProgText")).toContainText("Análise pausada");
  await expect(page.locator("#pplPause")).toHaveText("Continuar");
  const parou = await page.evaluate(() => Faces.count().done);
  expect(parou).toBeLessThan(9);
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => [Faces.count().done, JSON.parse(localStorage.getItem("pv-pessoas")).paused])).toEqual([parou, true]);
  const antes = await page.evaluate(() => window.__rostos.chamadas);
  await page.evaluate(() => { window.__rostosAtraso = 0; window.__rostosTrava = false; });
  await page.click("#pplPause");
  await page.waitForFunction(() => !Faces.busy && Faces.count().done === 9);
  // só as fotos que faltavam foram analisadas, uma vez cada (a que estava no meio quando pausou não é refeita)
  expect(await page.evaluate(() => window.__rostos.chamadas) - antes).toBe(9 - parou);
  semErros(erros);
});

test("rostos vão para o índice salvo, voltam ao reabrir sem nova análise e somem ao apagar tudo", async ({ page }) => {
  const { erros } = await analisar(page);
  const r = await page.evaluate(async () => {
    for (const p of state.photos) { p.dirKey = "teste"; Idx.put(p); }
    await Idx.flush();
    const recs = await Idx.load("teste"), comRostos = recs.filter(r => r.fc && r.fc.l.length).length;
    /* "reabrir": fotos criadas a partir do índice já vêm com os rostos e não são analisadas de novo */
    const ps = recs.map(r => Idx.fromRec(r)), chamadas = window.__rostos.chamadas;
    return { comRostos, recriadas: ps.filter(p => p.faces && p.faces.l.length).length, assinatura: ps.find(p => p.faces && p.faces.l.length).faces.l[0].d.length, chamadas };
  });
  expect(r).toEqual({ comRostos: 6, recriadas: 6, assinatura: 128, chamadas: r.chamadas });
  await page.click("#pplWipe"); await page.click("#dlgOk");
  await expect(toast(page)).toContainText("Dados de rostos apagados");
  expect(await page.evaluate(async () => (await Idx.load("teste")).filter(r => r.fc).length)).toBe(0);
  expect(await page.evaluate(() => state.photos.some(p => p.faces))).toBe(false);
  semErros(erros);
});

test("ligada, sem fotos abertas, pede para abrir a pasta", async ({ page }) => {
  await detectorFalso(page);
  await abrir(page, { aba: "pessoas", prefs: { "pv-pessoas": { on: true } } });
  await expect(page.locator("#pplBody .empty")).toContainText("Abra a pasta das suas fotos para encontrar as pessoas nelas.");
});

/* grupos como listas de fotos (nome curto), do maior para o menor */
const grupos = page => page.evaluate(() => People.list.map(x => x.photos.map(p => p.name.slice(4, 17)).join(" ")));
const ANA = "20250801_1000 20250801_1100 20250802_1000", JOAO = "20250801_1000 20250802_1200 20250803_1000", BIA = "20250802_1000 20250802_1200 20250803_1000", DUDA = "20250803_1500";
const definirPrecisao = (page, v) => page.locator("#pplThr").evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }, v);

test("junta os rostos parecidos em pessoas; quem aparece pouco fica em Outras pessoas", async ({ page }) => {
  const { erros } = await analisar(page);
  const g = await grupos(page);
  expect(g.slice(0, 3).sort()).toEqual([ANA, JOAO, BIA]);
  expect(g.slice(3)).toEqual([DUDA]);
  await expect(page.locator("#pplMain .pcard")).toHaveCount(3);
  await expect(page.locator("#pplMain .pcard").first()).toContainText("3 fotos");
  await expect(page.locator("#pplMain .pcard img.av")).toHaveCount(3);
  await expect(page.locator("#pplOthers h3")).toHaveText("Outras pessoas");
  await expect(page.locator("#pplOthers .pcard")).toHaveCount(1);
  await expect(page.locator("#pplOthers .pcard")).toContainText("1 foto");
  await expect(page.locator("#pplFound")).toHaveText("10 rostos encontrados em 6 fotos.");
  await expect(page.locator("#n-pessoas")).toHaveText("3");
  semErros(erros);
});

test("Precisão: mais separado divide, mais junto volta a juntar; fica salva", async ({ page }) => {
  await analisar(page);
  await definirPrecisao(page, "0.4");
  await page.waitForFunction(() => People.list.length === 10);
  await expect(page.locator("#pplMain .pcard")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("pv-pessoas")).thr)).toBe(0.4);
  await definirPrecisao(page, "0.55");
  await page.waitForFunction(() => People.list.length === 4);
  expect((await grupos(page)).slice(0, 3).sort()).toEqual([ANA, JOAO, BIA]);
});

/* id da pessoa cujo grupo tem todas estas fotos */
const idDe = (page, ...fotos) => page.evaluate(fs => { const x = People.list.find(x => fs.every(f => x.photos.some(p => p.name.includes(f)))); return x && x.id; }, fotos);
const fotosDe = (page, nome) => page.evaluate(n => { const x = People.list.find(x => x.name === n); return x ? x.photos.map(p => p.name.slice(4, 17)).join(" ") : null; }, nome);
async function menu(page, id, acao) { await page.click(`[data-ppl-menu="${id}"]`); await page.click(`#pplMenu [data-ppl-act="${acao}"]`); }
/* o nome só é salvo quando a janela termina de fechar (evento assíncrono): espera o nome aparecer ou a pergunta "Já existe…" */
async function darNome(page, id, nome) {
  await menu(page, id, "name"); await page.fill("#dlgIn", nome); await page.click("#dlgOk");
  await page.waitForFunction(n => People.list.some(x => x.name === n) || (document.getElementById("dlg").open && document.getElementById("dlgT").textContent.startsWith("Já existe")), nome);
}

test("dar nome e abrir a pessoa na linha do tempo", async ({ page }) => {
  const { erros } = await analisar(page);
  await darNome(page, await idDe(page, "20250801_110000"), "Ana");
  await expect(toast(page)).toContainText("Nome salvo: Ana.");
  await expect(page.locator("#pplMain .pcard").first()).toContainText("Ana");
  const salvo = await page.evaluate(() => JSON.parse(localStorage.getItem("pv-pessoas")).ppl);
  expect(salvo.map(m => [m.name, m.keys.length])).toEqual([["Ana", 3]]);
  await page.click("#pplMain .pcard >> nth=0 >> .pface");
  await expect(page.locator("#view-linha")).toBeVisible();
  await expect(page.locator("#fChips")).toContainText("Pessoa: Ana");
  expect(await page.evaluate(() => state.V.map(p => p.name.slice(4, 17)).join(" "))).toBe(ANA);
  semErros(erros);
});

test("nome repetido junta as duas; Juntar com… une duas pessoas", async ({ page }) => {
  const { erros } = await analisar(page);
  const joao = await idDe(page, "20250801_100000", "20250802_120000");
  await darNome(page, await idDe(page, "20250801_110000"), "Ana");
  await darNome(page, await idDe(page, "20250802_100000", "20250802_120000"), "ana");
  await expect(page.locator("#dlgT")).toHaveText("Já existe “Ana”. Juntar as duas?");
  await page.click("#dlgOk");
  await expect(toast(page)).toContainText("Juntado: agora é Ana.");
  await expect.poll(() => fotosDe(page, "Ana")).toBe("20250801_1000 20250801_1100 20250802_1000 20250802_1200 20250803_1000");
  // Duda (Outras pessoas) junto com João
  await darNome(page, joao, "João");
  await menu(page, await idDe(page, "20250803_150000"), "merge");
  await expect(page.locator("#pplDlgT")).toHaveText("Juntar esta pessoa com…");
  await page.click("#pplDlgList .pick:has-text('João')");
  await expect.poll(() => fotosDe(page, "João")).toBe("20250801_1000 20250802_1200 20250803_1000 20250803_1500");
  await expect(page.locator("#pplOthers")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("pv-pessoas")).ppl.map(m => m.name).sort())).toEqual(["Ana", "João"]);
  semErros(erros);
});

test("Não é esta pessoa, Esconder e capa; correções valem mais que a Precisão", async ({ page }) => {
  const { erros } = await analisar(page);
  await darNome(page, await idDe(page, "20250801_110000"), "Ana");
  await menu(page, await idDe(page, "20250801_110000"), "not");
  await page.click('#pplDlgList .pick[value*="20250801_110000"]');
  await expect(toast(page)).toContainText("Foto tirada de Ana");
  await expect.poll(() => fotosDe(page, "Ana")).toBe("20250801_1000 20250802_1000");
  // a foto tirada vira uma pessoa à parte, em Outras pessoas
  await expect(page.locator("#pplOthers .pcard")).toHaveCount(2);
  // mais junto não devolve a foto tirada nem desfaz o nome
  await definirPrecisao(page, "0.7");
  await page.waitForFunction(() => People.thr() === 0.7);
  await expect.poll(() => fotosDe(page, "Ana")).toBe("20250801_1000 20250802_1000");
  // esconder
  const joao = await idDe(page, "20250801_100000", "20250802_120000");
  await menu(page, joao, "hide");
  await expect(page.locator("#pplHidden summary")).toHaveText("Pessoas escondidas (1)");
  await expect(page.locator("#pplMain .pcard")).toHaveCount(2);
  // capa da Bia
  const bia = await idDe(page, "20250802_100000", "20250802_120000");
  const antes = await page.locator(`[data-pid="${bia}"] img.av`).getAttribute("src");
  await menu(page, bia, "cover");
  await page.click("#pplDlgList .pick:not(.on) >> nth=0");
  await expect(toast(page)).toContainText("Capa trocada.");
  const nova = await page.evaluate(() => JSON.parse(localStorage.getItem("pv-pessoas")).ppl.find(m => m.cover).cover);
  expect(nova).toMatch(/IMG_2025080\d_\d+\.jpg\|\d+#\d/);
  const pidBia = await page.evaluate(k => People.of.get(k).id, nova);
  expect(await page.locator(`[data-pid="${pidBia}"] img.av`).getAttribute("src")).not.toBe(antes);
  semErros(erros);
});

test("filtro Quem com várias pessoas e busca pelo nome", async ({ page }) => {
  const { erros } = await analisar(page);
  const joao = await idDe(page, "20250801_100000", "20250802_120000");
  await darNome(page, await idDe(page, "20250801_110000"), "Ana");
  await darNome(page, joao, "João");
  await ir(page, "linha");
  await page.click("#btnFilters");
  await expect(page.locator("#fPeopleRow")).toBeVisible();
  await page.click("#fPeopleSum");
  await expect(page.locator("#fPeopleOpts label")).toHaveCount(4);
  await page.check("#fPeopleOpts label:has-text('Ana') input");
  await expect(page.locator("#fPeopleSum")).toHaveText("Ana");
  expect(await page.evaluate(() => state.V.length)).toBe(3);
  await page.check("#fPeopleOpts label:has-text('João') input");
  await expect(page.locator("#fPeopleSum")).toHaveText("2 pessoas juntas");
  // fotos com Ana e João
  expect(await page.evaluate(() => state.V.map(p => p.name))).toEqual(["IMG_20250801_100000.jpg"]);
  await expect(page.locator("#fChips")).toContainText("Pessoa: Ana");
  await expect(page.locator("#fChips")).toContainText("Pessoa: João");
  await page.click("#fPeopleNone");
  await page.keyboard.press("Escape");
  // busca única: o nome da pessoa também vale
  await page.fill("#fQ", "joão"); await page.keyboard.press("Enter");
  expect(await page.evaluate(() => state.V.map(p => p.name.slice(4, 17)).join(" "))).toBe(JOAO);
  await page.fill("#fQ", "ana agosto"); await page.keyboard.press("Enter");
  expect(await page.evaluate(() => state.V.map(p => p.name.slice(4, 17)).join(" "))).toBe(ANA);
  semErros(erros);
});

test("visualizador mostra os rostos com nome, marca o rosto na foto e corrige dali", async ({ page }) => {
  const { erros } = await analisar(page, { aba: "linha" });
  await ir(page, "pessoas");
  await darNome(page, await idDe(page, "20250801_110000"), "Ana");
  await ir(page, "linha");
  await page.evaluate(() => LB.open(state.photos.find(p => p.name === "IMG_20250801_100000.jpg").id, state.V));
  await expect(page.locator("#lbMeta")).toContainText("Pessoas");
  await expect(page.locator("#lbMeta .lbface")).toHaveCount(2);
  await expect(page.locator("#lbMeta .lbface >> nth=0")).toContainText("Ana");
  await expect(page.locator("#lbMeta .lbface >> nth=1")).toContainText("Sem nome");
  await page.hover("#lbMeta .lbface >> nth=0");
  await expect(page.locator("#lbFaceBox")).toBeVisible();
  await expect(page.locator("#lbFaceBox")).toHaveText("Ana");
  // dar nome ao João pelo visualizador
  await page.click("#lbMeta .lbface >> nth=1 >> [data-lb-name]");
  await page.fill("#dlgIn", "João"); await page.click("#dlgOk");
  await expect(page.locator("#lbMeta .lbface >> nth=1")).toContainText("João");
  // não é a Ana: a foto sai do grupo dela
  await page.click("#lbMeta .lbface >> nth=0 >> [data-lb-not]");
  await expect(toast(page)).toContainText("Foto tirada de Ana");
  await expect.poll(() => fotosDe(page, "Ana")).toBe("20250801_1100 20250802_1000");
  await expect(page.locator("#lbMeta .lbface >> nth=0")).toContainText("Sem nome");
  // tocar no nome abre a pessoa na linha do tempo
  await page.click("#lbMeta [data-ppl-open]");
  await expect(page.locator("#lb")).toBeHidden();
  await expect(page.locator("#fChips")).toContainText("Pessoa: João");
  semErros(erros);
});

test("Retrospectiva mostra as pessoas que mais apareceram no ano", async ({ page }) => {
  const { erros } = await analisar(page);
  await darNome(page, await idDe(page, "20250801_110000"), "Ana");
  await page.evaluate(() => Retro.open(2025));
  await page.waitForFunction(() => Retro.data);
  await expect(page.locator("#rtPeople h3")).toHaveText("Pessoas que mais apareceram");
  await expect(page.locator("#rtPeople .pcard")).toHaveCount(3);
  await expect(page.locator("#rtPeople .pcard >> nth=0")).toContainText("Ana");
  await expect(page.locator("#rtPeople .pcard >> nth=0")).toContainText("3 fotos");
  const [down] = await Promise.all([page.waitForEvent("download"), page.click("#rtPng")]);
  expect(down.suggestedFilename()).toBe("photoview-retrospectiva-2025.png");
  await page.click("#rtPeople .pface >> nth=0");
  await expect(page.locator("#retro")).toBeHidden();
  await expect(page.locator("#fChips")).toContainText("Pessoa: Ana");
  semErros(erros);
});

test("apagar tudo tira o filtro e os nomes da busca", async ({ page }) => {
  await analisar(page);
  await darNome(page, await idDe(page, "20250801_110000"), "Ana");
  await page.click("#pplMain .pcard >> nth=0 >> .pface");
  expect(await page.evaluate(() => state.V.length)).toBe(3);
  await ir(page, "pessoas");
  await page.click("#pplWipe"); await page.click("#dlgOk");
  await expect(toast(page)).toContainText("Dados de rostos apagados");
  expect(await page.evaluate(() => [state.filter.people.length, state.V.length, People.list.length])).toEqual([0, 9, 0]);
  await page.fill("#fQ", "ana"); await page.keyboard.press("Enter");
  expect(await page.evaluate(() => state.V.length)).toBe(0);
  await expect(page.locator("#fPeopleRow")).toBeHidden();
});

test("em inglês, a aba, o filtro e o visualizador ficam sem português", async ({ page }) => {
  const { erros } = await analisar(page, { prefs: { "pv-idioma": "en" } });
  await expect(page.locator("#tab-pessoas .long")).toHaveText("People");
  await page.evaluate(() => i18nMiss.clear());   /* nomes de lugares das fotos de exemplo, vistos antes */
  await ir(page, "linha"); await ir(page, "pessoas");
  await expect(page.locator("#pplOthers h3")).toHaveText("Other people");
  await page.click("#pplMain .pcard >> nth=0 >> .pmore"); await page.keyboard.press("Escape");
  await ir(page, "linha"); await page.click("#btnFilters"); await page.click("#fPeopleSum"); await page.keyboard.press("Escape");
  await page.evaluate(() => LB.open(state.photos.find(p => p.name === "IMG_20250801_100000.jpg").id, state.V));
  await expect(page.locator("#lbMeta")).toContainText("People");
  await expect(page.locator("#lbMeta .lbface >> nth=0")).toContainText("No name");
  expect(await page.evaluate(() => [...i18nMiss])).toEqual([]);
  semErros(erros);
});
