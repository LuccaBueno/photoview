// Modelo de teste da busca por conteúdo: no lugar do Transformers.js (e do MobileCLIP), uma biblioteca com a
// mesma interface que "entende" só as cenas desenhadas por fotos/gerar-fotos.mjs (praia, pôr do sol, cachorro e bolo),
// pelas cores de cada uma. O vetor de uma foto = [quanto tem de cada cena, cores médias de 8 regiões]; o de um texto =
// [a cena da palavra em inglês, ruído em dimensões que as fotos não usam]. Assim a nota texto × foto fica perto de
// 0,27 quando a cena bate e 0 quando não bate; fotos da mesma cena ficam muito parecidas entre si.
import { CORES_CONTEUDO } from "../fotos/gerar-fotos.mjs";

export const CS_LIB = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";
export const CS_REV = "757d59c9c6870a76a4b0306f05f5061bca15c39f";

/* gpu: "sim" (o navegador tem WebGPU), "nao" (não tem) ou "falha" (tem, mas o modelo não carrega nela) */
export const falso = ({ gpu = "nao" } = {}) => `
const CORES = ${JSON.stringify(CORES_CONTEUDO)}, CENAS = Object.keys(CORES), GPU = ${JSON.stringify(gpu)};
const PALAVRAS = { praia: ["beach", "sea"], pordosol: ["sunset"], cachorro: ["dog", "puppy"], bolo: ["cake"] };
if (GPU !== "nao") Object.defineProperty(self.navigator, "gpu", { value: { requestAdapter: async () => ({}) }, configurable: true });
else Object.defineProperty(self.navigator, "gpu", { value: undefined, configurable: true });
export const env = {};
export class RawImage { constructor(data, width, height, channels) { Object.assign(this, { data, width, height, channels }); } }
const conf = (o, dtype) => {
  if (o.revision !== ${JSON.stringify(CS_REV)}) throw new Error("revisão errada: " + o.revision);
  if (dtype && o.dtype !== dtype) throw new Error("dtype errado: " + o.dtype);
  if (GPU === "falha" && o.device === "webgpu") throw new Error("WebGPU falhou (teste)");
  if (dtype && o.device !== "webgpu" && o.device !== "wasm") throw new Error("device errado: " + o.device);
};
const D = 4 + 24 + 4;
function imagem(im) {
  const { data, width: w, height: h } = im, v = new Float32Array(D), n = w * h, cel = new Float64Array(24), cnt = new Float64Array(8);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2];
    CENAS.forEach((c, k) => { if (CORES[c].some(([R, G, B]) => (r - R) ** 2 + (g - G) ** 2 + (b - B) ** 2 < 1600)) v[k] += 1; });
    const cl = Math.min(1, Math.floor(y / h * 2)) * 4 + Math.min(3, Math.floor(x / w * 4));
    cel[cl * 3] += r; cel[cl * 3 + 1] += g; cel[cl * 3 + 2] += b; cnt[cl]++;
  }
  for (let k = 0; k < 4; k++) v[k] = Math.min(1, v[k] / n * 6);
  for (let j = 0; j < 24; j++) v[4 + j] = (cel[j] / cnt[Math.floor(j / 3)] - 128) / 128 * .15;
  return v;
}
function texto(s) {
  const v = new Float32Array(D), t = s.toLowerCase();
  CENAS.forEach((c, k) => { if (PALAVRAS[c].some(p => new RegExp("\\\\b" + p).test(t))) v[k] = .3; });
  let x = 7; for (const ch of t) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  for (let j = 0; j < 4; j++) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; v[28 + j] = x / 4294967296 - .5; }
  let m = 0; for (let j = 28; j < 32; j++) m += v[j] ** 2; m = Math.sqrt(m); for (let j = 28; j < 32; j++) v[j] /= m;
  return v;
}
export const AutoTokenizer = { from_pretrained: async (id, o) => { conf(o); return (texts, op) => ({ texto: texts[0] }); } };
export const AutoProcessor = { from_pretrained: async (id, o) => { conf(o); return async im => ({ im }); } };
export const CLIPTextModelWithProjection = { from_pretrained: async (id, o) => { conf(o, "q8"); return async x => ({ text_embeds: { data: texto(x.texto) } }); } };
export const CLIPVisionModelWithProjection = { from_pretrained: async (id, o) => { conf(o, "fp32"); return async x => ({ image_embeds: { data: imagem(x.im) } }); } };
`;

/* troca a biblioteca pelo modelo de teste e conta os pedidos ao Hugging Face (não deve haver nenhum) */
export async function modeloFalso(page, op) {
  const pedidos = { lib: 0, hf: 0 };
  await page.route(CS_LIB, r => { pedidos.lib++; r.fulfill({ contentType: "text/javascript", body: falso(op), headers: { "Access-Control-Allow-Origin": "*" } }); });
  await page.route("https://huggingface.co/**", r => { pedidos.hf++; r.abort(); });
  return pedidos;
}
