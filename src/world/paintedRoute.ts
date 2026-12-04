/**
 * Cenografia aquarelada (pura, testável): posições e estágios dos bancos pintados ao lado da pista,
 * como `PaintedRoute` e `WatercolorWorld.stage_mix` em engine/painted_route.py e engine/watercolor.py.
 * As peças não colidem nem são coletáveis; cada uma mantém a mesma posição enquanto atravessa a câmera.
 */

import { ERA_SPAN, FOG_END, NEAR_CLIP_Z } from "../rules/config";
import { clamp, smoothstep } from "../rules/util";

/** Distância entre dois setores de cenografia (unidades de mundo). */
export const PAINTED_SPACING = 220;

/** Altura (unidades de mundo) de cada um dos 12 bancos do atlas, na ordem do índice. */
export const PAINTED_HEIGHTS: readonly number[] = [170, 230, 235, 270, 170, 180, 230, 285, 190, 140, 180, 200];

/** Módulo com o sinal do Python (o resultado fica sempre em 0..b-1). */
function mod(a: number, b: number): number {
  return ((a % b) + b) % b;
}

/** Quadro do banco pintado para o setor, lado e estágio (0 industrial, 1 despertar, 2 solarpunk). */
export function paintedSceneryIndex(sequence: number, side: number, stage: number): number {
  const slot = mod(sequence + (side > 0 ? 3 : 0), 8);
  if (stage === 0) {
    // O trecho industrial mostra primeiro porto e moradias sobre palafitas. Só dois slots mantêm
    // vegetação de margem; os outros destacam atividade portuária e estruturas da cidade.
    const industrial = [0, 2, 0, 1, 0, 1, 2, 1];
    return industrial[slot] ?? 0;
  }
  if (slot === 1 || slot === 3 || slot === 6) {
    // Flora em todos os estágios.
    const flora = [2, 6, 7];
    return flora[mod(slot, 3)] ?? 0;
  }
  if (slot === 7) return 3; // marco/árvore local, menos frequente
  const stages = [
    [0, 1, 0, 2],
    [4, 5, 4, 6],
    [8, 9, 10, 11],
  ];
  return stages[stage]?.[mod(slot, 4)] ?? 0;
}

/** Peça de cenografia em unidades de mundo: profundidade z, lateral x, índice do banco e lado (-1 ou 1). */
export interface PaintedPlacement {
  z: number;
  x: number;
  index: number;
  side: number;
}

/**
 * Peças visíveis à distância dada, da mais distante para a mais próxima. Preenche `out` (limpo antes).
 * No modo reduzido metade dos setores some; na Amazônia o marco 3 vira o porto (1) para não repetir a fachada.
 */
export function paintedPlacements(
  distance: number,
  stage: number,
  reduced: boolean,
  biome: string,
  out: PaintedPlacement[],
): PaintedPlacement[] {
  out.length = 0;
  const first = Math.floor(distance / PAINTED_SPACING) - 1;
  for (let sequence = first; sequence < first + 14; sequence++) {
    for (const side of [-1, 1]) {
      const sideBit = side > 0 ? 1 : 0;
      const z = sequence * PAINTED_SPACING + (side > 0 ? 85 : 0) - distance;
      if (z < NEAR_CLIP_Z - 95 || z > FOG_END) continue;
      // No modo reduzido há menos peças; a navegação continua avançando.
      if (reduced && mod(sequence + sideBit, 2) !== 0) continue;
      let index = paintedSceneryIndex(sequence, side, stage);
      if (biome === "amazonia" && index === 3) index = 1;
      const x = side * (530 + mod(sequence, 3) * 64);
      if (z >= NEAR_CLIP_Z) out.push({ z, x, index, side });
      if (!reduced && mod(sequence, 2) === 0 && NEAR_CLIP_Z <= z + 95 && z + 95 <= FOG_END) {
        // Detalhe junto à margem, mais perto da câmera, em posição lateral fixa.
        const detail = stage === 0 ? (mod(sequence, 4) !== 0 ? 0 : 1) : mod(sequence, 4) !== 0 ? 2 : 7;
        out.push({ z: z + 95, x: side * 1030, index: detail, side });
      }
    }
  }
  // Ordem do Python: z decrescente e, em empate, x, índice e lado decrescentes.
  out.sort((a, b) => b.z - a.z || b.x - a.x || b.index - a.index || b.side - a.side);
  return out;
}

/**
 * Transição contínua do estágio, do horizonte (z pequeno, atrasado pela neblina) à margem próxima.
 * Devolve [estágio antigo, estágio novo, mistura 0..1 do novo].
 */
export function paintedStageBlend(visual: number, z: number): [number, number, number] {
  const delay = 4.0 * (1.0 - clamp(z / FOG_END, 0.0, 1.0));
  const firstStart = 5.0 + delay;
  const firstEnd = ERA_SPAN + delay;
  const secondStart = firstEnd;
  const secondEnd = 2 * ERA_SPAN + delay;
  if (visual < firstStart) return [0, 0, 0];
  if (visual < firstEnd) {
    const mix = smoothstep(clamp((visual - firstStart) / (firstEnd - firstStart), 0.0, 1.0));
    return mix >= 1 ? [1, 1, 0] : [0, 1, mix];
  }
  if (visual < secondEnd) {
    const mix = smoothstep(clamp((visual - secondStart) / (secondEnd - secondStart), 0.0, 1.0));
    return mix >= 1 ? [2, 2, 0] : [1, 2, mix];
  }
  return [2, 2, 0];
}

/**
 * Mistura global da aquarela: [estágio a, estágio b, progresso 0..1 contínuo]. O primeiro 5% fica
 * inteiramente industrial; depois, o primeiro terço leva ao despertar e o segundo à solarpunk.
 */
export function paintedStageMix(visual: number): [number, number, number] {
  if (visual < 5.0) return [0, 0, 0];
  if (visual < ERA_SPAN) {
    const progress = smoothstep(clamp((visual - 5.0) / (ERA_SPAN - 5.0), 0.0, 1.0));
    return [0, 1, progress];
  }
  if (visual < 2 * ERA_SPAN) {
    const progress = smoothstep(clamp((visual - ERA_SPAN) / ERA_SPAN, 0.0, 1.0));
    return [1, 2, progress];
  }
  return [2, 2, 0];
}

/** Opacidade (0..1) de uma faixa da aquarela: sobe com o progresso e cai com a altura na tela. */
export function backdropBandAlpha(progress: number, spatial: number): number {
  return clamp(progress * 1.5 - spatial * 0.5, 0, 1);
}
