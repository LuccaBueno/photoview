// Lista os textos da interface que ainda não têm tradução em src/js/00-en.js.
// Uso: node scripts/chaves-idioma.js          (mostra o que falta; sai com erro se faltar algo)
//      node scripts/chaves-idioma.js --todas  (mostra todas as chaves encontradas)
// Procura: T("..."), tx`...` (com {} no lugar de cada valor), plural(n, "a", "b"), textos e atributos
// fixos do src/photoview.html e textos fixos dentro do HTML montado no JavaScript.
const fs = require("fs"), path = require("path"), vm = require("vm");
const RAIZ = path.resolve(__dirname, ".."), JS = path.join(RAIZ, "src", "js");
const EN = (() => { const c = { EN: null }; vm.runInNewContext(fs.readFileSync(path.join(JS, "00-en.js"), "utf8") + ";EN_OUT = EN;", c); return c.EN_OUT; })();
const keys = new Map(), add = (k, onde) => { k = k.replace(/\s+/g, " ").trim(); if (k && /[A-Za-zÀ-ú]{2,}/.test(k) && !keys.has(k)) keys.set(k, onde); };
const PTW = /[ãõçáéíóúâêôàÁÉÍÓÚÂÊÔÃÕÇ]|\b(de|do|da|dos|das|em|com|sem|para|e|ou|a|o|as|os|um|uma|no|na|nos|nas|ao|se|que|foto|fotos|mapa|data|local|lugar|lugares|ano|anos|dia|dias|ver|abrir|toque|todos|todas|fechar|mais|menos|tema|claro|escuro|ruas|pontos|cor|nomes|cidades|anterior|próxima|pausar|reproduzir|continuar|criar|cancelar|salvar|concluir|desmarcar|selecionar|filtros|busca|buscar|lista|tamanho|arquivo|aviso|hora|câmera|lente|exposição|coordenadas|viagem|viagens|vídeo|vídeos|favoritar|favorita|favoritos|álbum|álbuns|apresentação|mês|meses|semana|madrugada|manhã|tarde|noite|domingo|segunda|terça|quarta|quinta|sexta|sábado|item|itens|melhor|devagar|normal|rápido|turbo|automático|resumo|destaques|quantidade|incluir|período|tudo|anos|meses|momentos|dias|números|revisar|neste|idioma|instalar|baixar|adicionar|limpar|esquecer|atalhos|teclado|sair|música|som|agrupadas|calor|satélite|simples|aproximar|voltar|lugares|países|paradas|estimado|origem|perto)\b/i;
const pt = s => PTW.test(s.replace(/\{\}/g, " "));

for (const f of fs.readdirSync(JS).filter(f => f.endsWith(".js") && !["00-en.js", "00-idioma.js"].includes(f))) {
  const s = fs.readFileSync(path.join(JS, f), "utf8");
  for (const m of s.matchAll(/\bT\(\s*"((?:[^"\\]|\\.)*)"\s*\)/g)) add(JSON.parse(`"${m[1]}"`), f);
  for (const m of s.matchAll(/\bT\(([^()]*\?[^()]*)\)/g)) for (const q of m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)) if (pt(q[1])) add(JSON.parse(`"${q[1]}"`), f);
  for (const m of s.matchAll(/\btx`((?:[^`\\]|\\.|`(?:[^`\\]|\\.)*`)*?)`/g)) add(m[1].replace(/\$\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g, "{}"), f);
  for (const m of s.matchAll(/plural\([^,]+,\s*"([^"]+)",\s*"([^"]+)"\)/g)) { add(m[1], f); add(m[2], f); }
  /* textos fixos entre tags em HTML montado no JS, e atributos title/aria-label/placeholder */
  for (const m of s.matchAll(/>([^<>`$]{2,})</g)) { const v = m[1].trim(); if (pt(v) && !/[{}=;()]/.test(v)) add(v, f); }
  for (const m of s.matchAll(/(?:title|aria-label|placeholder)="([^"$]{2,})"/g)) if (pt(m[1])) add(m[1], f);
  /* argumentos de texto de funções que montam a tela */
  for (const m of s.matchAll(/\b(?:emptyHTML|toast|ask|segB|chk|add)\(([^;]*)/g)) for (const q of m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)) if (pt(q[1]) && !/^[a-z]+$/.test(q[1]) || /^[A-ZÁÉÍÓÚ]/.test(q[1]) && q[1].includes(" ")) add(JSON.parse(`"${q[1]}"`), f);
  for (const m of s.matchAll(/\b(?:name|text|ok|NAMES|label):\s*"((?:[^"\\]|\\.)*)"/g)) if (pt(m[1]) || /^[A-ZÁÉÍÓÚ]/.test(m[1])) add(JSON.parse(`"${m[1]}"`), f);
}
const html = fs.readFileSync(path.join(RAIZ, "src", "photoview.html"), "utf8");
const body = html.slice(html.indexOf("<body>"), html.indexOf("<script src="));
for (const m of body.matchAll(/>([^<>]+)</g)) add(m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"), "photoview.html");
for (const m of body.matchAll(/(?:title|aria-label|placeholder|alt)="([^"]+)"/g)) add(m[1].replace(/&amp;/g, "&"), "photoview.html");

const ignorar = new Set(["PhotoView", "Live", "Live Photo", "GPS", "CSV", "PNG", "WebM", "HEIC", "EXIF", "Google Takeout", "English", "Português", "OK", "Esc", "P", "S", "F", "L", "I", "T", "?", "/"]);
const todas = process.argv.includes("--todas");
const falta = [...keys].filter(([k]) => !ignorar.has(k) && !/^[a-z]\.\w+$/.test(k) && (todas || EN[k] == null) && !/^[\d\s.,:/·×–\-—+()%]+$/.test(k) && !/^[A-Z][a-z]+ [A-Z]/.test(k) && !/^(Pinda|Roma|Lisboa|Porto|Veneza)/.test(k));
for (const [k, f] of falta) console.log(JSON.stringify(k) + "  // " + f);
if (!todas) { console.error(`${falta.length} sem tradução (de ${keys.size} encontradas)`); process.exit(falta.length ? 1 : 0); }
