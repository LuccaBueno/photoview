// Detector de rostos de teste: no lugar da biblioteca real (face-api), acha os quadrados coloridos desenhados
// por fotos/gerar-fotos.mjs (e a pele dos personagens ilustrados). Cada cor é uma pessoa: a assinatura é a mesma base para a cor mais um ruído
// pequeno que depende da posição (distância ~0,5 entre fotos da mesma pessoa e ~1,1 entre pessoas).
import { CORES_ROSTO, CORES_ILUSTRADAS } from "../fotos/gerar-fotos.mjs";

export const FACE_LIB = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js";
export const FACE_MODELS = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model/";

export const FALSO = `(() => {
  const CORES = ${JSON.stringify([...CORES_ROSTO, ...CORES_ILUSTRADAS])};
  const vec = (seed, amp) => { const v = new Float32Array(128); let s = seed >>> 0; let n = 0;
    for (let j = 0; j < 128; j++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; v[j] = s / 4294967296 - .5; n += v[j] * v[j]; }
    n = Math.sqrt(n); for (let j = 0; j < 128; j++) v[j] = v[j] / n * amp; return v; };
  const BASE = CORES.map((c, i) => vec(1000 + i * 77, .8));
  window.__rostos = { chamadas: 0, modelos: [] };
  const net = nome => ({ loadFromUri: async u => { window.__rostos.modelos.push(nome); } });
  function achar(cv) {
    window.__rostos.chamadas++;
    const w = cv.width, h = cv.height, d = cv.getContext("2d").getImageData(0, 0, w, h).data, cor = new Int8Array(w * h).fill(-1);
    for (let j = 0, i = 0; j < w * h; j++, i += 4)
      for (let k = 0; k < CORES.length; k++) { const c = CORES[k];
        if ((d[i] - c[0]) ** 2 + (d[i + 1] - c[1]) ** 2 + (d[i + 2] - c[2]) ** 2 < 900) { cor[j] = k; break; } }
    /* o rosto de cada cor é o maior bloco conectado de pixels dessa cor (pixels soltos, em bordas do JPEG, não contam) */
    const best = CORES.map(() => null), visto = new Uint8Array(w * h), fila = new Int32Array(w * h);
    for (let j0 = 0; j0 < w * h; j0++) {
      const k = cor[j0]; if (k < 0 || visto[j0]) continue;
      let a = 0, b = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; fila[b++] = j0; visto[j0] = 1;
      while (a < b) { const j = fila[a++], x = j % w, y = (j - x) / w;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const n of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1])
          if (n >= 0 && !visto[n] && cor[n] === k) { visto[n] = 1; fila[b++] = n; } }
      if (!best[k] || b > best[k].n) best[k] = { n: b, x0, x1, y0, y1 };
    }
    const out = [];
    best.forEach((m, k) => {
      if (!m || m.n < 150) return;
      const box = { x: m.x0, y: m.y0, width: m.x1 - m.x0 + 1, height: m.y1 - m.y0 + 1 };
      const r = vec(Math.round(box.x * 31 + box.y * 17 + box.width), .35), desc = new Float32Array(128);
      for (let j = 0; j < 128; j++) desc[j] = BASE[k][j] + r[j];
      out.push({ detection: { box, score: .97 }, descriptor: desc });
    });
    return out;
  }
  window.faceapi = {
    nets: { ssdMobilenetv1: net("ssd"), faceLandmark68Net: net("landmarks"), faceRecognitionNet: net("recognition") },
    SsdMobilenetv1Options: function (o) { Object.assign(this, o); },
    detectAllFaces: cv => ({ withFaceLandmarks: () => ({ withFaceDescriptors: async () => { if (window.__rostosAtraso) await new Promise(r => setTimeout(r, window.__rostosAtraso)); while (window.__rostosTrava) await new Promise(r => setTimeout(r, 50)); return achar(cv); } }) })
  };
})();`;

/* window.__rostosAtraso (ms) deixa cada análise mais lenta; window.__rostosTrava = true segura a análise até voltar a false */
/* troca a biblioteca pelo detector de teste e conta os pedidos dos modelos reais (não deve haver nenhum) */
export async function detectorFalso(page) {
  const pedidos = { lib: 0, modelos: 0 };
  await page.route(FACE_LIB, r => { pedidos.lib++; r.fulfill({ contentType: "text/javascript", body: FALSO }); });
  await page.route(FACE_MODELS + "**", r => { pedidos.modelos++; r.abort(); });
  return pedidos;
}
