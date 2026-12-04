/**
 * Setas e anel do ensaio de voo (lógica pura): o que desenhar sobre o avião a cada passo e em que
 * tamanho. Porte de `_draw_action_cue`, `_draw_arrow` e `_draw_link_arrow` em dobramundo/scenes/tutorial.py,
 * que as desenha na posição projetada do avião. Medidas em pixels da tela de referência; `ui` é a
 * escala da tela atual em relação a ela (CameraSetup.scale).
 */

import type { StepKind } from "./tutorialModel";

/** Ponto da tela, relativo ao canvas, com a escala da projeção naquela profundidade. */
export interface ScreenPoint {
  x: number;
  y: number;
  /** Pixels por unidade do mundo na profundidade do ponto (FOV / z da versão Python, vezes `ui`). */
  scale: number;
  /** Escala da tela atual em relação à de referência. */
  ui: number;
}

export interface Arrow {
  /** Centro da seta na tela. */
  cx: number;
  cy: number;
  /** Direção unitária na tela (y cresce para baixo). */
  ux: number;
  uy: number;
  /** Meio comprimento da seta em pixels. */
  size: number;
}

/** Raio mínimo do anel em volta do avião (34 px de referência no Python). */
export const RING_MIN = 34;
/** Raio do anel por unidade de escala (42 no Python: `42 * scale`). */
export const RING_PER_SCALE = 42;
/** Espessura do traço do anel (3 px no Python). */
export const RING_STROKE = 3;
/** Menor distância entre avião e papel para valer a seta de ligação. */
export const LINK_MIN_DISTANCE = 72;

/** Raio do anel do avião: cresce com a proximidade (escala), com piso na tela de referência. */
export function ringRadius(scale: number, ui: number): number {
  return Math.max(RING_MIN * ui, RING_PER_SCALE * scale);
}

/** Raio do destaque do alvo (papel ou obstáculo) projetado: segue a mesma regra, um pouco maior. */
export function targetRadius(scale: number, ui: number): number {
  return Math.max(RING_MIN * ui, 1.15 * RING_PER_SCALE * scale);
}

function arrowAt(p: ScreenPoint, dx: number, dy: number, ux: number, uy: number, size: number): Arrow {
  return { cx: p.x + dx * p.ui, cy: p.y + dy * p.ui, ux, uy, size: size * p.ui };
}

/** Seta que liga o avião ao alvo (`_draw_link_arrow`); null se estiverem perto demais. */
export function linkArrow(from: ScreenPoint, to: { x: number; y: number }, ui: number): Arrow | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (distance < LINK_MIN_DISTANCE * ui) return null;
  const ux = dx / distance;
  const uy = dy / distance;
  const start = { x: from.x + ux * 48 * ui, y: from.y + uy * 48 * ui };
  const tip = { x: to.x - ux * 34 * ui, y: to.y - uy * 34 * ui };
  return {
    cx: (start.x + tip.x) / 2,
    cy: (start.y + tip.y) / 2,
    ux,
    uy,
    size: Math.min(42 * ui, distance / 3),
  };
}

/**
 * Setas de cada passo (`_draw_action_cue`): quatro em volta do avião ao mover; uma de ligação até o papel
 * ao coletar; para cima ("por cima"), para baixo ("por baixo") ou as duas laterais ("para o lado").
 * `target` é a posição projetada do alvo do passo, quando existe.
 */
export function cueArrows(kind: StepKind, plane: ScreenPoint, target: { x: number; y: number } | null): Arrow[] {
  switch (kind) {
    case "move":
      return [
        arrowAt(plane, 0, -100, 0, -1, 32),
        arrowAt(plane, 0, 100, 0, 1, 32),
        arrowAt(plane, -150, 0, -1, 0, 32),
        arrowAt(plane, 150, 0, 1, 0, 32),
      ];
    case "collect": {
      const link = target === null ? null : linkArrow(plane, target, plane.ui);
      return link === null ? [] : [link];
    }
    case "up":
      return [arrowAt(plane, 180, 30, 0, -1, 38)];
    case "down":
      return [arrowAt(plane, 180, 30, 0, 1, 38)];
    case "side":
      return [arrowAt(plane, -170, 0, -1, 0, 38), arrowAt(plane, 170, 0, 1, 0, 38)];
  }
}

/** Os sete vértices da seta (`_draw_arrow`): ponta, asas e haste, na direção (ux, uy). */
export function arrowPolygon(a: Arrow): [number, number][] {
  const { cx, cy, ux, uy, size } = a;
  const px = -uy;
  const py = ux;
  const at = (along: number, across: number): [number, number] => [
    cx + ux * along + px * across,
    cy + uy * along + py * across,
  ];
  return [
    at(size, 0),
    at(size * 0.12, size * 0.72),
    at(size * 0.12, size * 0.3),
    at(-size, size * 0.3),
    at(-size, -size * 0.3),
    at(size * 0.12, -size * 0.3),
    at(size * 0.12, -size * 0.72),
  ];
}

/** O miolo da seta: o contorno encolhido a 78% em torno do centro. */
export function insetPolygon(a: Arrow, factor = 0.78): [number, number][] {
  return arrowPolygon(a).map(([x, y]): [number, number] => [a.cx + (x - a.cx) * factor, a.cy + (y - a.cy) * factor]);
}

/** Lista de vértices no formato do atributo `points` do SVG. */
export function pointsAttr(points: readonly (readonly [number, number])[]): string {
  return points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}
