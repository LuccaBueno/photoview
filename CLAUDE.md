# PhotoView - Galeria

Galeria de fotos que roda 100% no navegador. Um único arquivo HTML, sem servidor.

## Estrutura
- `src/photoview.html`: HTML + CSS (tokens de cor em `:root`, tema claro/escuro). Marcadores substituídos no build: `/*__LEAFLET_CSS__*/`, `__MUNDO__`, `__CIDADES__`, `__PAISES__`, `/*__APP__*/`.
- `src/app.js`: lógica. Módulos por seção: leitura de arquivos (`readMedia`, `readMp4`), índice salvo (`Idx`, IndexedDB `photoview` v2: `dirs` e `idx`), `FS` (pastas lembradas), derivados (`derive`, `computeMoments`, `detectTrips`, `tripsIn`), filtros (`visible`, `activeFilters`, `FILTER_DEF`), linha do tempo virtual (`renderTimeline`, `VT`, `vgrid`, `Scrub`), mapa (`GeoMap`, `MapView`, `MapTime`, `MapCfg`, `Search`), viagem (`Trip`), `Lib` (favoritos e álbuns), `Show` (apresentação), `exportCSV`, `LB` (visualizador).
- A linha do tempo (Dias/Momentos) é virtual: `VT.build` calcula a posição de tudo e `VT.paint` só cria o que está perto da tela. Não use `document.querySelector` para achar a miniatura de uma foto qualquer; ela pode não existir na página.
- `data/cidades.json`: `[nome, país, uf, população, lat, lon, nomeOriginal?]`, em ordem de população. Gerado por `scripts/gerar-cidades.js`; traduções em `scripts/nomes-pt.json`.
- `scripts/build.py`: gera `index.html` (GitHub Pages) e `dist/PhotoView.html` (download).

## Regras
- Sempre rode `python3 scripts/build.py` depois de editar `src/`, e faça o commit do `index.html` gerado.
- Nunca alterar, mover ou apagar os arquivos do usuário. Só leitura.
- Nada de upload: nenhuma foto ou metadado sai do navegador.
- Interface e textos em português do Brasil, com linguagem simples (o público inclui pessoas leigas).
- Bibliotecas por CDN com versão fixa (jsDelivr/cdnjs). Dados grandes ficam embutidos no HTML.
- Preferências do usuário vão para `localStorage` com prefixo `pv-` (ex.: `pv-favoritos`, `pv-albuns`, `pv-mapa`); ajustes de data em `photoview-ajustes`. Favoritos e álbuns usam a chave `caminho|tamanho` da foto.
