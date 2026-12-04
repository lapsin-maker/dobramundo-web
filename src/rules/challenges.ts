/** Desafios comunitários reproduzíveis com identidade de cada bioma. */

import { COMMUNITY_CHALLENGE_SEEDS } from "./config";

/** Pista regional para render e geração; decorações são tags, não assets carregados. */
export class ChallengeTheme {
  constructor(
    readonly key: string,
    readonly title: string,
    readonly preferredObstacle: string,
    readonly decorations: readonly string[],
  ) {}
}

export const REGIONAL_CHALLENGES: Readonly<Record<string, readonly ChallengeTheme[]>> = {
  amazonia: [
    new ChallengeTheme("encontro_das_aguas", "Encontro das águas", "gate", ["river", "boat"]),
    new ChallengeTheme("porto_de_manaus", "Porto de Manaus", "low", ["boat", "river"]),
    new ChallengeTheme("igarapes", "Igarapés", "gate", ["river", "trees"]),
    new ChallengeTheme("trilha_da_floresta", "Trilha da floresta", "tower", ["trees", "fauna"]),
  ],
  caatinga: [
    new ChallengeTheme("pomares_do_sao_francisco", "Pomares do São Francisco", "low", ["fruit_trees", "river"]),
    new ChallengeTheme("ribeira_de_petrolina", "Ribeira de Petrolina", "gate", ["river", "tram"]),
    new ChallengeTheme("energia_do_sertao", "Energia do sertão", "tower", ["solar", "wind"]),
    new ChallengeTheme("travessia_da_caatinga", "Travessia da Caatinga", "low", ["trees", "river"]),
  ],
};

/** Mapeia somente as sementes publicadas; sementes aleatórias não ganham rótulo regional. */
export function challengeThemeFor(biomeKey: string, seed: number | null): ChallengeTheme | null {
  if (seed === null) return null;
  const index = (COMMUNITY_CHALLENGE_SEEDS as readonly number[]).indexOf(seed);
  if (index < 0) return null;
  const themes = Object.hasOwn(REGIONAL_CHALLENGES, biomeKey) ? REGIONAL_CHALLENGES[biomeKey] : undefined;
  return themes?.[index] ?? null;
}
