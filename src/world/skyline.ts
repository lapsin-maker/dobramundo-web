/**
 * Silhuetas do horizonte por estágio (puro, testável). Porte de `SkyRenderer.build_skyline`,
 * `skyline_base`, `skyline_job` e `draw_skyline` do Python: cada estágio tem uma faixa de desenhos que
 * se repete a cada FAR_TILE px, com a base na linha do horizonte, empurrada pela névoa e deslizando
 * com a paralaxe; os estágios trocam por opacidade (indústria, flora e cidade solarpunk).
 *
 * Na versão Python a fileira de trás leva a indústria regional e a cidade solarpunk; a da frente leva a
 * flora. As silhuetas industriais genéricas (fábricas, silos) não têm desenho na versão web: só as
 * regionais do bioma entram, mais espaçadas.
 */

import type { Biome, SkylineLayout } from "../content";
import { FAR_BACK_RATIO, FAR_DRIFT_PX, FAR_SHIFT_PX, FAR_TILE, SKYLINE_HAZE, WIDTH } from "../rules/config";
import { smoothstep } from "../rules/util";

export type SkylineStage = "industrial" | "green" | "solar";
export type SkylineRow = "back" | "front";

/** Fileira: razão da paralaxe, deslocamento fixo em px e profundidade em que a faixa é pintada. */
export const SKYLINE_ROWS: Readonly<Record<SkylineRow, { ratio: number; extra: number; z: number; order: number }>> = {
  back: { ratio: FAR_BACK_RATIO, extra: 700, z: 2850, order: -87 },
  front: { ratio: 1, extra: 0, z: 2450, order: -86 },
};

export interface SkylineStageSpec {
  stage: SkylineStage;
  row: SkylineRow;
  /** Quanto o ar encobre a faixa (0 = cor própria, 1 = cor do horizonte). */
  haze: number;
  layout: SkylineLayout;
  /** Espaçamento extra (1 + sparse vezes o passo normal): a indústria regional ocupa o lugar das genéricas. */
  sparse: number;
}

/** Os três estágios do bioma: indústria regional e cidade na fileira de trás, flora na da frente. */
export function skylineStages(biome: Biome): SkylineStageSpec[] {
  const back = SKYLINE_HAZE["back"] ?? 0.72;
  return [
    { stage: "industrial", row: "back", haze: back, layout: biome.industrialSkyline, sparse: 2 },
    { stage: "green", row: "front", haze: SKYLINE_HAZE["green"] ?? 0.45, layout: biome.greenSkyline, sparse: 0 },
    { stage: "solar", row: "back", haze: back * 0.8, layout: biome.solarSkyline, sparse: 0 },
  ];
}

/** Nomes das silhuetas de todos os estágios (sem repetição, em ordem). */
export function skylineNames(biome: Biome): string[] {
  return [...new Set(skylineStages(biome).flatMap((s) => s.layout.map(([name]) => name)))].sort();
}

/** Opacidade de cada estágio pela parcela verde e solar do trecho (a indústria cede ao verde; a flora fica). */
export function skylineOpacities(green: number, solar: number): Record<SkylineStage, number> {
  return skylineOpacitiesInto({ industrial: 0, green: 0, solar: 0 }, green, solar);
}

/** Como `skylineOpacities`, escrevendo em `out` (sem alocar no quadro). */
export function skylineOpacitiesInto(
  out: Record<SkylineStage, number>,
  green: number,
  solar: number,
): Record<SkylineStage, number> {
  const industrial = 1 - smoothstep(green * 1.4);
  out.industrial = industrial;
  out.green = 1 - industrial;
  out.solar = solar;
  return out;
}

export interface SkylineItem {
  name: string;
  /** Altura e largura em px da tela de referência. */
  height: number;
  width: number;
  /** Borda esquerda na faixa (0..FAR_TILE) e índice do desenho. */
  left: number;
}

/**
 * Posição dos desenhos na faixa, como `build_skyline`: percorre a lista em ordem (repetindo) até
 * FAR_TILE, a largura sai da proporção do desenho e o passo é 0,78 da largura + 14 + (i·37 mod 45).
 * `aspectOf` devolve largura/altura, ou null se o desenho não existe (é pulado, como no Python).
 */
export function layoutSkyline(
  layout: SkylineLayout,
  aspectOf: (name: string) => number | null,
  sparse = 0,
  tile: number = FAR_TILE,
): SkylineItem[] {
  const items: { name: string; height: number; aspect: number }[] = [];
  for (const [name, height] of layout) {
    const aspect = aspectOf(name);
    if (aspect !== null && aspect > 0) items.push({ name, height, aspect });
  }
  const out: SkylineItem[] = [];
  if (items.length === 0) return out;
  let x = 0;
  for (let i = 0; x < tile; i++) {
    const item = items[i % items.length] as { name: string; height: number; aspect: number };
    const width = Math.max(2, Math.trunc(item.aspect * item.height));
    out.push({ name: item.name, height: item.height, width, left: Math.trunc(x) });
    x += (width * 0.78 + 14 + ((i * 37) % 45)) * (1 + sparse);
  }
  return out;
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/** Deslocamento da fileira (px) com a câmera em `camX` e `distance` voados, como `draw_skyline`. */
export function skylineOffset(row: SkylineRow, camX: number, distance: number): number {
  const { ratio, extra } = SKYLINE_ROWS[row];
  return (camX * FAR_SHIFT_PX + distance * FAR_DRIFT_PX) * ratio + extra;
}

/**
 * Borda esquerda na tela (px) da cópia do desenho que aparece, ou null se nenhuma cai na tela. A faixa
 * se repete a cada `tile`, então uma cópia vizinha (inclusive a que cruza a emenda) pode ser a visível.
 */
export function skylineScreenLeft(
  left: number,
  width: number,
  offset: number,
  tile: number = FAR_TILE,
  screen: number = WIDTH,
): number | null {
  const base = left - mod(offset, tile);
  for (const shift of [-tile, 0, tile]) {
    const x = base + shift;
    if (x < screen && x + width > 0) return x;
  }
  return null;
}
