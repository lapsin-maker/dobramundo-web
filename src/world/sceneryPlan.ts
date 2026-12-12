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
  for (const [name] of biome.industrialSkyline) if (KNOWN.has(name)) names.add(name);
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

const ORCHARD = ["mangueira", "videira", "juazeiro"];
const TREES = [
  "arvore",
  "samauma",
  "acaizeiro",
  "buriti",
  "seringueira",
  "juazeiro",
  "mandacaru",
  "carnauba",
  "umbuzeiro",
];

const matching = (specs: Specs, tokens: readonly string[]): Spec[] =>
  specs.filter((spec) => tokens.some((token) => spec[0].toLowerCase().includes(token)));

/**
 * Inclina a lista de cenário do estágio para o tema do desafio comunitário: repete no fim as peças que
 * combinam com as tags (o estágio continua mandando; nada novo entra antes da hora). Porte de
 * `TrackLayer.theme_specs` do Python.
 */
export function themeSpecs(specs: Specs, stage: Era, tags: readonly string[], biome: Biome): Specs {
  if (tags.length === 0) return specs;
  const has = (tag: string): boolean => tags.includes(tag);
  let selected: Spec[] = [];
  if (stage === "green" && has("fruit_trees")) {
    selected = matching(specs, ORCHARD);
    if (biome.key === "caatinga") {
      // pomares já existentes da lista final; nenhum equipamento solar antes do estágio final
      const names = specs.map((spec) => spec[0].toLowerCase());
      selected.push(...matching(biome.solarMid, ORCHARD).filter((spec) => !names.includes(spec[0].toLowerCase())));
    }
  } else if (stage === "industrial" && has("boat")) {
    selected = matching(specs, ["porto", "balsa", "container"]);
  } else if (stage === "green" && has("boat")) {
    selected = matching(specs, ["palafita", "flutuante"]);
  } else if (stage === "green" && has("trees")) {
    selected = matching(specs, TREES);
  } else if (stage === "solar") {
    const tokens: string[] = [];
    if (has("solar")) tokens.push("solar", "usina");
    if (has("wind")) tokens.push("eolica", "aerogerador");
    if (has("boat")) tokens.push("barco");
    if (has("trees")) tokens.push(...TREES.filter((t) => t !== "arvore"));
    if (tokens.length > 0) selected = matching(specs, tokens);
  }
  return selected.length > 0 ? [...specs, ...selected] : specs;
}

interface StageLists {
  industrialMid: Specs;
  industrialMargin: Specs;
  greenMid: Specs;
  greenMargin: Specs;
  solarMid: Specs;
  solarMargin: Specs;
  /** O marco do bioma como lista de uma peça. */
  landmark: Specs;
}

const NO_TAGS: readonly string[] = [];
const listCache = new Map<string, StageLists>();
/** Atalho por identidade (bioma, array de tags), sem montar a chave de texto a cada quadro. */
const listsByTags = new WeakMap<Biome, WeakMap<readonly string[], StageLists>>();

/** Listas dos três estágios do bioma, já inclinadas pelo tema (calculadas uma vez por bioma e tema). */
export function stageLists(biome: Biome, tags: readonly string[] = NO_TAGS): StageLists {
  let byTags = listsByTags.get(biome);
  const known = byTags?.get(tags);
  if (known !== undefined) return known;
  const key = `${biome.key}|${tags.join(",")}`;
  let lists = listCache.get(key);
  if (lists === undefined) {
    lists = {
      industrialMid: themeSpecs(biome.industrialMid, "industrial", tags, biome),
      industrialMargin: themeSpecs(biome.industrialMargin, "industrial", tags, biome),
      greenMid: themeSpecs(biome.greenMid, "green", tags, biome),
      greenMargin: themeSpecs(biome.greenMargin, "green", tags, biome),
      solarMid: themeSpecs([...biome.solarMid, ...SOLAR_EXTRA_MID], "solar", tags, biome),
      solarMargin: themeSpecs([...biome.solarMargin, ...SOLAR_EXTRA_MARGIN], "solar", tags, biome),
      landmark: [biome.landmark],
    };
    listCache.set(key, lists);
  }
  if (byTags === undefined) {
    byTags = new WeakMap();
    listsByTags.set(biome, byTags);
  }
  byTags.set(tags, lists);
  return lists;
}

/** Grava a peça na posição `n` de `out` (reaproveita o objeto que já estiver lá); devolve o próximo índice. */
function put(out: Placement[], n: number, spec: Spec | null, row: Row, side: -1 | 1, era: Era, grow: number): number {
  if (spec === null || grow < 0.04) return n;
  const item = out[n];
  if (item === undefined) {
    out[n] = { model: spec[0], height: spec[1], grow, row, side, era };
  } else {
    item.model = spec[0];
    item.height = spec[1];
    item.grow = grow;
    item.row = row;
    item.side = side;
    item.era = era;
  }
  return n + 1;
}

/**
 * Peças de um trecho (nos dois lados). `z` é a distância do trecho; `green` e `solar` vêm de
 * World.segmentGreen/segmentSolar. Dos dois lados, a cada 6 trechos 2 ficam vazios, para o
 * cenário ter blocos e respiros. `tags`: decorações do desafio comunitário (vazio fora de desafio).
 */
export function segmentPlacements(
  biome: Biome,
  seg: number,
  z: number,
  green: number,
  solar: number,
  has: (name: string) => boolean,
  out: Placement[] = [],
  tags: readonly string[] = NO_TAGS,
): Placement[] {
  segmentPlacementsInto(biome, seg, z, green, solar, has, out, out.length, tags);
  return out;
}

/**
 * Como `segmentPlacements`, mas grava a partir de `start` reaproveitando os objetos de `out` e devolve
 * o índice após a última peça (o que vem depois em `out` não é tocado nem cortado).
 */
export function segmentPlacementsInto(
  biome: Biome,
  seg: number,
  z: number,
  green: number,
  solar: number,
  has: (name: string) => boolean,
  out: Placement[],
  start: number,
  tags: readonly string[] = NO_TAGS,
): number {
  const lists = stageLists(biome, tags);
  const keep = 1 - solar; // a peça do estágio anterior afunda enquanto a nova cresce
  let n = start;
  const borderZ = z + 50;
  for (let s = 0; s < 2; s++) {
    const side: -1 | 1 = s === 0 ? -1 : 1;
    if ((seg + (side > 0 ? 3 : 0)) % 6 >= 4) continue;
    if (green < 1 && keep > 0) {
      n = put(out, n, pickPiece(lists.industrialMid, seg, side, has), "mid", side, "industrial", (1 - green) * keep);
    }
    if (green > 0 && keep > 0) {
      const restored = seg % RESTORED_EVERY === RESTORED_REMAINDER;
      const specs = restored ? biome.restored : lists.greenMid;
      const index = restored ? Math.floor(seg / RESTORED_EVERY) + (side > 0 ? 1 : 0) : seg;
      n = put(out, n, pickPiece(specs, index, side, has), "mid", side, "green", green * keep);
    }
    if (solar > 0) {
      const landmark = seg % LANDMARK_EVERY === 4 && (Math.floor(seg / LANDMARK_EVERY) + (side > 0 ? 1 : 0)) % 2 === 0;
      const specs: Specs = landmark ? lists.landmark : lists.solarMid;
      n = put(out, n, pickPiece(specs, seg, side, has), "mid", side, "solar", solar);
    }
    if (borderZ > MARGIN_MAX_Z || (seg + (side > 0 ? 1 : 0)) % 2 !== 0 || Math.floor(seg / 2) % 4 === 3) continue;
    // a borda alterna de lado a cada trecho, tem vãos e some ao longe
    if (green < 1 && keep > 0) {
      n = put(
        out,
        n,
        pickPiece(lists.industrialMargin, Math.floor(seg / 2), side, has),
        "margin",
        side,
        "industrial",
        (1 - green) * keep,
      );
    }
    if (green > 0 && keep > 0) {
      n = put(
        out,
        n,
        pickPiece(lists.greenMargin, Math.floor(seg / 2) + 3, side, has),
        "margin",
        side,
        "green",
        green * keep,
      );
    }
    if (solar > 0) {
      n = put(
        out,
        n,
        pickPiece(lists.solarMargin, Math.floor(seg / 2) + (side > 0 ? 3 : 0), side, has),
        "margin",
        side,
        "solar",
        solar,
      );
    }
  }
  return n;
}
