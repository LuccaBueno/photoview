// Busca por conteúdo: encontrar fotos pelo que aparece nelas, tudo no navegador. Vem desligada; ativar, analisar,
// pausar, buscar, combinar com filtros, fotos parecidas e apagar tudo. Usa o modelo de teste (conteudo-falso.mjs).
import { test, expect } from "@playwright/test";
import { abrir, abrirPasta, pasta, semErros, toast } from "./ajuda.mjs";
import { modeloFalso, CS_LIB } from "./conteudo-falso.mjs";
import { detectorFalso } from "./rostos-falso.mjs";

const N = 10;   /* fotos na pasta Conteudo */
/* abre a pasta Conteudo, ativa a busca por conteúdo e espera a análise terminar */
async function analisar(page, { op, prefs = {} } = {}) {
  const pedidos = await modeloFalso(page, op);
  const erros = await abrir(page, { prefs });
  await abrirPasta(page, pasta("Conteudo"), N);
  if (!(await page.evaluate(() => Content.on))) { await page.click("#csBtn"); await page.click('#csPanel [data-cs-act="on"]'); }
  await page.waitForFunction(n => !Content.busy && Content.count().n === n && Content.count().done === n, N);
  await page.keyboard.press("Escape");
  return { erros, pedidos };
}
const buscar = async (page, q) => { await page.fill("#fQ", q); await page.press("#fQ", "Enter"); await page.waitForFunction(() => !Content.pending); };
/* nomes curtos (data e hora) das fotos mostradas, na ordem da tela */
const mostradas = page => page.evaluate(() => [...document.querySelectorAll("#timeline .tile")].map(t => state.byId.get(+t.dataset.open).name.slice(4, 17)));
const PRAIAS = ["20240112_1000", "20240113_1000", "20250210_1000"], GRANDE = "20240707_1000";

test("vem desligada; o aviso na busca e no menu ⋯ explica o download, que roda só aqui e que nada é enviado", async ({ page }) => {
  const pedidos = [];
  page.on("request", r => { if (/transformers|huggingface/.test(r.url())) pedidos.push(r.url()); });
  const erros = await abrir(page);
  expect(await page.evaluate(() => Content.on)).toBe(false);
  await expect(page.locator("#csPanel")).toBeHidden();
  await page.click("#csBtn");
  const painel = page.locator("#csPanel");
  await expect(painel).toBeVisible();
  await expect(painel).toContainText("Baixa um modelo de IA de 113 MB, uma única vez.");
  await expect(painel).toContainText("A análise roda só neste computador.");
  await expect(painel).toContainText("Nenhuma foto é enviada.");
  await expect(painel.locator('[data-cs-act="on"]')).toHaveText("Ativar busca por conteúdo");
  await expect(painel.locator('[data-cs-act="wipe"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(painel).toBeHidden();
  // pelo menu ⋯
  await page.click("#btnMore"); await page.click("#btnCs");
  await expect(painel).toBeVisible();
  await expect(painel).toContainText("113 MB");
  // sem a função, uma busca sem resultado oferece a busca por conteúdo
  await page.keyboard.press("Escape");
  await page.fill("#fQ", "cachorro"); await page.press("#fQ", "Enter");
  await expect(page.locator("#timeline .empty")).toContainText("Nada com esses filtros");
  await page.click("#timeline [data-cs-open]");
  await expect(painel).toBeVisible();
  expect(pedidos).toEqual([]);
  semErros(erros);
});

test("ativar: analisa as miniaturas num Web Worker, com progresso, e guarda um vetor comprimido por foto", async ({ page }) => {
  const pedidos = await modeloFalso(page);
  const erros = await abrir(page);
  await abrirPasta(page, pasta("Conteudo"), N);
  await page.evaluate(() => { const f = Content.image.bind(Content); Content.image = async p => { await new Promise(r => setTimeout(r, 150)); return f(p); }; });
  await page.click("#csBtn"); await page.click('#csPanel [data-cs-act="on"]');
  await expect(toast(page)).toContainText("Busca por conteúdo ativada");
  await expect(page.locator("#csProgText")).toContainText(new RegExp(`Analisando conteúdo: \\d+ de ${N}`));
  await expect(page.locator("#cspText")).toContainText("Analisando conteúdo");
  await page.waitForFunction(n => !Content.busy && Content.count().done === n, N);
  await expect(page.locator("#csProg")).toBeHidden();
  await expect(page.locator("#cspText")).toHaveText(`Pronto: ${N} fotos analisadas.`);
  const r = await page.evaluate(() => {
    const p = state.photos.find(p => p.cv), d = p.cv.d;
    return { worker: Content.w instanceof Worker, tipo: d.constructor.name, n: d.length, s: p.cv.s, modelo: p.cv.m, img: Content.stats.img, dev: Content.dev, salvo: JSON.parse(localStorage.getItem("pv-conteudo")) };
  });
  expect(r).toMatchObject({ worker: true, tipo: "Int8Array", n: 32, modelo: "Xenova/mobileclip_s0", img: N, dev: "wasm", salvo: { on: true, paused: false } });
  expect(pedidos).toEqual({ lib: 1, hf: 0 });
  // a biblioteca fica no cache do navegador para funcionar sem internet
  expect(await page.evaluate(async l => !!(await (await caches.open("photoview-conteudo")).match(l)), CS_LIB)).toBe(true);
  semErros(erros);
});

test("usa WebGPU quando o navegador tem e WASM quando não tem (ou quando a WebGPU falha)", async ({ page }) => {
  await analisar(page, { op: { gpu: "sim" } });
  expect(await page.evaluate(() => Content.dev)).toBe("webgpu");
  await page.click("#csBtn");
  await expect(page.locator("#csPanel")).toContainText("Usando a placa de vídeo (WebGPU).");
});
test("WebGPU que falha cai para WASM", async ({ page }) => {
  await analisar(page, { op: { gpu: "falha" } });
  expect(await page.evaluate(() => [Content.dev, Content.count().done])).toEqual(["wasm", N]);
});

test("Pausar e Continuar; a análise segue de onde parou", async ({ page }) => {
  await modeloFalso(page);
  const erros = await abrir(page);
  await abrirPasta(page, pasta("Conteudo"), N);
  await page.evaluate(() => { window.__csAtraso = 300; const f = Content.image.bind(Content);
    Content.image = async p => { await new Promise(r => setTimeout(r, window.__csAtraso)); while (window.__csTrava) await new Promise(r => setTimeout(r, 50)); return f(p); }; });
  await page.click("#csBtn"); await page.click('#csPanel [data-cs-act="on"]');
  await page.waitForFunction(() => Content.count().done >= 2);
  await page.evaluate(() => { window.__csTrava = true; });
  await page.click("#csPause");
  await expect(page.locator("#csProgText")).toContainText("Análise de conteúdo pausada");
  await expect(page.locator("#csPause")).toHaveText("Continuar");
  const parou = await page.evaluate(() => Content.count().done);
  expect(parou).toBeLessThan(N);
  await page.evaluate(() => { window.__csTrava = false; });
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => [Content.count().done, JSON.parse(localStorage.getItem("pv-conteudo")).paused])).toEqual([parou + 1, true]);
  const antes = await page.evaluate(() => Content.stats.img);
  await page.evaluate(() => { window.__csAtraso = 0; });
  await page.click("#csPause");
  await page.waitForFunction(n => !Content.busy && Content.count().done === n, N);
  // só as que faltavam foram analisadas (a que estava no meio quando pausou não é refeita)
  expect(await page.evaluate(() => Content.stats.img) - antes).toBe(N - parou - 1);
  semErros(erros);
});

test("vetores vão para o índice salvo, voltam ao reabrir sem nova análise e só fotos novas são analisadas", async ({ page }) => {
  const { erros } = await analisar(page);
  const r = await page.evaluate(async () => {
    for (const p of state.photos) { p.dirKey = "teste"; Idx.put(p); }
    await Idx.flush();
    const recs = await Idx.load("teste"), com = recs.filter(r => r.cv && r.cv.d).length, bytes = recs.find(r => r.cv).cv.d.byteLength;
    const ps = recs.map(r => Idx.fromRec(r));
    return { com, bytes, recriadas: ps.filter(p => p.cv && p.cv.d).length };
  });
  expect(r).toEqual({ com: N, bytes: 32, recriadas: N });
  // reabrir: as fotos do índice já vêm com o vetor; ao abrir outra pasta, só as novas são analisadas
  const antes = await page.evaluate(() => Content.stats.img);
  await page.setInputFiles("#fileInput", [pasta("Pessoas", "IMG_20250801_100000.jpg")]);
  await page.waitForFunction(n => !Content.busy && Content.count().n === n + 1 && Content.count().done === n + 1, N);
  expect(await page.evaluate(() => Content.stats.img) - antes).toBe(1);
  semErros(erros);
});

test("busca: praia, cachorro e pôr do sol pelo conteúdo, com selo; o texto (Praia Grande) vem junto e primeiro", async ({ page }) => {
  const { erros, pedidos } = await analisar(page);
  await buscar(page, "praia");
  const m = await mostradas(page);
  expect(m[0]).toBe(GRANDE);
  expect(m.slice(1).sort()).toEqual(PRAIAS);
  await expect(page.locator("#rankBar")).toContainText("4 resultados");
  await expect(page.locator('#rankBar [data-rank="sim"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#timeline .tile .csb")).toHaveCount(3);
  await expect(page.locator("#timeline .tile").first().locator(".csb")).toHaveCount(0);
  await expect(page.locator("#timeline .tile .csb").first()).toHaveText("por conteúdo");
  await buscar(page, "cachorro");
  expect((await mostradas(page)).sort()).toEqual(["20240420_1000", "20240421_1000"]);
  await buscar(page, "pôr do sol");
  expect((await mostradas(page)).sort()).toEqual(["20240115_1830", "20250301_1830"]);
  await buscar(page, "bolo de aniversário");
  expect(await mostradas(page)).toEqual(["20240505_1500"]);
  // a busca chega ao modelo em inglês, dentro de "a photo of …"
  expect(await page.evaluate(() => [...Content.q.keys()])).toEqual(["a photo of beach", "a photo of dog", "a photo of sunset", "a photo of birthday cake"]);
  // limite de relevância: o que não aparece em nenhuma foto não traz resultado ruim
  await buscar(page, "elefante");
  await expect(page.locator("#timeline .empty")).toContainText("Nada com esses filtros");
  // "Por data" volta ao agrupamento por dia
  await buscar(page, "praia");
  await page.click('#rankBar [data-rank="data"]');
  await expect(page.locator("#timeline .dayhead")).toHaveCount(4);
  expect(pedidos.hf).toBe(0);
  semErros(erros);
});

test("combina com filtros: praia + 2024 + Ana (pela busca e pelo painel de filtros)", async ({ page }) => {
  await detectorFalso(page);
  const { erros } = await analisar(page, { prefs: { "pv-pessoas": { on: true } } });
  await page.waitForFunction(() => !Faces.busy && Faces.count().done === Faces.count().n && People.list.length > 0);
  await page.evaluate(() => { const x = People.list.find(x => x.photos.some(p => p.name === "IMG_20240112_100000.jpg")); People.man(x).name = "Ana"; People.save(); People.changed(); });
  await buscar(page, "praia 2024");
  expect((await mostradas(page)).sort()).toEqual([PRAIAS[0], PRAIAS[1], GRANDE].sort());
  await buscar(page, "praia 2024 ana");
  expect(await mostradas(page)).toEqual([PRAIAS[0]]);
  await buscar(page, "praia ana");
  expect((await mostradas(page)).sort()).toEqual([PRAIAS[0], PRAIAS[2]]);
  // a mesma coisa com o painel de filtros: busca "praia", Quem = Ana, de 1/1/2024 a 31/12/2024
  await buscar(page, "praia");
  await page.evaluate(() => { const ana = People.list.find(x => x.name === "Ana"); state.filter.people = [ana.man.id]; state.filter.from = "2024-01-01"; state.filter.to = "2024-12-31"; applyFilters(); });
  expect(await mostradas(page)).toEqual([PRAIAS[0]]);
  await expect(page.locator("#fChips")).toContainText("Pessoa: Ana");
  semErros(erros);
});

test("visualizador: Fotos parecidas com esta", async ({ page }) => {
  const { erros } = await analisar(page);
  await page.evaluate(() => LB.open(state.photos.find(p => p.name === "IMG_20240112_100000.jpg").id, state.V));
  await expect(page.locator("#lbSim")).toBeVisible();
  await expect(page.locator("#lbSim")).toHaveText("Fotos parecidas com esta");
  await page.click("#lbSim");
  await expect(page.locator("#lb")).toBeHidden();
  const m = await mostradas(page);
  expect(m[0]).toBe(PRAIAS[0]);
  expect(m.sort()).toEqual(PRAIAS);
  await expect(page.locator("#fChips")).toContainText("Parecidas com a foto de 12 jan 2024");
  await expect(page.locator("#rankBar")).toContainText("3 fotos parecidas");
  // tirar o filtro volta para todas
  await page.click('#fChips [data-rmf="0"]');
  await expect(page.locator("#rankBar")).toBeHidden();
  expect(await page.evaluate(() => state.V.length)).toBe(N);
  semErros(erros);
});

test("apagar tudo: tira modelo, cache e índice e desliga", async ({ page }) => {
  const { erros } = await analisar(page);
  await page.evaluate(async () => { for (const p of state.photos) { p.dirKey = "teste"; Idx.put(p); } await Idx.flush(); });
  await page.click("#csBtn");
  await page.click('#csPanel [data-cs-act="wipe"]');
  await expect(page.locator("#dlgT")).toHaveText("Apagar dados da busca por conteúdo?");
  await page.click("#dlgOk");
  await expect(toast(page)).toContainText("Dados da busca por conteúdo apagados");
  const r = await page.evaluate(async () => ({
    ls: localStorage.getItem("pv-conteudo"), on: Content.on, vet: state.photos.some(p => p.cv), worker: !!Content.w,
    idx: (await Idx.load("teste")).filter(r => r.cv).length, cache: (await caches.keys()).includes("photoview-conteudo"),
  }));
  expect(r).toEqual({ ls: null, on: false, vet: false, worker: false, idx: 0, cache: false });
  await page.click("#csBtn");
  await expect(page.locator('#csPanel [data-cs-act="on"]')).toBeVisible();
  await expect(page.locator('#csPanel [data-cs-act="wipe"]')).toHaveCount(0);
  semErros(erros);
});

test("em inglês: painel traduzido e a busca vai direto para o modelo, sem o dicionário", async ({ page }) => {
  const { erros } = await analisar(page, { prefs: { "pv-idioma": "en" } });
  await page.click("#csBtn");
  await expect(page.locator("#csPanel")).toContainText("Content search");
  await expect(page.locator("#csPanel")).toContainText("Done: 10 photos analyzed.");
  await page.keyboard.press("Escape");
  await buscar(page, "beach");
  expect((await mostradas(page)).sort()).toEqual(PRAIAS);
  await expect(page.locator("#rankBar")).toContainText("3 results");
  await expect(page.locator("#timeline .tile .csb").first()).toHaveText("by content");
  expect(await page.evaluate(() => [...Content.q.keys()])).toEqual(["a photo of beach"]);
  semErros(erros);
});

test("palavra fora do dicionário mostra uma dica discreta; em inglês vai direto para o modelo", async ({ page }) => {
  const { erros } = await analisar(page);
  await buscar(page, "lhama");
  await expect(page.locator("#csHint")).toHaveText("Não conheço “lhama”. Tente uma palavra mais simples ou em inglês.");
  await buscar(page, "cachorro");
  await expect(page.locator("#csHint")).toHaveCount(0);
  // em inglês, mesmo com a interface em português: sem dica e com resultado
  await buscar(page, "dog");
  await expect(page.locator("#csHint")).toHaveCount(0);
  expect((await mostradas(page)).sort()).toEqual(["20240420_1000", "20240421_1000"]);
  expect(await page.evaluate(() => Content.q.has("a photo of dog"))).toBe(true);
  semErros(erros);
});
