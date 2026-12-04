import type { SceneQuality } from "../world/sceneConfig";

const STEPS: readonly SceneQuality[] = ["alta", "media", "baixa"];

/**
 * Baixa a qualidade da cena, um degrau por vez, enquanto o aparelho não acompanha (média de quadro
 * lenta): primeiro desliga o acabamento a lápis e papel (pós-processamento, o mais caro), depois
 * margens, nuvens e pixel ratio. Os primeiros quadros de cada degrau não contam (compilação de
 * shaders, carga de modelos e redimensionamento).
 */
export class QualityGovernor {
  private sum = 0;
  private count = 0;
  private skip: number;
  private step = 0;
  private done = false;

  constructor(
    /** Quadros medidos antes de decidir cada degrau. */
    readonly window = 120,
    /** Tempo médio de quadro acima do qual a qualidade cai (s). */
    readonly limit = 1 / 30,
    /** Quadros ignorados no começo e depois de cada queda. */
    readonly warmup = 45,
  ) {
    this.skip = warmup;
  }

  /** Nível atual. */
  get level(): SceneQuality {
    return STEPS[this.step] as SceneQuality;
  }

  /** Registra um quadro; devolve o novo nível na vez em que a qualidade cai. */
  sample(frameSeconds: number): SceneQuality | null {
    if (this.done || !(frameSeconds > 0)) return null;
    if (this.skip > 0) {
      this.skip -= 1;
      return null;
    }
    this.sum += Math.min(frameSeconds, 0.25);
    this.count += 1;
    if (this.count < this.window) return null;
    const slow = this.sum / this.count > this.limit;
    this.sum = 0;
    this.count = 0;
    if (!slow) {
      this.done = true; // acompanhou: não mexe mais
      return null;
    }
    this.step += 1;
    this.skip = this.warmup;
    if (this.step >= STEPS.length - 1) this.done = true;
    return this.level;
  }
}
