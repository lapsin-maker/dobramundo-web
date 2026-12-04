/**
 * Fontes sintéticas e calibração compartilhadas pelos testes de entrada (porte de tests/helpers.py).
 * Nenhuma imagem ou câmera real é usada.
 */

import { AxisMapper, SEGMENTS } from "./pose";
import type { Landmark, PoseReading } from "./pose";
import type { CameraSource } from "./webcam";

/** Leituras suficientes para calibrar (2 s a 30 leituras por segundo, com folga). */
export const CAL_READINGS = 70;

/** 33 pontos invisíveis, com os índices dados visíveis nas posições dadas. */
export function landmarks(points: Record<number, [number, number]>, visibility = 0.9): Landmark[] {
  const data: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }));
  for (const [index, [x, y]] of Object.entries(points)) data[Number(index)] = { x, y, z: 0, visibility };
  return data;
}

/** Fonte de câmera falsa: devolve os pontos que o teste definir. */
export class FakeSource implements CameraSource {
  error: string | null = null;
  readonly video = null;
  running = false;
  seq = 0;
  points: readonly Landmark[] | null = null;

  start(): Promise<void> {
    this.running = true;
    return Promise.resolve();
  }

  stop(): void {
    this.running = false;
  }

  show(points: readonly Landmark[] | null): void {
    this.seq += 1;
    this.points = points;
  }

  snapshot(): PoseReading {
    return { seq: this.seq, landmarks: this.points, capturedAt: null };
  }
}

export function calibrated(segment = "tronco_pe"): AxisMapper {
  const found = SEGMENTS[segment];
  if (found === undefined) throw new Error(segment);
  const mapper = new AxisMapper(found);
  for (let i = 0; i < CAL_READINGS; i++) mapper.feed([0.5, 0.5]);
  return mapper;
}
