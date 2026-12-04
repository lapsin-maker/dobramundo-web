# Dobramundo Web

![Dobramundo](docs/logo.jpg)

**Dobre o papel, voe e transforme o mundo.** Versão para navegador do Dobramundo: um exergame em que a criança pilota com o corpo um avião de papel reciclado pela Amazônia e pela Caatinga e constrói uma vila solarpunk. Vai rodar por um link, com webcam, mouse ou teclado, sem instalar nada.

> **Em construção.** O jogo completo, em Python, está em [lapsin-maker/dobramundo](https://github.com/lapsin-maker/dobramundo) (versão 1.7, com instaladores e cartucho do T-TEA). Este repositório começou a partir do histórico dele.

## Tecnologia

- [three.js](https://threejs.org/) para o mundo 3D, em estilo papel e aquarela
- TypeScript e [Vite](https://vite.dev/)
- [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) (PoseLandmarker): o vídeo da webcam é processado no próprio navegador e não sai do computador
- Vitest para as regras do jogo e Playwright para os testes no navegador

## Rodar localmente

Requer Node.js 20 ou mais novo.

```bash
npm install
npm run dev
```

`npm install` copia os arquivos wasm do MediaPipe para `public/mediapipe/` (`tools/copiar_mediapipe.mjs`, também chamado antes de `dev` e `build`); essa pasta não vai para o Git.

| Comando            | O que faz                                       |
| ------------------ | ----------------------------------------------- |
| `npm run dev`      | Servidor de desenvolvimento                     |
| `npm test`         | Testes das regras (Vitest)                      |
| `npm run lint`     | ESLint e Prettier                               |
| `npm run build`    | Site final em `dist/`                           |
| `npm run test:e2e` | Testes no navegador (Playwright), sobre o build |

## O que já dá para fazer

O ciclo completo funciona na Amazônia (Manaus): **voar, coletar, melhorar e voltar**.

1. **Jogar** na capa leva à escolha do piloto: criar, abrir, apagar (com confirmação), exportar e importar o piloto em JSON. Até 8 pilotos por navegador, guardados no IndexedDB.
2. Na primeira vez: aviso ao supervisor (consentimento guardado no piloto), montar o piloto e uma abertura curta, que dá para pular.
3. **Vila**: recursos, melhorias com custo (cada obra tem um pedido do morador), e portas para mapa, hangar, piloto e opções.
4. **Mapa** (estrelas e cidade transformada; a Caatinga aparece como "em breve") e **preparação** (ritmo Normal ou Difícil e controle).
5. **Voo**, com música do bioma e efeitos sonoros, e **resultado** com recursos ganhos, estrelas novas, recorde e a próxima obra da vila.
6. **Hangar**: aviões, cores, padrões (comprados com pontos) e peças (instaladas com recursos).
7. **Opções** em quatro abas: Controle, Som e imagem, Acessibilidade e Supervisor (exploração, apoio, limite de voo, histórico de voos).

O piloto é salvo depois de cada voo, compra, melhoria e mudança de opção. Mapa de telas e regras em [docs/fluxo-telas.md](docs/fluxo-telas.md).

## Controles

Na preparação do voo, "Como você vai jogar?" escolhe o controle (a opção fica salva no piloto): **Teclado e mouse** ou um de seis segmentos do corpo (pés, tronco em pé, tronco sentado, mão esquerda, mão direita, cabeça).

| Controle                 | Como funciona                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------ |
| Setas ou WASD (e Espaço) | Movem o avião. O teclado sempre vence os outros controles, para o supervisor assumir quando precisar   |
| Mouse ou toque           | Aponte sobre a tela: o avião vai até o ponto                                                           |
| Corpo (webcam)           | Depois de calibrar a postura de repouso (cerca de 2 s parado), o deslocamento do segmento leva o avião |
| `P` ou `Esc`             | Pausam e retomam                                                                                       |

Prioridade no voo: teclado, depois corpo, depois mouse.

Com o corpo:

- **Consentimento.** Antes de pedir a câmera, o jogo explica o que acontece com a imagem e deixa jogar sem câmera.
- **Calibração.** Uma prévia espelhada mostra o esqueleto, a instrução do segmento e a contagem dos 2 s de repouso, com aviso se o segmento não está visível.
- **Presença.** Se o segmento fica fora da câmera por 1,0 s, o voo pausa ("Volte para a frente da câmera"); depois de 1,2 s de volta, ele retoma sozinho. Uma ausência de 3,0 s apaga o repouso e o jogo calibra de novo quando a pessoa volta e fica parada. No voo há uma miniatura opcional da câmera e um indicador de presença.
- **Menus.** Em todas as telas (capa, menus, pausa e resultado), o segmento move um cursor e o botão é escolhido ficando parado sobre ele por 2 s, ou 3 s nos editores de piloto e hangar (um anel mostra o progresso; os tempos mudam nas opções). Mouse e teclado continuam funcionando sempre.
- **Sem câmera, sem permissão ou sem suporte.** A preparação do voo mostra uma mensagem clara e o jogo segue com teclado e mouse.

## Privacidade

- O vídeo da webcam é processado **só neste computador**, no navegador. Ele nunca é gravado nem enviado a nenhum servidor.
- A câmera só é pedida depois do consentimento na tela do jogo e é desligada ao escolher "Teclado e mouse".
- O detector de pose (MediaPipe) e seus arquivos wasm são servidos pelo próprio site (`public/models/` e `public/mediapipe/`): não há CDN nem chamada a terceiros.
- O navegador só libera a câmera em conexão segura (HTTPS ou `localhost`).

## Testes sem câmera

Com `?teste=1&pose=sintetica`, uma fonte sintética no lugar da webcam recebe poses por `window.__dobramundo.pose(landmarks | null)`, com os 33 pontos no formato do MediaPipe (`x`, `y`, `z`, `visibility`; `null` = ninguém na imagem). Os testes de ponta a ponta (`e2e/webcam.spec.ts`) usam isso. Também com `teste=1`: `memoria=1` guarda os pilotos só em memória e `perfil=pronto` faz "Jogar" abrir um piloto já montado, direto na vila (`e2e/ciclo.spec.ts` percorre o cadastro de verdade). O gancho ainda expõe `tela`, `perfil`, `salvar()` e `salvo()`. Detalhes em [docs/controle-corpo.md](docs/controle-corpo.md).

## Etapas

| Etapa | Entrega                                                            |
| ----- | ------------------------------------------------------------------ |
| 0     | Estrutura, CI e publicação no GitHub Pages                         |
| 1     | Regras do jogo em TypeScript, com os testes da versão Python       |
| 2     | Voo jogável em Manaus, com teclado e mouse                         |
| 3     | Controle pela webcam: segmentos do corpo, calibração e permanência |
| 4     | Vila, mapa, hangar, piloto, melhorias, perfis e som                |
| 5     | Caatinga, acabamento em aquarela e acessibilidade                  |
| 6     | Funcionamento offline, desempenho e versão 2.0                     |

## Documentos

- [GDD v10](docs/GDD_Dobramundo_v10.pdf)
- [Regras do jogo em TypeScript](docs/regras.md): módulos, paridade com o Python e a diferença no sorteio
- [Fluxo de telas, perfil e opções](docs/fluxo-telas.md): telas, o que cada opção liga e o que ainda só fica salvo
- [Controle pelo corpo](docs/controle-corpo.md): porte do controle do Python, webcam, presença e permanência
- [Guia do jogo e arquitetura da versão Python](docs/referencia-python/), referência para o porte
- [Créditos das aquarelas](docs/creditos-aquarela.txt)

## Licença

[CC BY 4.0](LICENSE). Fontes Fredoka, Nunito e Patrick Hand sob a SIL Open Font License (`public/fonts/OFL-*.txt`).

Desenvolvido pela Liga de Psiquiatria e Neurociências da CENSUPEG, com o apoio da Ciências e Cognição, a partir do Dobramundo da 3ª ExerGame Jam do LARVA/UDESC.
