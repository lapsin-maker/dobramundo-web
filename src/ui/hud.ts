/** Modelo do HUD: números e textos prontos a partir do estado do voo (sem DOM). */

import { STAR_THRESHOLDS } from "../content";
import { STAGE_NAMES } from "./texts";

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
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/** Último placar formatado: toLocaleString (Intl) só roda quando o valor muda. */
let scoreKey = Number.NaN;
let scoreCache = "";

export function formatScore(score: number): string {
  const value = Math.max(0, Math.trunc(score));
  if (value !== scoreKey) {
    scoreKey = value;
    scoreCache = `${value.toLocaleString("pt-BR")} pontos`;
  }
  return scoreCache;
}

/** Marcas de estrela por quantidade conquistada (0..3): imutáveis, compartilhadas entre quadros. */
const MARKS_BY_STARS: readonly { at: number; earned: boolean }[][] = [0, 1, 2, 3].map((stars) =>
  STAR_THRESHOLDS.map((at, i) => ({ at, earned: stars > i })),
);

let livesKey = -1;
let maxLivesKey = -1;
let livesCache = "";
let comboKey = 0;
let comboCache = "";
let missionKey: object | null = null;
let missionProgress = Number.NaN;
let missionCache = "";

function marksFor(stars: number): { at: number; earned: boolean }[] {
  const index = stars <= 0 ? 0 : stars >= 3 ? 3 : stars;
  return MARKS_BY_STARS[index] ?? STAR_THRESHOLDS.map((at, i) => ({ at, earned: stars > i }));
}

/** Modelo zerado, para quem preenche com `hudModel(run, into)`. */
export function emptyHudModel(): HudModel {
  return {
    percent: 0,
    fill: 0,
    marks: [],
    stars: 0,
    stageName: "",
    lives: 0,
    maxLives: 0,
    livesLabel: "",
    score: 0,
    scoreText: "",
    comboText: null,
    mission: null,
  };
}

/**
 * Modelo do HUD. Com `into`, preenche esse objeto em vez de criar outro (o HudView guarda o anterior para
 * comparar, então quem reaproveita deve alternar entre dois).
 */
export function hudModel(run: HudSource, into?: HudModel): HudModel {
  const fill = clamp(run.restoration, 0, 100);
  const lives = clamp(run.lives, 0, run.maxLives);
  const mission = run.missions.current;
  if (lives !== livesKey || run.maxLives !== maxLivesKey) {
    livesKey = lives;
    maxLivesKey = run.maxLives;
    livesCache = `Vidas: ${lives} de ${run.maxLives}`;
  }
  let comboText: string | null = null;
  if (run.mode !== "normal" && run.combo > 1) {
    if (run.combo !== comboKey) {
      comboKey = run.combo;
      comboCache = `Combo x${run.combo}`;
    }
    comboText = comboCache;
  }
  let missionText: string | null = null;
  if (mission !== null) {
    if (mission !== missionKey || run.missions.progress !== missionProgress) {
      missionKey = mission;
      missionProgress = run.missions.progress;
      missionCache = mission.text(run.missions.progress);
    }
    missionText = missionCache;
  }
  const model = into ?? emptyHudModel();
  model.percent = Math.floor(fill + 1e-6);
  model.fill = fill;
  model.marks = marksFor(run.stars);
  model.stars = run.stars;
  model.stageName = STAGE_NAMES[clamp(run.stage, 0, 2)] ?? "";
  model.lives = lives;
  model.maxLives = run.maxLives;
  model.livesLabel = livesCache;
  model.score = run.score;
  model.scoreText = formatScore(run.score);
  model.comboText = comboText;
  model.mission = missionText;
  return model;
}
