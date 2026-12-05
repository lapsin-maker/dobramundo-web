# Fluxo de telas, perfil e opções

Porte de `core.py` e de `scenes/` da versão Python, adaptado ao navegador. A lógica fica em módulos puros de `src/app/` (testados sem DOM) e o desenho em `src/ui/menus/` (HTML e CSS sobre o canvas). `src/app/game.ts` liga tudo.

## Fluxo

```
capa --Jogar--> perfis --abrir/criar--> [aviso] --> [piloto] --> [abertura] --> vila
                                         (só na 1ª vez de cada piloto)
vila <--> mapa --> preparação --Decolar--> (consentimento e calibração, só com o corpo) --> [ensaio de voo] --> voo
preparação --Mirar--> treino de mira --> preparação        opções --Rever voo--> ensaio de voo --> opções
vila <--> hangar | piloto | opções | perfis
voo --> resultado --Voltar à vila--> vila        resultado --Voar de novo--> voo
```

`nextEntryScreen` (`flow.ts`) decide a primeira tela depois de abrir um piloto: aviso (`consentimento`), montar o piloto (`pilotoMontado`), abertura (`aberturaVista`), vila. Esc volta uma tela; no editor do piloto, Esc equivale a "Pronto!".

## Módulos

| Módulo                | Conteúdo                                                                                            |
| --------------------- | --------------------------------------------------------------------------------------------------- |
| `village.ts`          | Pedidos dos moradores, próxima obra e a chamada do resultado                                        |
| `economy.ts`          | Compras sem cobrança dupla: obras, peças, padrões (pontos), cores e aviões                          |
| `flightSetup.ts`      | Do perfil ao voo: modo, peças, abertura, apoio previsível, cidade e estrelas                        |
| `optionsModel.ts`     | Passos e limites das opções, atalhos "calmo" e "mais visível", o que cada opção liga                |
| `pilotModel.ts`       | Páginas do editor, cadeira e andador exclusivos, "Surpresa!" que preserva os apoios                 |
| `mapModel.ts`         | Cartões dos biomas (estrelas, transformação, peças da 3ª estrela, jogável ou "em breve")            |
| `flow.ts`             | Sequência da primeira vez                                                                           |

Regras do Python mantidas: a abertura didática vale no Normal e, no Difícil, só no primeiro voo da fase; o apoio previsível (5 vidas) vale por escolha do supervisor ou, até o 3º voo, para quem ainda não escolheu; a cidade começa no valor salvo, senão no que as estrelas provam; escolher uma cor zera o padrão; comprar de novo uma obra, peça ou padrão não cobra nada.

## Quando o perfil é salvo

Depois de cada voo (recursos, pontos, estrelas, recorde, histórico), compra, melhoria, escolha no hangar ou no editor, mudança de opção e de controle. As gravações entram numa fila; `window.__dobramundo.salvo()` espera a fila esvaziar (testes).

## O que cada opção faz

| Opção                                            | Estado                                                                           |
| ------------------------------------------------ | -------------------------------------------------------------------------------- |
| Volume geral, música, efeitos, silêncio          | Aplicada ao motor de som                                                         |
| Segmento, sensibilidade, inverter eixos          | Aplicada ao controle do corpo                                                    |
| Permanência (botões e editores)                  | Aplicada ao cursor do corpo, em todas as telas                                   |
| Tela cheia                                       | Aplicada (o navegador pode recusar; o estado acompanha `fullscreenchange`)       |
| Alto contraste                                   | Aplicada às telas (cores e contornos); o voo 3D não muda                         |
| Efeitos fortes                                   | Aplicada: clarão e tremor na batida                                              |
| Reduzir movimento                                | Aplicada às animações das telas; o balanço do avião 3D não muda                  |
| Momento de foco, modo exploração, apoio, limite  | Aplicadas ao voo (`FlightRunOptions`)                                            |
| Abertura automática                              | Aplicada à abertura (passa sozinha)                                              |
| Escala do contraste                              | Só fica salva (o atalho "Mais visível" a grava em 1,3)                           |

## Limitações desta etapa

- O avião 3D do voo ainda é o modelo único; modelo, cor e padrão do hangar aparecem nas telas, não no voo.
- Só a Amazônia é jogável. A Caatinga entra na etapa 5.
- Importar um piloto pelo cursor do corpo depende do navegador aceitar a escolha de arquivo sem clique real.

## Tutorial de controles (etapa 7)

Porte de `scenes/tutorial.py` (`DwellPracticeScene` e `TutorialScene`). A lógica de passos fica em `src/app/tutorialModel.ts` (testada em `tutorialModel.test.ts`); as telas em `src/ui/tutorial.ts` (ensaio) e `src/ui/menus/treinoMira.ts` (mira); `game.ts` só liga os dois (estado `"treino"`, tela `"treino_mira"`).

**Ensaio de voo** (`TutorialScene`), opcional, repetível e sem perder vidas:

- Aparece depois do consentimento e da calibração e antes de cada decolagem enquanto `tutorialVisto` (`tutorial_visto` do Python) for falso, como em `scenes/map.py` (`start`). "Pular treino" e terminar os cinco passos gravam `tutorialVisto` e decolam; Esc, Backspace ou "Voltar ao mapa" saem sem gravar (o ensaio volta na próxima decolagem). "Seguir" passa ao próximo passo sem cumprir o atual.
- "Rever voo", em Opções, repete o ensaio a qualquer hora (também sem vidas); ao terminar, pular ou sair, volta às Opções (`replay_tutorial` de `scenes/options.py`). Com o corpo escolhido, passa antes pelo consentimento e pela calibração.
- Voo à parte: sem sorteio de objetos (`spawnEnabled: false`), sem foco nem abertura, avião invencível (`invincible`), nada é assentado no perfil. As batidas não tiram vida; o obstáculo volta ao começo.
- Cinco passos (`PRACTICE_STEPS`), cada um recomeça com o avião parado no meio: mover (36 unidades em x ou y), pegar o papel (faixa da direita, 240 à frente), passar por cima do obstáculo baixo (altura ≥ 120), por baixo do portal (≤ 60) e desviar da torre (|x| ≥ 112), os três a 450 à frente. "Muito bem!" por 0,65 s e segue sozinho. Teclado, mouse e corpo valem (a mesma prioridade do voo). P pausa e retoma.
- Setas e anel (`_draw_action_cue`, `_draw_arrow`, `_draw_link_arrow` e o círculo de `draw`): uma camada SVG sobre a cena (`.treino__guia`, `aria-hidden`; o texto do passo já é anunciado no painel) acompanha o avião a cada quadro. `SceneView.worldToScreen` (a projeção de `engine/sprites.py`, `project`) dá a posição e a escala; `game.ts` a consulta depois de desenhar a cena. O anel tem raio `max(34, 42 * escala)` (piso e escala acompanham o tamanho da tela). Por passo: mover, quatro setas em volta do avião; pegar o papel, seta de ligação do avião até o papel; por cima, seta para cima ao lado do avião; por baixo, para baixo; para o lado, uma de cada lado. O objeto do passo ganha um círculo tracejado (a versão Python só liga a seta). Tudo isso é lógica pura em `src/app/tutorialCue.ts` (`tutorialCue.test.ts`). As setas piscam devagar, o que reduzir movimento desliga; alto contraste usa traço grosso preto e branco; "Muito bem!" esconde a camada. O balão fixo (`.treino__seta`) só aparece quando a projeção não está disponível (avião fora do quadro).

**Treino de mira** (`DwellPracticeScene`): "Mirar" na preparação (e em Opções) leva à tela com um alvo grande; acioná-lo (permanência do editor, clique ou Enter) pede "Agora afaste o cursor do alvo"; com o cursor (corpo ou mouse) a 20 px fora do alvo por 0,35 s, volta à tela de origem. "Pular treino" e "Continuar" também voltam. Não grava nada no perfil.

## Aquarelas nas telas (etapa 5)

`tools/converter_aquarelas.py` converte as aquarelas da versão Python para `public/art/*.webp` (com `manifesto.json`). `src/ui/menus/aquarela.ts` cuida dos endereços (`BASE_URL`), do `loading="lazy"` e do pré-carregamento da próxima tela, sem tocar na capa. Vila: início, meio e final se misturam com o progresso das obras (só as camadas visíveis são baixadas); mapa: pigmento dentro do Brasil e miniaturas de viagem; abertura: uma página pintada por quadro; perfis e hangar: fundo de papel sob véu. Se uma imagem falhar, a vila e a abertura voltam ao desenho em SVG. Alto contraste atenua os fundos, tira os recortes e usa contornos grossos; reduzir movimento (classe e `prefers-reduced-motion`) desliga as transições.

## Paisagem pintada do voo (etapa 9)

O voo usa as mesmas aquarelas da versão Python, em três camadas:

- **Fundo** (`src/world/paintedBackdrop.ts`): a pintura do bioma no estágio atual (`fundo_<bioma>_<0..2>.webp`, 1132 x 650) cobre a tela, com o horizonte da pintura no horizonte da câmera e um leve deslize que segue o avião. Entre estágios, a pintura nova chega primeiro pelo alto e desce até o avião.
- **Chão** (`src/world/paintedGround.ts` e `Track.setPaintedGround`): o rio com o Negro à esquerda e o Solimões à direita, numa emenda ondulada que corre com o voo, e margens de capim; na Caatinga, um só chão de solo. As células se repetem espelhadas (525 x 650 unidades do mundo cada).
- **Margens** (`src/world/paintedBanks.ts`, posições em `src/world/paintedRoute.ts`, portado de `painted_route.py` com testes conferidos contra o Python): as 12 peças pintadas do bioma (casas, porto, árvores, marcos), que trocam no lugar de um estágio para o outro e somem devagar perto da câmera.

Enquanto as pinturas não chegam, ou se falham, o voo usa o céu, o horizonte e as margens low-poly desenhados no código. Com as pinturas, esses ficam escondidos.

`tools/converter_voo_aquarela.py` gera `public/art/voo/` a partir do repositório Python (`python -X utf8 tools/converter_voo_aquarela.py`). Nas peças das margens, o script guarda só a maior mancha de cada célula do atlas (a grade corta pedaços do vizinho), apaga a franja colorida e leva a cor da borda para a parte transparente, para não aparecer halo claro de longe. As pinturas da Amazônia e o chão vão para o pré-cache do app; as da Caatinga são guardadas quando usadas.

### Objetos, avião e piloto pintados (etapa 10)

- **Resíduos, power-ups e obstáculos** (`src/world/paintedEntities.ts`): os desenhos em aquarela da versão Python, em pé. Os obstáculos são esticados sobre a própria caixa de colisão (o que se vê é o que bate), com a altura de `paintedObstacleSpan`, e trocam de versão industrial para solar com a cidade. No alto contraste sem o passe a lápis, uma placa escura atrás de cada desenho marca a borda.
- **Avião e piloto** (`src/world/paintedPlaneArt.ts`): a ilustração da dobradura escolhida recebe a cor e a estampa só no papel cru (máscara `aviao_<modelo>_papel.webp`). O piloto de costas é montado com pele e roupa recoloridas, cabelo tingido, aparelho auditivo e cadeira de rodas ou andador, recortado nos 66% de cima e encaixado perto do cockpit. As contas de pixel (`src/world/paintedPixels.ts`) reproduzem byte a byte as do pygame, com testes conferidos contra o Python. O resultado vira uma placa voltada para a câmera (`PlaneActor.setPaintedSprite`) que gira com a rolagem e estica na subida e nas manobras.

As estampas são as imagens da versão Python (`public/art/estampas/`, geradas por `tools/converter_estampas.py`), usadas no hangar, no avião pintado e no avião 3D de reserva, sempre multiplicadas pela cor do papel. A sombra do avião é a elipse suave do Python (`planeShadow`).

Sem esses desenhos, os objetos, o avião e o piloto ficam nos modelos 3D.

### Hangar e piloto em aquarela

No hangar, a prévia e as fichas dos aviões usam as ilustrações vistas do menu (`public/art/menu/aviao_<modelo>.webp`, também de `tools/converter_voo_aquarela.py`), pintadas como no voo; a prévia leva o piloto de frente montado (30% da altura, a 20% do topo). O editor do piloto mostra o piloto de frente, em pé ou sentado na cadeira de rodas, composto das camadas de `public/art/menu/piloto/` (`tools/exportar_piloto_menu.py`, manifesto `piloto_menu.json`) por `menuPilotRecipe`. Os desenhos simples feitos no código aparecem na hora e são trocados pela pintura quando ela fica pronta (`src/ui/menus/paintedArt.ts`). O exportador tira da máscara da roupa o alto da calça jeans, que no Python ficava manchado com a cor da camisa. `tools/converter_voo_aquarela.py` exporta os objetos e os aviões, e `tools/exportar_piloto_voo.py` exporta as camadas do piloto (`public/art/voo/piloto/`, com `piloto.json`).
