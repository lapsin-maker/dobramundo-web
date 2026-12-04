/** Baixa a qualidade da cena uma vez se o aparelho não acompanha (média de quadro lenta). */
export class QualityGovernor {
  private sum = 0;
  private count = 0;
  private decided = false;

  constructor(
    /** Quadros medidos antes de decidir. */
    readonly window = 120,
    /** Tempo médio de quadro acima do qual a qualidade cai (s). */
    readonly limit = 1 / 30,
  ) {}

  /** Registra um quadro; devolve "baixa" na vez em que a decisão é tomada. */
  sample(frameSeconds: number): "baixa" | null {
    if (this.decided || !(frameSeconds > 0)) return null;
    this.sum += Math.min(frameSeconds, 0.25);
    this.count += 1;
    if (this.count < this.window) return null;
    this.decided = true;
    return this.sum / this.count > this.limit ? "baixa" : null;
  }
}
