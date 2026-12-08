# Novidades do PhotoView

O que mudou em cada versão, da mais nova para a mais antiga. Para baixar uma versão, veja a página
[Releases](https://github.com/LuccaBueno/photoview/releases). O site (https://luccabueno.github.io/photoview/)
está sempre na versão mais nova.

## v1.6 — 8 de dezembro de 2026

- **Busca por conteúdo** (nova, vem desligada): agora dá para achar fotos pelo que aparece nelas. Escreva `praia`, `cachorro`, `pôr do sol` ou `bolo de aniversário` na busca e o PhotoView mostra essas fotos, mesmo que o nome do arquivo não diga nada.
  - **Para ligar:** toque na estrelinha ✨ dentro da caixa de busca (ou em **⋯ › Busca por conteúdo…**). Antes de ativar, um aviso explica tudo.
  - **Download único:** na primeira vez, o navegador baixa um modelo de inteligência artificial de 113 MB. Depois funciona sem internet.
  - **Privacidade:** as fotos são olhadas só no seu computador. Nenhuma foto é enviada, nem o que você busca.
  - **Sem pressa:** a barra mostra o andamento ("Analisando conteúdo: 1.240 de 5.000"). Dá para tocar em **Pausar** e continuar depois, até em outro dia. Quando você abre o PhotoView de novo, só as fotos novas são analisadas.
  - **Resultados:** aparecem da foto mais parecida para a menos parecida, com o selo **por conteúdo**, junto com o que a busca já encontrava (lugar, data, pessoa). Se preferir, toque em **Por data**. Fotos com pouca chance de estarem certas ficam de fora.
  - **Junto com os filtros:** `praia 2024 ana` mostra as fotos de praia de 2024 em que a Ana aparece.
  - **Palavra desconhecida:** se o PhotoView não conhecer uma palavra, aparece uma dica para tentar uma palavra mais simples ou em inglês. Palavras em inglês funcionam direto.
  - **Fotos parecidas:** ao abrir uma foto, o botão **Fotos parecidas com esta** mostra as fotos semelhantes.
  - **Apagar tudo:** o botão **Apagar dados da busca por conteúdo** apaga o modelo e o que foi guardado, e desliga a função. Suas fotos nunca são tocadas.

## v1.5.1 — 8 de dezembro de 2026

- **Pessoas**: se você pausar a análise de rostos bem no meio de uma foto, essa foto não é analisada de novo quando você tocar em **Continuar**.

## v1.5 — 8 de dezembro de 2026

- **Pessoas** (aba nova, vem desligada): o PhotoView junta as fotos de cada pessoa pelo rosto.
  - O reconhecimento roda só no seu computador. Nenhuma foto, rosto ou nome é enviado.
  - Na primeira vez, o navegador baixa os modelos de reconhecimento (cerca de 13 MB); depois funciona sem internet.
  - A análise mostra o progresso, pode ser pausada e continua de onde parou nas pastas lembradas.
  - Dê nomes, junte duas pessoas, tire uma foto que não é daquela pessoa, esconda alguém e escolha a foto de capa.
  - **Precisão** ajusta se os rostos parecidos ficam mais juntos ou mais separados. O que você corrige à mão sempre vale mais.
  - O botão **Apagar todos os dados de rostos** apaga tudo e desliga a função.
- **Filtro Quem**: veja as fotos de uma pessoa ou as fotos em que várias aparecem juntas ("fotos com Ana e João").
- A **busca** também aceita o nome da pessoa.
- No **visualizador**, os rostos da foto aparecem com o nome; passar o mouse marca o rosto na foto.
- A **Retrospectiva do ano** mostra as pessoas que mais apareceram.

## v1.4.1 — 5 de dezembro de 2026

- Nas fotos de exemplo, o ponto de Foz do Iguaçu fica no centro da cidade.

## v1.4 — 5 de dezembro de 2026

- **Visualizador completo**: zoom com a roda do mouse ou dois cliques, arrastar a foto ampliada, deslizar no celular, mini mapa e painel de informações que pode ser escondido. As setas passam por todas as fotos mostradas, não só as do dia.
- **Live Photos do iPhone**: a foto e o vídeo curto viram um item só, com o botão para tocar o movimento.
- **Fotos HEIC do iPhone** abertas em tamanho real.
- **Google Takeout**: a data e o local do arquivo `.json` ao lado de cada foto são usados quando a foto não tem essas informações.
- **Revisar** (aba nova): sequências de fotos quase iguais e fotos borradas ou escuras. Nada é apagado.
- **Retrospectiva do ano**, que pode ser salva como imagem, e **Gravar vídeo** na viagem no tempo.
- **Português ou inglês**: um botão no alto da tela troca todos os textos.
- Todos os municípios do Brasil (lista oficial do IBGE) para dar nome aos lugares; bairros e ilhas contam como a cidade.
- Arquivos iguais adicionados mais de uma vez aparecem como cópias.

## v1.3 — 1º de dezembro de 2026

- **Visual novo**, com cara de app de fotos: tema claro ou escuro (ou automático), barra lateral e uma barra de ferramentas só.
- **Instalar como app** pelo Chrome ou pelo Edge: abre numa janela própria, funciona sem internet e avisa quando há versão nova.

## v1.2.1 — 1º de dezembro de 2026

- Os mapas **Ruas**, **Claro** e **Escuro** passam a vir da Esri, sem precisar de cadastro, com os nomes dos lugares opcionais.

## v1.2 — 1º de dezembro de 2026

- **Mapa**: ver só as fotos de uma área, passar o tempo mês a mês, países visitados pintados, miniaturas das fotos de perto e a rota de cada viagem.
- **Busca única e filtros** por hora do dia, dia da semana, viagem, vários lugares, fotos em pé ou deitadas e tamanho do arquivo.
- **Pastas lembradas abrem em segundos**: o navegador guarda um índice e só lê os arquivos novos.
- **Favoritos e álbuns**, **apresentação** em tela cheia com as suas músicas e **lista em planilha** (CSV).
- Rápido mesmo com 50 mil fotos.

## v1.1 — 14 de novembro de 2026

- **Download mais fácil**: um arquivo só, `PhotoView.html`, com o passo a passo na página de download.
- Botão **Baixar** no site e imagens de exemplo na página do projeto.

## v1.0 — 14 de novembro de 2026

- Primeira versão: **linha do tempo** por anos, meses, dias ou momentos, **mapa** com todas as fotos, **viagem no tempo** pelo mapa, **Neste dia** e **Números**.
- Tudo acontece no navegador: as fotos nunca são alteradas, copiadas ou enviadas.
