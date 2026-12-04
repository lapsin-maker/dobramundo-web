/**
 * Plano das margens (puro, testável): que modelo aparece em cada trecho da pista e com que
 * crescimento, conforme o bioma e o estágio. Porte de TrackLayer.piece/margins do Python:
 * a lista de cada fileira é percorrida em ordem fixa a partir de um deslocamento e vale a
 * primeira peça que existe (o Python também pula o que não tem desenho).
 */

import type { Biome, Spec, Specs } from "../content";
import { biomeSpriteNames } from "../content";
import { LANDMARK_EVERY, MARGIN_MAX_Z, RESTORED_EVERY, RESTORED_REMAINDER } from "../rules/config";
import { LOWPOLY_MODELS } from "./modelNames";

export type Row = "mid" | "margin";
export type Era = "industrial" | "green" | "solar";

/** Uma peça a desenhar: modelo, altura no mundo, quanto cresceu (0..1) e onde fica. */
export interface Placement {
  model: string;
  /** Altura do desenho no mundo (antes de multiplicar por `grow`). */
  height: number;
  grow: number;
  row: Row;
  side: -1 | 1;
  era: Era;
}

/** Objetos da vila que também aparecem nas margens quando a cidade vira solarpunk (painéis, telhados e hortas). */
export const SOLAR_EXTRA_MID: Specs = [["VL_TelhadoVerde", 120]];
export const SOLAR_EXTRA_MARGIN: Specs = [
  ["VL_PaineisSolares", 96],
  ["VL_Horta", 52],
];

/** Modelos de resíduos (comuns a todos os biomas). */
export const WASTE_MODELS: readonly string[] = ["papel", "plastico", "metal", "vidro"];

const KNOWN = new Set<string>(LOWPOLY_MODELS);

export function isKnownModel(name: string): boolean {
  return KNOWN.has(name);
}

/** Modelos que um bioma pode precisar (cenário, obstáculos, extras solarpunk e resíduos), ordenados. */
export function modelsForBiome(biome: Biome): string[] {
  const names = new Set<string>();
  for (const name of biomeSpriteNames(biome)) if (KNOWN.has(name)) names.add(name);
  for (const [name] of [...SOLAR_EXTRA_MID, ...SOLAR_EXTRA_MARGIN]) names.add(name);
  for (const name of WASTE_MODELS) names.add(name);
  return [...names].sort();
}

/** Modelos de obstáculo do bioma (os dois estágios) que existem como GLB. */
export function obstacleModels(biome: Biome): string[] {
  const names = new Set<string>();
  for (const table of [biome.industrialObstacles, biome.solarObstacles]) {
    for (const specs of Object.values(table))
      for (const spec of specs) if (KNOWN.has(spec.sprite)) names.add(spec.sprite);
  }
  return [...names].sort();
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/** Peça da lista na ordem fixa: começa em `seq` (deslocada na metade da lista no lado direito) e pula o que não existe. */
export function pickPiece(specs: Specs, seq: number, side: number, has: (name: string) => boolean): Spec | null {
  if (specs.length === 0) return null;
  const offset = side > 0 ? Math.floor(specs.length / 2) : 0;
  for (let step = 0; step < specs.length; step++) {
    const spec = specs[mod(seq + offset + step, specs.length)] as Spec;
    if (has(spec[0])) return spec;
  }
  return null;
}

/** Estágio mais avançado que já aparece nas margens, pela parcela verde e solar do trecho. */
export function dominantEra(green: number, solar: number): Era {
  if (solar > 0.5) return "solar";
  if (green > 0.5) return "green";
  return "industrial";
}

/**
 * Peças de um trecho (nos dois lados). `z` é a distância do trecho; `green` e `solar` vêm de
 * World.segmentGreen/segmentSolar. Dos dois lados, a cada 6 trechos 2 ficam vazios, para o
 * cenário ter blocos e respiros.
 */
export function segmentPlacements(
  biome: Biome,
  seg: number,
  z: number,
  green: number,
  solar: number,
  has: (name: string) => boolean,
  out: Placement[] = [],
): Placement[] {
  const keep = 1 - solar; // a peça do estágio anterior afunda enquanto a nova cresce
  const add = (spec: Spec | null, row: Row, side: -1 | 1, era: Era, grow: number): void => {
    if (spec === null || grow < 0.04) return;
    out.push({ model: spec[0], height: spec[1], grow, row, side, era });
  };
  const solarMid: Specs = [...biome.solarMid, ...SOLAR_EXTRA_MID];
  const solarMargin: Specs = [...biome.solarMargin, ...SOLAR_EXTRA_MARGIN];
  const borderZ = z + 50;
  for (const side of [-1, 1] as const) {
    if ((seg + (side > 0 ? 3 : 0)) % 6 >= 4) continue;
    if (green < 1 && keep > 0) {
      add(pickPiece(biome.industrialMid, seg, side, has), "mid", side, "industrial", (1 - green) * keep);
    }
    if (green > 0 && keep > 0) {
      const restored = seg % RESTORED_EVERY === RESTORED_REMAINDER;
      const specs = restored ? biome.restored : biome.greenMid;
      const index = restored ? Math.floor(seg / RESTORED_EVERY) + (side > 0 ? 1 : 0) : seg;
      add(pickPiece(specs, index, side, has), "mid", side, "green", green * keep);
    }
    if (solar > 0) {
      const landmark = seg % LANDMARK_EVERY === 4 && (Math.floor(seg / LANDMARK_EVERY) + (side > 0 ? 1 : 0)) % 2 === 0;
      const specs: Specs = landmark ? [biome.landmark] : solarMid;
      add(pickPiece(specs, seg, side, has), "mid", side, "solar", solar);
    }
    if (borderZ > MARGIN_MAX_Z || (seg + (side > 0 ? 1 : 0)) % 2 !== 0 || Math.floor(seg / 2) % 4 === 3) continue;
    // a borda alterna de lado a cada trecho, tem vãos e some ao longe
    if (green < 1 && keep > 0) {
      add(
        pickPiece(biome.industrialMargin, Math.floor(seg / 2), side, has),
        "margin",
        side,
        "industrial",
        (1 - green) * keep,
      );
    }
    if (green > 0 && keep > 0) {
      add(pickPiece(biome.greenMargin, Math.floor(seg / 2) + 3, side, has), "margin", side, "green", green * keep);
    }
    if (solar > 0) {
      add(pickPiece(solarMargin, Math.floor(seg / 2) + (side > 0 ? 3 : 0), side, has), "margin", side, "solar", solar);
    }
  }
  return out;
}
