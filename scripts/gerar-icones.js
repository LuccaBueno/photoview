// Gera os ícones do app instalável (assets/icons/*.png) a partir de assets/logo.svg.
// O ícone usa o desenho do logo sem a palavra "photoview" (fica ilegível em tamanhos pequenos).
// Uso: npm i puppeteer-core@24  &&  node scripts/gerar-icones.js
// Precisa do Chrome ou do Edge instalado (ou indique o caminho em CHROME=...).
const fs = require("fs"), path = require("path");
const puppeteer = require("puppeteer-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "assets", "icons");
const CHROMES = [process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].filter(Boolean);

const logo = fs.readFileSync(path.join(ROOT, "assets", "logo.svg"), "utf8");
const inner = logo.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/<text[\s\S]*?<\/text>/g, "").trim();
const BG = "#0e1a2e";
// ícone comum: o quadrado arredondado do logo, com fundo transparente nos cantos
const plain = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 4 152 152">${inner}</svg>`;
// "maskable" e Apple: fundo até a borda e desenho reduzido para caber na área segura
const full = s => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" fill="${BG}"/><g transform="translate(80 80) scale(${s}) translate(-80 -80)">${inner}</g></svg>`;

const JOBS = [
  ...[32, 72, 96, 128, 144, 152, 192, 256, 384, 512].map(n => ({ file: `icon-${n}.png`, size: n, svg: plain })),
  { file: "maskable-192.png", size: 192, svg: full(0.78) },
  { file: "maskable-512.png", size: 512, svg: full(0.78) },
  { file: "apple-touch-icon.png", size: 180, svg: full(0.9) },
];

(async () => {
  const exe = CHROMES.find(p => fs.existsSync(p));
  if (!exe) throw new Error("Chrome ou Edge não encontrado. Use CHROME=caminho/do/navegador");
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage();
  for (const j of JOBS) {
    await page.setViewport({ width: j.size, height: j.size, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:${j.size}px;height:${j.size}px}</style>${j.svg}`);
    await page.screenshot({ path: path.join(OUT, j.file), omitBackground: true, clip: { x: 0, y: 0, width: j.size, height: j.size } });
    console.log("ok", j.file);
  }
  await browser.close();
})().catch(e => { console.error(e.message); process.exit(1); });
