// Prévia social do GitHub (1280x640) em assets/social-preview.png. Usa o Playwright dos testes.
// Rodar: cd tests && node ../scripts/gerar-previa-social.mjs
// Logo + nome + frase à esquerda, captura da busca por conteúdo à direita
import { createRequire } from "node:module"; import fs from "node:fs"; import { fileURLToPath } from "node:url";
const require = createRequire(new URL("../tests/package.json", import.meta.url));
const { chromium } = require("@playwright/test");
const R = fileURLToPath(new URL("../assets/", import.meta.url));
const b64 = f => fs.readFileSync(R + f).toString("base64");
const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;width:1280px;height:640px;overflow:hidden;font-family:"Segoe UI",system-ui,sans-serif;color:#e8edf4;
 background:radial-gradient(900px 500px at 85% 20%,#1c3a6b 0%,transparent 60%),linear-gradient(135deg,#0b1220,#0e1a2e 60%,#0b1220)}
.l{position:absolute;left:72px;top:0;bottom:0;width:470px;display:flex;flex-direction:column;justify-content:center;gap:22px}
.brand{display:flex;align-items:center;gap:20px}
.brand img{width:96px;height:96px;filter:drop-shadow(0 8px 24px rgba(0,0,0,.5))}
h1{font-size:64px;margin:0;letter-spacing:-1px}
p{font-size:27px;line-height:1.35;margin:0;color:#c3cede}
.tags{display:flex;flex-wrap:nowrap;gap:8px;margin-top:6px}
.tags span{font-size:17px;padding:5px 12px;border-radius:999px;background:rgba(95,160,255,.14);color:#9cc4ff;border:1px solid rgba(95,160,255,.3)}
.shot{position:absolute;left:600px;top:70px;width:780px;height:500px;border-radius:18px;overflow:hidden;border:1px solid rgba(255,255,255,.12);box-shadow:0 30px 80px rgba(0,0,0,.6)}
.shot img{width:1440px;margin-left:-250px;margin-top:-50px}
</style>
<div class="l"><div class="brand"><img src="data:image/svg+xml;base64,${b64("logo.svg")}"><h1>PhotoView</h1></div>
<p>Suas fotos na linha do tempo, no mapa e numa viagem no tempo. Tudo no navegador: nenhuma foto sai do seu computador.</p>
<div class="tags"><span>Mapa</span><span>Pessoas</span><span>Busca por conteúdo</span><span>Offline</span></div></div>
<div class="shot"><img src="data:image/png;base64,${b64("tela-conteudo-praia.png")}"></div>`;
const br = await chromium.launch({ channel: "chrome" }); const p = await br.newPage({ viewport: { width: 1280, height: 640 } });
await p.setContent(html); await p.waitForTimeout(400);
await p.screenshot({ path: R + "social-preview.png" }); await br.close();
