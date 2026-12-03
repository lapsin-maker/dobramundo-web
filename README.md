# Dobramundo Web

![Dobramundo](docs/logo.jpg)

**Dobre o papel, voe e transforme o mundo.** Versão para navegador do Dobramundo: um exergame em que a criança pilota com o corpo um avião de papel reciclado pela Amazônia e pela Caatinga e constrói uma vila solarpunk. Vai rodar por um link, com webcam, mouse ou teclado, sem instalar nada.

> **Em construção.** O jogo completo, em Python, está em [lapsin-maker/dobramundo](https://github.com/lapsin-maker/dobramundo) (versão 1.7, com instaladores e cartucho do T-TEA). Este repositório começou a partir do histórico dele.

## Tecnologia

- [three.js](https://threejs.org/) para o mundo 3D, em estilo papel e aquarela
- TypeScript e [Vite](https://vite.dev/)
- MediaPipe Pose para web (a partir da etapa 3): o vídeo da webcam é processado no próprio navegador e não sai do computador
- Vitest para as regras do jogo e Playwright para os testes no navegador

## Rodar localmente

Requer Node.js 20 ou mais novo.

```bash
npm install
npm run dev
```

| Comando            | O que faz                                       |
| ------------------ | ----------------------------------------------- |
| `npm run dev`      | Servidor de desenvolvimento                     |
| `npm test`         | Testes das regras (Vitest)                      |
| `npm run lint`     | ESLint e Prettier                               |
| `npm run build`    | Site final em `dist/`                           |
| `npm run test:e2e` | Testes no navegador (Playwright), sobre o build |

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
- [Guia do jogo e arquitetura da versão Python](docs/referencia-python/), referência para o porte
- [Créditos das aquarelas](docs/creditos-aquarela.txt)

## Licença

[CC BY 4.0](LICENSE). Fontes Fredoka, Nunito e Patrick Hand sob a SIL Open Font License (`public/fonts/OFL-*.txt`).

Desenvolvido pela Liga de Psiquiatria e Neurociências da CENSUPEG, com o apoio da Ciências e Cognição, a partir do Dobramundo da 3ª ExerGame Jam do LARVA/UDESC.
