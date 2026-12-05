# PhotoView - Galeria

Galeria de fotos que roda 100% no navegador. Um único arquivo HTML, sem servidor.

## Estrutura
- `src/photoview.html`: HTML + CSS (tokens em `:root` = claro e `[data-theme="dark"]` = escuro; azul `--accent` é a cor de ação, laranja `--stamp` só para carimbo de data e viagens). Marcadores substituídos no build: `/*__LEAFLET_CSS__*/`, `__MUNDO__`, `__CIDADES__`, `__PAISES__`, `/*__APP__*/` e `<!--__PWA__-->` (recebe `src/pwa-head.html` só no `index.html`).
- Layout: cabeçalho fixo, `.rail` (barra lateral no computador, barra inferior abaixo de 900 px), `#toolbar` fixa com busca/filtros/agrupar/lupas/menu ⋯. Ícones: Lucide por CDN, gerados com `ic("nome")` no JS ou `<i data-ic="nome">` no HTML.
- `src/app.js`: lógica. Módulos por seção: leitura de arquivos (`readMedia`, `readMp4`), índice salvo (`Idx`, IndexedDB `photoview` v2: `dirs` e `idx`), `FS` (pastas lembradas), derivados (`derive`, `computeMoments`, `detectTrips`, `tripsIn`), filtros (`visible`, `activeFilters`, `FILTER_DEF`), linha do tempo virtual (`renderTimeline`, `VT`, `vgrid`, `Scrub`), mapa (`GeoMap`, `MapView`, `MapTime`, `MapCfg`, `Search`), viagem (`Trip`), `Lib` (favoritos e álbuns), `Show` (apresentação), `exportCSV`, `LB` (visualizador), `Theme` (tema), `Menu` (menus e painel de filtros), `Intro` (cartão inicial), `toast`, `PWA` (instalar e aviso de nova versão).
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
- Bibliotecas por CDN com versão fixa (jsDelivr/cdnjs). Dados grandes ficam embutidos no HTML.
- Preferências do usuário vão para `localStorage` com prefixo `pv-` (ex.: `pv-favoritos`, `pv-albuns`, `pv-mapa`, `pv-tema`, `pv-inicio`, `pv-histograma`); ajustes de data em `photoview-ajustes`. Favoritos e álbuns usam a chave `caminho|tamanho` da foto.
