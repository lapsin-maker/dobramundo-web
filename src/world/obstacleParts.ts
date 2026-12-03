/** Como cada obstáculo é montado com caixas (puro, para teste e para o desenho em instâncias). */

import type { ObstacleSpec } from "../content";

export type PartTone = "body" | "dark" | "stripe";

/** Caixa relativa ao centro do obstáculo: x centro, y0..y1 (mundo), largura e profundidade. */
export interface BoxPart {
  cx: number;
  y0: number;
  y1: number;
  w: number;
  d: number;
  tone: PartTone;
}

const GATE_SLAB = 46;

export function obstacleParts(spec: ObstacleSpec): BoxPart[] {
  const w = spec.width;
  if (spec.kind === "low") {
    const top = spec.yMax;
    return [
      { cx: 0, y0: 0, y1: top, w, d: 44, tone: "body" },
      { cx: 0, y0: Math.max(0, top - 12), y1: top, w: w + 4, d: 48, tone: "stripe" },
    ];
  }
  if (spec.kind === "gate") {
    const under = spec.yMin;
    const top = under + GATE_SLAB;
    const post = 18;
    return [
      { cx: 0, y0: under, y1: top, w, d: 40, tone: "body" },
      { cx: 0, y0: under, y1: under + 8, w: w + 2, d: 44, tone: "stripe" },
      { cx: -(w / 2 - post / 2), y0: 0, y1: under, w: post, d: 26, tone: "dark" },
      { cx: w / 2 - post / 2, y0: 0, y1: under, w: post, d: 26, tone: "dark" },
    ];
  }
  const h = Math.min(spec.visualHeight, 440);
  return [
    { cx: 0, y0: 0, y1: h, w: w * 0.86, d: 40, tone: "body" },
    { cx: 0, y0: h * 0.42, y1: h * 0.42 + 16, w: w * 0.9, d: 44, tone: "stripe" },
    { cx: 0, y0: h - 26, y1: h, w, d: 46, tone: "dark" },
  ];
}
