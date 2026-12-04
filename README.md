# Dobramundo

![Dobramundo](docs/logo.jpg)

**Dobre o papel, voe e transforme o mundo.**

Dobramundo é um exergame: a criança pilota com o corpo um avião de papel reciclado pela Amazônia e pela Caatinga, coleta resíduos e usa o que juntou para transformar uma vila em uma cidade solarpunk. Roda no navegador, sem instalar nada, com webcam, mouse ou teclado. Depois da primeira visita funciona também sem internet.

**[Jogar agora](https://lapsin-maker.github.io/dobramundo-web/)**

![Tela inicial do Dobramundo](docs/capturas/capa.png)

![Voo em Manaus](docs/capturas/voo.png)

## Como jogar

1. Toque em **Jogar** e crie um piloto (até 8 por navegador, guardados no próprio navegador).
2. Na **vila**, escolha **Voar**, depois uma cidade no **mapa** (Manaus ou Petrolina) e **Decolar**.
3. Voe desviando dos obstáculos e pegando papel, plástico, metal e vidro. Cada resíduo ajuda a transformar a cidade.
4. No **resultado** você vê o que ganhou. Use os recursos para melhorar a vila e personalizar avião e piloto no **hangar**.

### Controles

| Controle                 | Como funciona                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------ |
| Setas ou WASD (e Espaço) | Movem o avião. O teclado sempre vence os outros controles, para o supervisor assumir quando precisar   |
| Mouse ou toque           | Aponte sobre a tela: o avião vai até o ponto                                                           |
| Corpo (webcam)           | Depois de calibrar a postura de repouso (cerca de 2 s parado), o deslocamento do segmento leva o avião |
| `P` ou `Esc`             | Pausam e retomam                                                                                       |

Na preparação do voo, "Como você vai jogar?" escolhe o controle: **Teclado e mouse** ou um de seis segmentos do corpo (pés, tronco em pé, tronco sentado, mão esquerda, mão direita, cabeça). Nos menus, o segmento move um cursor e o botão é escolhido ficando parado sobre ele por alguns segundos. Detalhes em [docs/controle-corpo.md](docs/controle-corpo.md).

As **Opções** têm quatro abas: Controle, Som e imagem, Acessibilidade (alto contraste, redução de movimento, tempos de permanência) e Supervisor (apoio, limite de voo, histórico).

## Privacidade da câmera

- O vídeo da webcam é processado **só neste computador**, no navegador. Ele nunca é gravado nem enviado a nenhum servidor.
- A câmera só é pedida depois do consentimento na tela do jogo, e dá para jogar sem ela.
- O detector de pose (MediaPipe) e seus arquivos são servidos pelo próprio site: não há CDN nem chamada a terceiros.
- O navegador só libera a câmera em conexão segura (HTTPS ou `localhost`).
- Os pilotos e as opções ficam no armazenamento do navegador (IndexedDB); podem ser exportados e importados em arquivo JSON.

## Requisitos

- Um navegador atual: Chrome, Edge, Firefox ou Safari, com WebGL 2 e aceleração de hardware ligada.
- Para jogar com o corpo: uma webcam e conexão segura (o link acima já é).
- Funciona em computador; teclado e mouse bastam. A primeira visita baixa cerca de 0,5 MB para abrir e alguns MB por bioma; a câmera baixa cerca de 20 MB uma única vez (depois fica guardada para uso offline).
- Offline: depois da primeira visita o jogo abre sem internet. A Caatinga e a câmera ficam disponíveis offline depois de usadas uma vez.

## Rodar e testar

Requer Node.js 20 ou mais novo.

```bash
npm install
npm run dev
```

`npm install` copia os arquivos wasm do MediaPipe para `public/mediapipe/` (`tools/copiar_mediapipe.mjs`); essa pasta não vai para o Git.

| Comando                        | O que faz                                                                                    |
| ------------------------------ | -------------------------------------------------------------------------------------------- |
| `npm run dev`                  | Servidor de desenvolvimento                                                                  |
| `npm test`                     | Testes das regras (Vitest)                                                                   |
| `npm run lint`                 | ESLint e Prettier                                                                            |
| `npm run build`                | Site final em `dist/`, com o service worker e o pré-cache                                    |
| `npm run test:e2e`             | Testes no navegador (Playwright), sobre o build: Chromium, Firefox e WebKit                  |
| `node tools/orcamento.mjs`     | Orçamento de peso do download inicial (roda na CI depois do build)                           |
| `node tools/capturar_tela.mjs` | Refaz as capturas de tela de `docs/capturas/` a partir do build                              |
| `node tools/medir_fps.mjs`     | Fps e memória por bioma, com GPU real (local; veja [docs/desempenho.md](docs/desempenho.md)) |

Na primeira vez, `npx playwright install chromium firefox webkit` baixa os navegadores dos testes. Firefox e WebKit rodam só a fumaça (`e2e/fumaca.spec.ts`).

Para publicar em um subcaminho (como o GitHub Pages), defina `BASE_PATH`, por exemplo `BASE_PATH=/dobramundo-web/ npm run build`.

### Testes sem câmera

Com `?teste=1&pose=sintetica`, uma fonte sintética no lugar da webcam recebe poses por `window.__dobramundo.pose(landmarks | null)`. Também com `teste=1`: `memoria=1` guarda os pilotos só em memória, `perfil=pronto` abre um piloto já montado direto na vila, `qualidade=alta|media|baixa` fixa a qualidade da cena e `sw=1` liga o service worker (que por padrão fica desligado nos testes). O gancho expõe ainda `tela`, `perfil`, `salvar()` e `salvo()`.

## Tecnologia

- [three.js](https://threejs.org/) para o mundo 3D, em estilo papel e aquarela
- TypeScript e [Vite](https://vite.dev/)
- [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) (PoseLandmarker)
- Service worker e manifesto escritos à mão (`tools/plugin_pwa.mjs`, `tools/sw.js`), sem dependências extras
- Vitest para as regras do jogo e Playwright para os testes no navegador

## Documentos

- [Histórico de mudanças](CHANGELOG.md)
- [GDD v10](docs/GDD_Dobramundo_v10.pdf)
- [Regras do jogo em TypeScript](docs/regras.md)
- [Fluxo de telas, perfil e opções](docs/fluxo-telas.md)
- [Controle pelo corpo](docs/controle-corpo.md)
- [Desempenho e orçamento de peso](docs/desempenho.md)
- [Guia do jogo e arquitetura da versão Python](docs/referencia-python/)
- [Créditos das aquarelas](docs/creditos-aquarela.txt) e [do áudio](docs/creditos-audio.md)

O jogo completo em Python, com instaladores e cartucho do T-TEA, está em [lapsin-maker/dobramundo](https://github.com/lapsin-maker/dobramundo).

## Licença

[CC BY 4.0](LICENSE). Fontes Fredoka, Nunito e Patrick Hand sob a SIL Open Font License (`public/fonts/OFL-*.txt`).

## Créditos

Desenvolvido pela Liga de Psiquiatria e Neurociências da CENSUPEG, com o apoio da Ciências e Cognição, a partir do Dobramundo da 3ª ExerGame Jam do LARVA/UDESC. Créditos de arte e áudio nos documentos acima.
