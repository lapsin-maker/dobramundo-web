/**
 * Alto contraste na cena (puro, testável): quanto o contorno a lápis engrossa e escurece, quanto
 * os resíduos e os obstáculos se afastam das cores do fundo. `scale` é a escalaContraste do
 * piloto (1,0 a 1,6).
 */

import type { Color } from "../rules/util";
import { clamp } from "../rules/util";

export const CONTRAST_MIN = 1;
export const CONTRAST_MAX = 1.6;

/** Contorno a lápis do jogo normal: azul-marinho, fino. */
export const PENCIL_COLOR: Color = [29, 42, 74];
const PENCIL_COLOR_STRONG: Color = [6, 8, 18];

/** Cor de cada tipo de obstáculo no alto contraste: por cima, por baixo e para o lado. */
export const OBSTACLE_CONTRAST_COLORS: Readonly<Record<string, Color>> = {
  low: [255, 109, 0],
  gate: [213, 0, 249],
  tower: [255, 23, 68],
};

export interface ContrastLook {
  enabled: boolean;
  /** Intensidade do contorno (0..1) e largura em pixels de tela de referência. */
  edgeStrength: number;
  edgeWidth: number;
  edgeColor: Color;
  /** Multiplicador da cor dos resíduos (1 = normal). */
  wasteBoost: number;
  /** Quanto o obstáculo vai para a cor do seu tipo (0 = nada). */
  obstacleMix: number;
}

/** Fração 0..1 da escala dentro da faixa permitida. */
function level(scale: number): number {
  const s = clamp(Number.isFinite(scale) ? scale : CONTRAST_MIN, CONTRAST_MIN, CONTRAST_MAX);
  return (s - CONTRAST_MIN) / (CONTRAST_MAX - CONTRAST_MIN);
}

export function contrastLook(enabled: boolean, scale: number): ContrastLook {
  if (!enabled) {
    return {
      enabled: false,
      edgeStrength: 0.85,
      edgeWidth: 1.7,
      edgeColor: PENCIL_COLOR,
      wasteBoost: 1,
      obstacleMix: 0,
    };
  }
  const t = level(scale);
  return {
    enabled: true,
    edgeStrength: 1,
    edgeWidth: 3 + 2 * t,
    edgeColor: PENCIL_COLOR_STRONG,
    wasteBoost: 1.25 + 0.4 * t,
    obstacleMix: 0.5 + 0.35 * t,
  };
}

/** Cor do obstáculo (0..1 por canal, sRGB): branco no jogo normal; no alto contraste, mistura com a cor do tipo. */
export function obstacleTint(look: ContrastLook, kind: string): [number, number, number] {
  const base = OBSTACLE_CONTRAST_COLORS[kind];
  if (!look.enabled || base === undefined) return [1, 1, 1];
  const m = look.obstacleMix;
  return [1 - m + (base[0] / 255) * m, 1 - m + (base[1] / 255) * m, 1 - m + (base[2] / 255) * m];
}
