# Regras do jogo em TypeScript

As regras foram portadas da versão Python ([lapsin-maker/dobramundo](https://github.com/lapsin-maker/dobramundo), versão 1.7) e não dependem de three.js nem do navegador.

| Pasta | Conteúdo |
| --- | --- |
| `src/content/` | Tabelas: resíduos, power-ups, obstáculos, aviões, padrões e preços, manobras, melhorias da vila, peças, estrelas, biomas, abertura e piloto |
| `src/rules/` | Constantes, sorteio com semente, entidades, física do avião, metas, desafios, pista (`World`), voo (`FlightRun`) e liquidação do voo no perfil (`applyRun`) |

Os nomes seguem o Python: constantes e classes iguais (`WASTE_TYPES`, `FlightRun`), funções, métodos e campos em camelCase (`plane_stats` → `planeStats`). As chaves do resumo do voo continuam em português (`semente`, `movimento_s`), porque são dados do histórico do perfil.

O momento de foco está arquivado. O voo segue em tempo real ao se aproximar de um obstáculo, sem desvio automático nem bônus por seguir uma seta.

## Paridade com o Python

`tools/exportar_conteudo.py` lê o repositório Python e grava `src/content/__fixtures__/conteudo-python.json`, com as tabelas de conteúdo e todas as constantes de `config.py`. Os testes `src/content/content.test.ts` e `src/rules/config.test.ts` comparam esse arquivo campo a campo com o TypeScript.

Para atualizar depois de uma mudança no Python:

```bash
python tools/exportar_conteudo.py ../dobramundo
npm test
```

Use o Python do repositório antigo (o do `.venv` dele), porque o script importa `dobramundo.content` e `dobramundo.config`.

Os testes de regra (`src/rules/*.test.ts`) portam os casos de `test_gameplay.py`, `test_world.py`, `test_route_safety.py`, `test_missoes.py`, `test_progress.py`, `test_foco_e_controle.py`, `test_session_experience.py`, `test_active_recovery.py`, `test_city_flight_progress.py` e `test_flight_settlement.py`, com os mesmos cenários e valores. Os testes de cena, desenho e arquivos em disco ficam para as etapas seguintes.

## Diferença intencional: o sorteio

O Python usa o gerador `random.Random` (MT19937); a versão web usa mulberry32 (`src/rules/rng.ts`). Por isso, **a mesma semente gera voos diferentes nas duas versões**, inclusive nos desafios comunitários. Dentro da versão web, a mesma semente reproduz o mesmo voo.

Os testes que no Python conferiam um valor sorteado exato agora conferem a propriedade (rota de referência sempre alcançável, proporção de resíduos, tabela de obstáculos por estágio) em várias sementes.

Sem semente escolhida, o voo usa `crypto.getRandomValues` (`secureSeed`). As regras nunca usam `Math.random`.
