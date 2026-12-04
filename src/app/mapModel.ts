/** Cartões do mapa de biomas (lógica pura). Porte de scenes/map.py: estrelas, cidade e peças da 3ª estrela. */

import { BIOMES, BIOME_ORDER, PART_BY_KEY } from "../content";
import { PLAYABLE_BIOMES } from "./session";
import type { Profile } from "../save/profile";

export interface PartRequirement {
  key: string;
  name: string;
  level: number;
  owned: boolean;
}

export interface BiomeCard {
  key: string;
  name: string;
  city: string;
  stars: number;
  /** Transformação da cidade já conseguida (0 a 100). */
  percent: number;
  /** Amazônia e Caatinga voam; os demais biomas mostram "Em breve". */
  playable: boolean;
  requiredParts: PartRequirement[];
}

export function biomeCards(profile: Profile): BiomeCard[] {
  return BIOME_ORDER.map((key) => {
    const biome = BIOMES[key];
    if (biome === undefined) throw new Error(`bioma ${key} não encontrado`);
    return {
      key,
      name: biome.name,
      city: biome.city,
      stars: profile.estrelas[key] ?? 0,
      percent: Math.floor((profile.transformacaoCidades[key] ?? 0) + 1e-6),
      playable: PLAYABLE_BIOMES.includes(key),
      requiredParts: Object.entries(biome.requiredParts).map(([part, level]) => ({
        key: part,
        name: PART_BY_KEY[part]?.name ?? part,
        level,
        owned: (profile.pecas[part] ?? 0) >= level,
      })),
    };
  });
}
