# Controle pelo corpo

Porte do controle corporal da versão Python ([lapsin-maker/dobramundo](https://github.com/lapsin-maker/dobramundo), versão 1.7) para o navegador. Os módulos puros não usam DOM nem câmera e têm os testes do Python portados com os mesmos casos e valores.

| Arquivo | Origem no Python | Conteúdo |
| --- | --- | --- |
| `src/input/pose.ts` | `input/pose.py` | `SEGMENTS`, `segmentPoint`, `AxisMapper` (calibração de 2 s e 15 leituras, zona morta, saturação, suavização 0,35, volta ao centro 0,85, sensibilidade, inverter eixos) e `BodyControl` |
| `src/input/presence.ts` | `input/hub.py` | `AUTO_PAUSE_S` = 1,0, `RESUME_S` = 1,2, `RECENTER_S` = 3,0, `outOfArea`, `backInArea` e `presenceAction` |
| `src/input/dwell.ts` | `Menu.update` de `ui/widgets.py` | Seleção por permanência (2 s; margem de 30 px e tolerância de 0,5 s contra o tremor) e `axesToPointer` (alcance do cursor: 0,50 da tela) |
| `src/app/bodyHub.ts` | parte do corpo de `InputHub` | Câmera única entre trocas de segmento, controle do segmento escolhido, alvo de voo e cursor |
| `src/input/webcam.ts` | `input/camera.py` | `WebcamPoseSource`: PoseLandmarker em modo VIDEO, delegate GPU com recuo para CPU, cerca de 30 inferências por segundo, imagem espelhada |
| `src/input/syntheticPose.ts` | `FakeSource` dos testes | Fonte sintética com a mesma interface da webcam |

Nomes como no Python, de snake_case para camelCase (`segment_point` vira `segmentPoint`, `hold_when_lost` vira `holdWhenLost`).

## Comando de voo

`FlightSession.command()` escolhe, nesta ordem: teclado (velocidade), corpo (alvo de posição, de -1 a 1 nos dois eixos, só com o segmento visível e calibrado; no controle por velocidade, os mesmos eixos viram `ix` e `iy`) e mouse (alvo de posição). É o formato do Python: `ix`, `iy` e um alvo de posição opcional.

## Arquivos servidos pelo site

Nada vem de CDN. O modelo `pose_landmarker_lite.task` fica versionado em `public/models/`. Os arquivos `vision_wasm_internal.js` e `.wasm` são copiados de `node_modules/@mediapipe/tasks-vision/wasm` para `public/mediapipe/` por `tools/copiar_mediapipe.mjs` (no `postinstall` e antes de `dev` e `build`), e a pasta está no `.gitignore`. Os endereços usam `import.meta.env.BASE_URL`, então funcionam em `/` e em `/dobramundo-web/` (GitHub Pages). A biblioteca `@mediapipe/tasks-vision` é carregada por importação dinâmica, só depois do consentimento.

## Fonte sintética para testes

Com `?teste=1&pose=sintetica`, `window.__dobramundo` ganha:

- `pose(landmarks | null)`: define a pose que a "câmera" vai ver (33 pontos `{ x, y, z, visibility }`; `null` = ninguém na imagem). A fonte republica a última pose a cerca de 30 Hz, como a webcam.
- `corpo`: `{ segmento, calibrado, visivel, progresso, eixos }`, ou `null` com teclado e mouse.
- `pausaMotivo`: `"manual"`, `"ausencia"`, `"camera"` ou `null`.

Estados do jogo (`estado`): `inicio`, `consentimento`, `calibracao`, `voo`, `pausa` e `resultado`.

## Diferenças em relação ao Python

- Controle por posição (padrão: o corpo indica onde o avião fica) ou por velocidade (Opções › Controle, `controlePosicao`, como `controle_posicao` do Python). Por velocidade, o eixo volta ao centro quando o segmento some, em vez de segurar o rumo. A projeção no chão (`FloorControl`) e o console T-TEA não foram portados.
- A recalibração automática depois de 3 s de ausência vale para todos os segmentos, inclusive os pés (no Python ela era opcional e excluía os pés, que usavam a calibração do chão).
- A imagem é espelhada na leitura (`x` vira `1 - x`), no lugar de espelhar a imagem antes de detectar.
- Depois de uma pausa por ausência, o voo retoma sozinho (quem joga com o corpo não tem botão para apertar); na pausa pedida por quem joga, a retomada é por `P`, `Esc` ou permanência.
