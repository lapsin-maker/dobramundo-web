/** Funções numéricas e de cor usadas em todo o jogo. */

import { FOG_END, FOG_START } from "./config";

export type Color = readonly [number, number, number];

/** Limita value ao intervalo [low, high]. */
export function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

/** round() do Python: metade vai para o inteiro par (0,5 -> 0; 1,5 -> 2; 2,5 -> 2). */
export function pyRound(value: number): number {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (diff < 0.5) return floor;
  if (diff > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

/** Interpolação linear de a até b (t limitado a 0..1). */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/** Mistura duas cores RGB (t = 0 dá a, t = 1 dá b). */
export function lerpColor(a: Color, b: Color, t: number): Color {
  const u = clamp(t, 0, 1);
  return [pyRound(a[0] + (b[0] - a[0]) * u), pyRound(a[1] + (b[1] - a[1]) * u), pyRound(a[2] + (b[2] - a[2]) * u)];
}

/** 0..1 com início e fim suaves (derivada zero nas pontas). */
export function smoothstep(t: number): number {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}

/** Quanto da neblina cobre algo na profundidade z: 0 perto, 1 no fim da pista. */
export function hazeAt(z: number): number {
  return clamp((z - FOG_START) / (FOG_END - FOG_START), 0, 1);
}

/** Número com separador de milhar brasileiro (1.234). */
export function pointsText(value: number): string {
  return Math.trunc(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
