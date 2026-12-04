/** Do piloto aberto ao que a cena 3D precisa: bioma, avião do hangar, piloto e opções de acessibilidade (lógica pura). */

import type { Biome } from "../content";
import { DEFAULT_PILOT } from "../content";
import { planeColor, planePattern } from "../save/profile";
import type { Profile } from "../save/profile";
import { DEFAULT_ACCESSIBILITY, DEFAULT_PLANE_LOOK } from "../world/sceneConfig";
import type { SceneConfig } from "../world/sceneConfig";

/** Sem piloto aberto (capa e menus de abertura): avião e piloto padrão, sem opções especiais. */
export function sceneConfigFor(profile: Profile | null, biome: Biome): SceneConfig {
  if (profile === null) {
    return { biome, plane: DEFAULT_PLANE_LOOK, pilot: DEFAULT_PILOT, accessibility: DEFAULT_ACCESSIBILITY };
  }
  const o = profile.opcoes;
  return {
    biome,
    plane: {
      model: profile.aviao,
      color: planeColor(profile, profile.aviao),
      pattern: planePattern(profile, profile.aviao),
    },
    pilot: profile.piloto,
    accessibility: {
      altoContraste: o.altoContraste,
      escalaContraste: o.escalaContraste,
      reduzirMovimento: o.reduzirMovimento,
      efeitosFortes: o.efeitosFortes,
    },
  };
}
