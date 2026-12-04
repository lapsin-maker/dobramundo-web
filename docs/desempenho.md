# Desempenho, peso e modo offline

## Orçamento de peso

`node tools/orcamento.mjs` (roda na CI depois do build) mede o **download inicial**: `index.html` + JS e CSS que o html carrega logo de cara + fontes que o CSS pede, em gzip e sem sourcemaps. Falha se passar de **650 kB** (`LIMITE_INICIAL_KB` no script).

Medido em 2026-12-03 (versão 2.0.0):

| Arquivo                   | gzip         |
| ------------------------- | ------------ |
| `assets/index-*.js` (jogo) | 81,8 kB      |
| `assets/three-*.js`        | 141,5 kB     |
| `assets/index-*.css`       | 6,0 kB       |
| `fonts/Fredoka.ttf`        | 101,2 kB     |
| `fonts/Nunito.ttf`         | 126,5 kB     |
| `index.html`               | 0,7 kB       |
| **Total**                  | **457,7 kB** |

O limite de 650 kB dá cerca de 40% de folga: pega um erro de empacotamento (uma biblioteca nova entrando no chunk inicial, por exemplo), mas não atrapalha o crescimento normal do jogo. Para subir o limite, mude a constante e explique no commit.

O resto carrega sob demanda e o relatório do script lista:

| O quê                                              | Tamanho   | Quando baixa                                         |
| -------------------------------------------------- | --------- | ---------------------------------------------------- |
| Amazônia (modelos, aquarelas, música)              | 1,44 MB   | ao voar no bioma (modelos) e nas telas (arte, som)   |
| Caatinga (modelos, aquarelas, música)              | 1,55 MB   | idem                                                 |
| Comuns (resíduos, vila, peças do piloto)           | 0,91 MB   | no primeiro voo e na vila                            |
| Câmera (JS do MediaPipe, wasm e modelo de pose)    | 20,2 MB   | só depois do consentimento da câmera                 |
| Site inteiro, sem sourcemaps                       | 27,7 MB   |                                                      |

Decisões:

- **three.js em chunk próprio** (`vite.config.ts`, `codeSplitting`): ele quase não muda entre versões do jogo, então o navegador reaproveita o arquivo do cache em vez de baixar de novo a cada atualização. O `GLTFLoader` continua num chunk à parte, carregado quando o primeiro modelo é pedido.
- **Pós-processamento (acabamento a lápis e papel) e telas pesadas continuam no pacote inicial.** São poucos kB perto do three.js e carregar por demanda complicaria o primeiro voo sem ganho que justifique; o orçamento acima mostra que não é onde está o peso.
- **Sourcemaps** continuam no build (para depurar), mas ficam fora do pré-cache e do orçamento.

## Modo offline (PWA)

- `public/manifest.webmanifest`: nome, cores, `display: fullscreen` e ícones (192, 512 e maskable em `public/icones/`, gerados de `public/icone.png` por `tools/gerar_icones.py`). `start_url` e `scope` são relativos, então valem na raiz e em `/dobramundo-web/`.
- `tools/plugin_pwa.mjs` (plugin do Vite escrito à mão, sem dependência nova) gera `dist/sw.js` a partir de `tools/sw.js` ao fim do build. A versão do cache é um hash do conteúdo do pré-cache.
- **Pré-cache** (instalado na primeira visita): casca do app (html, JS e CSS com hash), fontes, ícones, manifesto, aquarelas, áudio e os modelos low-poly da Amazônia, comuns e do piloto. Hoje são **110 arquivos, cerca de 6,5 MB**.
- **Cache em uso** (cache-first, só depois de usado): os modelos da Caatinga e tudo o que é da câmera (JS do MediaPipe, wasm e modelo de pose, 20 MB). Sem eles offline, o jogo segue com a silhueta procedural dos modelos e com teclado e mouse.
- Ao ativar, o service worker apaga os caches de versões antigas.
- Registro só em produção, e com `?teste=1` só se vier também `&sw=1`. Quando há versão nova, aparece "Nova versão disponível" com "Recarregar"; o jogo nunca recarrega sozinho. A troca só acontece quando a pessoa clica.
- `e2e/offline.spec.ts` abre o jogo, espera o service worker, fica offline, recarrega e voa.

## Medir o fps

`node tools/medir_fps.mjs [--qualidade=alta,media,baixa] [--segundos=6]` (depois de `npm run build`; não roda na CI). Sobe o `vite preview`, abre o Chromium com GPU real (`--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`) em 1920x1080 e, para cada bioma e qualidade, voa 6 s com a seta direita pressionada, medindo o intervalo entre quadros (`requestAnimationFrame`) e a memória JS (`performance.memory`). A qualidade é fixada com `?qualidade=`, o que desliga o ajuste automático.

Medido em 2026-12-03, Chromium 159, Intel UHD Graphics (ANGLE/D3D11), tela de 60 Hz:

| Bioma    | Qualidade | fps médio | p95 do quadro | Pior quadro | Memória JS |
| -------- | --------- | --------- | ------------- | ----------- | ---------- |
| Amazônia | alta      | 58,8      | 16,8 ms       | 102 ms      | 14 MB      |
| Caatinga | alta      | 60,1      | 16,7 ms       | 17 ms       | 15 MB      |
| Amazônia | média     | 60,2      | 16,7 ms       | 17 ms       | 12 MB      |
| Caatinga | média     | 60,1      | 16,8 ms       | 17 ms       | 15 MB      |
| Amazônia | baixa     | 60,0      | 16,7 ms       | 17 ms       | 14 MB      |
| Caatinga | baixa     | 60,1      | 16,7 ms       | 17 ms       | 17 MB      |

Leitura: o limite é o monitor (60 Hz), mesmo na qualidade alta e numa GPU integrada. O único quadro lento (102 ms) é o primeiro da Amazônia, quando os shaders são compilados. A memória JS é a do `performance.memory` e não inclui texturas e geometrias na GPU. Em máquinas mais lentas, o jogo baixa a qualidade sozinho (`src/app/quality.ts`).

## Testes mais rápidos

Só um teste mantém a qualidade alta (o primeiro de `e2e/voo.spec.ts`, que confere o acabamento a lápis); os demais usam `?teste=1&qualidade=media`, sem o pós-processamento, que é lento em renderização por software. A suíte completa do Chromium caiu de cerca de 7 min para cerca de 3,5 min. Firefox e WebKit rodam só `e2e/fumaca.spec.ts` (`@fumaca`), na CI.
