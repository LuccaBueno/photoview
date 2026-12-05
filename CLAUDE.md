# PhotoView - Galeria

Galeria de fotos que roda 100% no navegador. Um único arquivo HTML, sem servidor.

## Estrutura
- `src/photoview.html`: HTML + CSS (tokens em `:root` = claro e `[data-theme="dark"]` = escuro; azul `--accent` é a cor de ação, laranja `--stamp` só para carimbo de data e viagens). Marcadores substituídos no build: `/*__LEAFLET_CSS__*/`, `__MUNDO__`, `__CIDADES__`, `__PAISES__`, `/*__APP__*/` e `<!--__PWA__-->` (recebe `src/pwa-head.html` só no `index.html`).
- Layout: cabeçalho fixo, `.rail` (barra lateral no computador, barra inferior abaixo de 900 px), `#toolbar` fixa com busca/filtros/agrupar/lupas/menu ⋯. Ícones: Lucide por CDN, gerados com `ic("nome")` no JS ou `<i data-ic="nome">` no HTML.
- `src/js/*.js`: lógica, dividida por assunto e juntada pelo `scripts/build.py` em ordem de nome num único `<script>` (todos compartilham o mesmo escopo; `const` de um arquivo vale nos outros). `00-base` (`$`, `esc`, `LS`, `ic`, `Theme`, `Menu`), `01-estado` (`state`, formatos, `adj`), `02-lugares` (`placeOf`, `nearestCity`, `loc`), `03-exemplo` (`loadSamples`), `10-leitura` (`Takeout`, `readMedia`, `readMp4`, `makeThumb`, `ThumbQ`, `importFiles`, `Intro`), `12-heic` (`Heic`, `displaySrc`: HEIC convertido sob demanda por heic2any), `11-indice` (`Idx`, IndexedDB `photoview` v2: `dirs` e `idx`; `FS`, pastas lembradas), `20-derivados` (`derive`, `computeMoments`, `detectTrips`, `tripsIn`), `21-filtros` (`visible`, `activeFilters`, `FILTER_DEF`), `30-linha` (`tileHTML`, `renderTimeline`, `VT`, `vgrid`, `Scrub`, seleção), `40-mapa` (`GeoMap`, `MapView`, `MapTime`, `MapCfg`, `Search`), `50-viagem` (`Trip`), `51-video` (`TripVideo`: grava a viagem em WebM num canvas), `60-paginas` (Neste dia, Números), `61-albuns` (`Lib`, `AlbMenu`), `62-apresentacao` (`Show`, `exportCSV`), `64-retro` (`Retro`: retrospectiva do ano e pôster PNG), `63-revisar` (`Review`, `analyzeThumb`: nota de nitidez, brilho e assinatura de cada miniatura, guardada em `p.q` e no índice), `70-visualizador` (`LB`), `80-navegacao` (`go`, `renderAll`, `toast`, atalhos, `PWA`), `90-eventos` (eventos da página) e `99-inicio`. Código que roda ao carregar só pode usar o que vem de arquivos anteriores.
- A linha do tempo (Dias/Momentos) é virtual: `VT.build` calcula a posição de tudo e `VT.paint` só cria o que está perto da tela. Não use `document.querySelector` para achar a miniatura de uma foto qualquer; ela pode não existir na página.
- `data/cidades.json`: `[nome, país, uf, população, lat, lon, nomeOriginal?]`, em ordem de população. Gerado por `scripts/gerar-cidades.js`; traduções em `scripts/nomes-pt.json`.
- `src/sw.js` e `src/manifest.webmanifest`: app instalável do site. O build grava `sw.js` (com a versão e a lista de bibliotecas) e `manifest.webmanifest` na raiz. O arquivo baixado não tem manifesto nem service worker.
- `assets/icons/`: ícones do app, gerados por `scripts/gerar-icones.js` a partir de `assets/logo.svg`.
- `tests/`: testes de navegador (Playwright, `specs/*.spec.mjs`) e `fotos/gerar-fotos.mjs`, que desenha as fotos de teste em `tests/.fotos/` (fora do git). Rodar: `cd tests && npx playwright test` (usa o Chrome instalado; no CI, o Chromium). `.github/workflows/testes.yml` roda a cada envio.
- `scripts/build.py`: gera `index.html` (GitHub Pages), `sw.js`, `manifest.webmanifest` e `dist/PhotoView.html` (download).

## Regras
- Sempre rode `python3 scripts/build.py` depois de editar `src/`, e faça o commit do `index.html`, `sw.js` e `manifest.webmanifest` gerados (o CI falha se estiverem desatualizados). No Windows o comando é `python`.
- Funções novas ganham teste em `tests/specs/`; se precisarem de arquivos, acrescente-os ao gerador em `tests/fotos/gerar-fotos.mjs`.
- Nunca alterar, mover ou apagar os arquivos do usuário. Só leitura.
- Nada de upload: nenhuma foto ou metadado sai do navegador.
- Interface e textos em português do Brasil, com linguagem simples (o público inclui pessoas leigas).
- Bibliotecas por CDN com versão fixa (jsDelivr/cdnjs). As carregadas só quando precisa ficam numa constante `const NOME_LIB = "https://..."`, que o build também põe no service worker. Dados grandes ficam embutidos no HTML.
- Preferências do usuário vão para `localStorage` com prefixo `pv-` (ex.: `pv-favoritos`, `pv-albuns`, `pv-mapa`, `pv-tema`, `pv-inicio`, `pv-histograma`); ajustes de data em `photoview-ajustes`. Favoritos e álbuns usam a chave `caminho|tamanho` da foto.
