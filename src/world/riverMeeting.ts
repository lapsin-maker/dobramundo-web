/**
 * Encontro das águas (puro, testável): em Manaus a metade direita do rio se mistura à cor do Solimões
 * enquanto a esquerda escurece como o Rio Negro, como `track_palette`/`encounter_weight` da versão
 * Python (engine/track_layer.py). Só no estágio do despertar (meio da fase).
 */

import { ERA_SPAN } from "../rules/config";
import { clamp } from "../rules/util";
import type { Color } from "../rules/util";

/** Águas barrentas do Solimões (b08452) e escuras do Rio Negro (2a1a10), sRGB 0..255. */
export const RIVER_ENCOUNTER: Color = [0xb0, 0x84, 0x52];
export const RIVER_NEGRO: Color = [0x2a, 0x1a, 0x10];
/** Reforço quando o desafio comunitário tem a decoração "river". */
const RIVER_BOOST = 1.15;

/** Quanto do encontro das águas aparece (0..1): sobe no fim do 1º estágio e some no fim do 2º. */
export function encounterWeight(visual: number): number {
  const rise = clamp((visual - ERA_SPAN * 0.8) / (ERA_SPAN * 0.4), 0, 1);
  const fall = clamp((visual - ERA_SPAN * 1.8) / (ERA_SPAN * 0.5), 0, 1);
  return rise * (1 - fall);
}

/** Pesos do quadro: `right` mistura a metade direita para RIVER_ENCOUNTER; `left`, a esquerda para RIVER_NEGRO. */
export interface RiverMeeting {
  right: number;
  left: number;
}

export function riverMeeting(river: boolean, visual: number, tags: readonly string[]): RiverMeeting {
  if (!river) return { right: 0, left: 0 };
  let weight = encounterWeight(visual);
  if (tags.includes("river")) weight = Math.min(1, weight * RIVER_BOOST);
  // no Python o Negro usa 0,9 nos trechos pares e 1,0 nos ímpares; a água única daqui usa a média
  return { right: weight, left: weight * 0.95 };
}
