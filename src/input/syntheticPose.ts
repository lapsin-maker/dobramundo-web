/**
 * Fonte de pontos sintética para testes (`?teste=1&pose=sintetica`): a mesma interface da webcam, mas os
 * pontos vêm de `window.__dobramundo.pose(...)`. Como a webcam, republica a última pose a cerca de 30 Hz.
 */

import type { CameraSource } from "./webcam";
import { monotonicNow } from "./pose";
import type { Clock, Landmark, PoseReading } from "./pose";

export class SyntheticPoseSource implements CameraSource {
  error: string | null = null;
  readonly video = null;
  private active = false;
  private pose: readonly Landmark[] | null = null;
  private seq = 0;
  private capturedAt: number | null = null;
  private lastPublish = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly now: Clock = monotonicNow,
    private readonly interval = 1 / 30,
  ) {}

  get running(): boolean {
    return this.active;
  }

  start(): Promise<void> {
    this.active = true;
    this.error = null;
    return Promise.resolve();
  }

  stop(): void {
    this.active = false;
  }

  /** Define a pose que as próximas leituras vão trazer (null = ninguém na imagem). */
  inject(landmarks: readonly Landmark[] | null): void {
    this.pose = landmarks;
  }

  snapshot(): PoseReading {
    if (this.active) {
      const t = this.now();
      if (t - this.lastPublish >= this.interval) {
        this.lastPublish = t;
        this.seq += 1;
        this.capturedAt = t;
      }
    }
    return { seq: this.seq, landmarks: this.pose, capturedAt: this.capturedAt };
  }
}
