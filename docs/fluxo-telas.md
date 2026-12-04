# Fluxo de telas, perfil e opções

Porte de `core.py` e de `scenes/` da versão Python, adaptado ao navegador. A lógica fica em módulos puros de `src/app/` (testados sem DOM) e o desenho em `src/ui/menus/` (HTML e CSS sobre o canvas). `src/app/game.ts` liga tudo.

## Fluxo

```
capa --Jogar--> perfis --abrir/criar--> [aviso] --> [piloto] --> [abertura] --> vila
                                         (só na 1ª vez de cada piloto)
vila <--> mapa --> preparação --Decolar--> (consentimento e calibração, só com o corpo) --> voo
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
- O tutorial do Python não foi portado.
- Importar um piloto pelo cursor do corpo depende do navegador aceitar a escolha de arquivo sem clique real.

## Aquarelas nas telas (etapa 5)

`tools/converter_aquarelas.py` converte as aquarelas da versão Python para `public/art/*.webp` (com `manifesto.json`). `src/ui/menus/aquarela.ts` cuida dos endereços (`BASE_URL`), do `loading="lazy"` e do pré-carregamento da próxima tela, sem tocar na capa. Vila: início, meio e final se misturam com o progresso das obras (só as camadas visíveis são baixadas); mapa: pigmento dentro do Brasil e miniaturas de viagem; abertura: uma página pintada por quadro; perfis e hangar: fundo de papel sob véu. Se uma imagem falhar, a vila e a abertura voltam ao desenho em SVG. Alto contraste atenua os fundos, tira os recortes e usa contornos grossos; reduzir movimento (classe e `prefers-reduced-motion`) desliga as transições.
