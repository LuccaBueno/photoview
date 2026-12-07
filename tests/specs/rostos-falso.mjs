// Detector de rostos de teste: no lugar da biblioteca real (face-api), acha os quadrados coloridos desenhados
// por fotos/gerar-fotos.mjs. Cada cor é uma pessoa: a assinatura é a mesma base para a cor mais um ruído
// pequeno que depende da posição (distância ~0,5 entre fotos da mesma pessoa e ~1,1 entre pessoas).
import { CORES_ROSTO } from "../fotos/gerar-fotos.mjs";

export const FACE_LIB = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js";
export const FACE_MODELS = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model/";

export const FALSO = `(() => {
  const CORES = ${JSON.stringify(CORES_ROSTO)};
  const vec = (seed, amp) => { const v = new Float32Array(128); let s = seed >>> 0; let n = 0;
    for (let j = 0; j < 128; j++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; v[j] = s / 4294967296 - .5; n += v[j] * v[j]; }
    n = Math.sqrt(n); for (let j = 0; j < 128; j++) v[j] = v[j] / n * amp; return v; };
  const BASE = CORES.map((c, i) => vec(1000 + i * 77, .8));
  window.__rostos = { chamadas: 0, modelos: [] };
  const net = nome => ({ loadFromUri: async u => { window.__rostos.modelos.push(nome); } });
  function achar(cv) {
    window.__rostos.chamadas++;
    const w = cv.width, h = cv.height, d = cv.getContext("2d").getImageData(0, 0, w, h).data, bx = CORES.map(() => null);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      for (let k = 0; k < CORES.length; k++) { const c = CORES[k];
        if ((d[i] - c[0]) ** 2 + (d[i + 1] - c[1]) ** 2 + (d[i + 2] - c[2]) ** 2 < 1600) {
          const b = bx[k] || (bx[k] = { x0: x, y0: y, x1: x, y1: y, n: 0 });
          b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); b.n++; } }
    }
    const out = [];
    bx.forEach((b, k) => { if (!b || b.n < 30) return;
      const box = { x: b.x0, y: b.y0, width: b.x1 - b.x0 + 1, height: b.y1 - b.y0 + 1 };
      const r = vec(Math.round(box.x * 31 + box.y * 17 + box.width), .35), desc = new Float32Array(128);
      for (let j = 0; j < 128; j++) desc[j] = BASE[k][j] + r[j];
      out.push({ detection: { box, score: .97 }, descriptor: desc }); });
    return out;
  }
  window.faceapi = {
    nets: { ssdMobilenetv1: net("ssd"), faceLandmark68Net: net("landmarks"), faceRecognitionNet: net("recognition") },
    SsdMobilenetv1Options: function (o) { Object.assign(this, o); },
    detectAllFaces: cv => ({ withFaceLandmarks: () => ({ withFaceDescriptors: async () => { if (window.__rostosAtraso) await new Promise(r => setTimeout(r, window.__rostosAtraso)); return achar(cv); } }) })
  };
})();`;

/* troca a biblioteca pelo detector de teste e conta os pedidos dos modelos reais (não deve haver nenhum) */
export async function detectorFalso(page) {
  const pedidos = { lib: 0, modelos: 0 };
  await page.route(FACE_LIB, r => { pedidos.lib++; r.fulfill({ contentType: "text/javascript", body: FALSO }); });
  await page.route(FACE_MODELS + "**", r => { pedidos.modelos++; r.abort(); });
  return pedidos;
}
