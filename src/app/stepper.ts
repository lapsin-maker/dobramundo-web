import { MAX_DT } from "../rules";

/** Passo fixo do jogo: 60 quadros de regras por segundo, qualquer que seja a tela. */
export const STEP_S = 1 / 60;

/** Acumulador de passo fixo: converte o tempo do quadro em um número de passos de regras. */
export class FixedStepper {
  private accumulator = 0;

  constructor(
    readonly step: number = STEP_S,
    /** Quadro mais longo que isto (aba lenta, depuração) é encurtado: o jogo desacelera em vez de saltar. */
    readonly maxFrame: number = MAX_DT,
    readonly maxSteps = 5,
  ) {}

  /** Quantos passos de `step` cabem no tempo acumulado. */
  advance(frameSeconds: number): number {
    if (!(frameSeconds > 0)) return 0;
    this.accumulator += Math.min(frameSeconds, this.maxFrame);
    let steps = 0;
    while (this.accumulator >= this.step - 1e-9 && steps < this.maxSteps) {
      this.accumulator -= this.step;
      steps += 1;
    }
    if (steps >= this.maxSteps) this.accumulator = Math.min(this.accumulator, this.step);
    this.accumulator = Math.max(0, this.accumulator);
    return steps;
  }

  reset(): void {
    this.accumulator = 0;
  }

  get remainder(): number {
    return this.accumulator;
  }
}
