/** Mouse e toque: o ponteiro sobre o canvas vira o alvo (-1..1 nos dois eixos) do avião. */

import { MAX_ALTITUDE, MAX_PLAYER_X, MIN_ALTITUDE, REST_ALTITUDE } from "../rules";

export type Command = [number, number];

/** Inverso de Player.commandTarget: ponto do plano do avião (x, altura) -> comando (-1..1). */
export function worldToCommand(x: number, y: number): Command {
  const cx = Math.max(-1, Math.min(1, x / MAX_PLAYER_X));
  const span = y >= REST_ALTITUDE ? MAX_ALTITUDE - REST_ALTITUDE : REST_ALTITUDE - MIN_ALTITUDE;
  const cy = Math.max(-1, Math.min(1, (y - REST_ALTITUDE) / span));
  return [cx, cy];
}

/**
 * O mouse só controla depois de se mexer sobre o canvas e enquanto estiver sobre ele.
 * Apertar uma tecla de voo devolve o controle ao teclado até o mouse se mexer de novo.
 */
export class PointerControl {
  private position: [number, number] | null = null;
  private engaged = false;

  /** Ponteiro se mexeu sobre o canvas (coordenadas em px do canvas). */
  move(canvasX: number, canvasY: number): void {
    this.position = [canvasX, canvasY];
    this.engaged = true;
  }

  leave(): void {
    this.engaged = false;
  }

  /** Tecla de voo apertada: o teclado tem prioridade. */
  yieldToKeyboard(): void {
    this.engaged = false;
  }

  get active(): boolean {
    return this.engaged && this.position !== null;
  }

  /** Alvo atual (-1..1), ou null se o mouse não está controlando. */
  target(toPlane: (x: number, y: number) => { x: number; y: number } | null): Command | null {
    if (!this.engaged || this.position === null) return null;
    const point = toPlane(this.position[0], this.position[1]);
    return point === null ? null : worldToCommand(point.x, point.y);
  }
}
