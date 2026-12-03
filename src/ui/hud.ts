/** Modelo do HUD: números e textos prontos a partir do estado do voo (sem DOM). */

import { STAR_THRESHOLDS } from "../content";
import { FOCUS_MISS, FOCUS_PROMPTS, FOCUS_SUCCESS, STAGE_NAMES } from "./texts";

/** O que o HUD lê do FlightRun. */
export interface HudSource {
  restoration: number;
  stars: number;
  stage: number;
  lives: number;
  maxLives: number;
  score: number;
  combo: number;
  mode: string;
  missions: { current: { text(progress: number): string } | null; progress: number };
  focus: { state: "pending" | "success" | "miss" | null; direction: string; progress: number };
}

export interface HudModel {
  /** Transformação da cidade, inteiro de 0 a 100. */
  percent: number;
  /** Largura da barra, de 0 a 100 (com decimais). */
  fill: number;
  /** Posição (%) das três marcas de estrela e se já foi conquistada. */
  marks: { at: number; earned: boolean }[];
  stars: number;
  stageName: string;
  lives: number;
  maxLives: number;
  livesLabel: string;
  score: number;
  scoreText: string;
  /** "Combo x3" ou null quando não há combo. */
  comboText: string | null;
  mission: string | null;
  focus: { text: string; state: "pending" | "success" | "miss"; progress: number } | null;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

export function formatScore(score: number): string {
  return `${Math.max(0, Math.trunc(score)).toLocaleString("pt-BR")} pontos`;
}

export function hudModel(run: HudSource): HudModel {
  const fill = clamp(run.restoration, 0, 100);
  const lives = clamp(run.lives, 0, run.maxLives);
  const mission = run.missions.current;
  const focusState = run.focus.state;
  const focusText =
    focusState === "pending"
      ? (FOCUS_PROMPTS[run.focus.direction] ?? "")
      : focusState === "success"
        ? FOCUS_SUCCESS
        : focusState === "miss"
          ? FOCUS_MISS
          : null;
  return {
    percent: Math.floor(fill + 1e-6),
    fill,
    marks: STAR_THRESHOLDS.map((at, i) => ({ at, earned: run.stars > i })),
    stars: run.stars,
    stageName: STAGE_NAMES[clamp(run.stage, 0, 2)] ?? "",
    lives,
    maxLives: run.maxLives,
    livesLabel: `Vidas: ${lives} de ${run.maxLives}`,
    score: run.score,
    scoreText: formatScore(run.score),
    comboText: run.mode !== "normal" && run.combo > 1 ? `Combo x${run.combo}` : null,
    mission: mission === null ? null : mission.text(run.missions.progress),
    focus:
      focusState === null || focusText === null
        ? null
        : { text: focusText, state: focusState, progress: clamp(run.focus.progress, 0, 1) },
  };
}
