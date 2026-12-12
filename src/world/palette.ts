/**
 * Paleta da cena por estágio: industrial -> despertar -> solarpunk.
 *
 * Interpola as cores de StageLook do bioma pelo par (origem, destino, mistura) que o
 * World calcula (visualStagePair) e as aproxima do tom de aquarela. Funções puras sobre
 * `Color` do three.js, sem alocar por quadro.
 */

import { Color, SRGBColorSpace } from "three";
import type { StageLook } from "../content";
import { POLLUTION_CLEAR_END, POLLUTION_CLEAR_START } from "../rules/config";
import { clamp, smoothstep } from "../rules/util";
import type { Color as Rgb } from "../rules/util";

export interface ScenePalette {
  skyTop: Color;
  skyHorizon: Color;
  /** Cor da neblina: igual ao horizonte, para o chão sumir no céu. */
  fog: Color;
  water: Color;
  road: Color;
  laneLine: Color;
  bank: Color;
  accent: Color;
  sun: Color;
  hemiSky: Color;
  hemiGround: Color;
  light: Color;
  /** Silhuetas distantes. */
  forestFar: Color;
  cityFar: Color;
  solarFar: Color;
  /** 0 = ar poluído, 1 = ar limpo. */
  clarity: number;
  /** Intensidade do sol (0..1). */
  sunStrength: number;
}

export function createPalette(): ScenePalette {
  return {
    skyTop: new Color(),
    skyHorizon: new Color(),
    fog: new Color(),
    water: new Color(),
    road: new Color(),
    laneLine: new Color(),
    bank: new Color(),
    accent: new Color(),
    sun: new Color(),
    hemiSky: new Color(),
    hemiGround: new Color(),
    light: new Color(),
    forestFar: new Color(),
    cityFar: new Color(),
    solarFar: new Color(),
    clarity: 0,
    sunStrength: 0,
  };
}

const scratch = new Color();

/** Sol e luz: [na fumaça, no céu limpo]; chão do hemisfério: [poluído, limpo]. */
const SUN_HAZY: Rgb = [255, 150, 70];
const SUN_CLEAR: Rgb = [255, 236, 160];
const LIGHT_HAZY: Rgb = [255, 214, 170];
const LIGHT_CLEAR: Rgb = [255, 244, 224];
const HEMI_GROUND_HAZY: Rgb = [90, 80, 70];
const HEMI_GROUND_CLEAR: Rgb = [150, 140, 100];

/** Tons das silhuetas distantes: [ar poluído, ar limpo] para floresta/mata, cidade e torres solarpunk. */
export interface FarTheme {
  forest: readonly [Rgb, Rgb];
  city: readonly [Rgb, Rgb];
  solar: readonly [Rgb, Rgb];
}

export const DEFAULT_FAR_THEME: FarTheme = {
  forest: [
    [44, 74, 58],
    [38, 112, 72],
  ],
  city: [
    [58, 58, 62],
    [96, 112, 120],
  ],
  solar: [
    [90, 150, 130],
    [120, 196, 170],
  ],
};

/** Horizonte da Caatinga: arbustos secos de oliva e terra, cidade de barro, torres claras de areia. */
const CAATINGA_FAR_THEME: FarTheme = {
  forest: [
    [96, 84, 52],
    [122, 130, 68],
  ],
  city: [
    [78, 64, 50],
    [124, 104, 84],
  ],
  solar: [
    [160, 150, 100],
    [196, 206, 130],
  ],
};

export function farThemeFor(biomeKey: string): FarTheme {
  return biomeKey === "caatinga" ? CAATINGA_FAR_THEME : DEFAULT_FAR_THEME;
}

/** Mistura em sRGB (como o Python) e grava na cor de trabalho do three.js. */
export function mixInto(out: Color, a: Rgb, b: Rgb, t: number): Color {
  const u = clamp(t, 0, 1);
  return out.setRGB(
    (a[0] + (b[0] - a[0]) * u) / 255,
    (a[1] + (b[1] - a[1]) * u) / 255,
    (a[2] + (b[2] - a[2]) * u) / 255,
    SRGBColorSpace,
  );
}

/** Aproxima a cor de branco (aquarela é lavada) e a mistura com uma segunda cor. */
function wash(out: Color, amount: number): Color {
  return out.lerp(scratch.set(0xffffff), amount);
}

/**
 * Preenche a paleta. `visual` é a transformação desenhada (0..100); `mix` vai de 0 (estágio
 * `a`) a 1 (estágio `b`); `haze` é a cor do ar poluído do bioma.
 */
export function computePalette(
  out: ScenePalette,
  a: StageLook,
  b: StageLook,
  mix: number,
  visual: number,
  haze: Rgb,
  far: FarTheme = DEFAULT_FAR_THEME,
): ScenePalette {
  const m = smoothstep(mix);
  const clarity = smoothstep((visual - POLLUTION_CLEAR_START) / (POLLUTION_CLEAR_END - POLLUTION_CLEAR_START));
  out.clarity = clarity;

  mixInto(out.skyTop, a.skyTop, b.skyTop, m);
  mixInto(out.skyHorizon, a.skyHorizon, b.skyHorizon, m);
  // ar poluído puxa o horizonte para o tom de fumaça do bioma
  out.skyHorizon.lerp(mixInto(scratch, haze, haze, 0), (1 - clarity) * 0.35);
  out.skyTop.lerp(mixInto(scratch, haze, haze, 0), (1 - clarity) * 0.15);
  out.fog.copy(out.skyHorizon);

  mixInto(out.water, a.roadEven, b.roadEven, m);
  wash(out.water, 0.22);
  mixInto(out.road, a.roadEven, b.roadEven, m);
  wash(out.road, 0.12);
  mixInto(out.laneLine, a.laneLine, b.laneLine, m);
  mixInto(out.bank, a.ground, b.ground, m);
  wash(out.bank, 0.16);
  mixInto(out.accent, a.accent, b.accent, m);

  // sol: apagado e alaranjado na fumaça, amarelo claro no céu limpo
  out.sunStrength = 0.35 + 0.65 * clarity;
  mixInto(out.sun, SUN_HAZY, SUN_CLEAR, clarity);
  mixInto(out.light, LIGHT_HAZY, LIGHT_CLEAR, clarity);
  out.hemiSky.copy(out.skyTop).lerp(scratch.set(0xffffff), 0.45);
  mixInto(out.hemiGround, HEMI_GROUND_HAZY, HEMI_GROUND_CLEAR, clarity);
  out.hemiGround.lerp(out.bank, 0.4);

  // silhuetas: floresta verde-azulada, cidade cinza, torres solarpunk claras
  mixInto(out.forestFar, far.forest[0], far.forest[1], clarity);
  mixInto(out.cityFar, far.city[0], far.city[1], clarity);
  mixInto(out.solarFar, far.solar[0], far.solar[1], clarity);
  return out;
}

/** Cores fixas dos obstáculos (industrial e solarpunk) e da lâmina de papel. */
export const OBSTACLE_COLORS = {
  industrial: { body: [0x8d, 0x4a, 0x38], dark: [0x4e, 0x4a, 0x48], stripe: [0xe0, 0xa8, 0x30] },
  solar: { body: [0x3f, 0xa8, 0x9a], dark: [0x6a, 0x8f, 0x4a], stripe: [0xf4, 0xd8, 0x5c] },
} as const;
