/**
 * Presença diante da câmera: pausa por ausência, retomada e recalibração (dobramundo/input/hub.py).
 *
 * Funções puras sobre o estado do BodyControl; quem pausa e retoma o voo é o jogo.
 */

/** Segundos fora da área de captura até pausar. */
export const AUTO_PAUSE_S = 1.0;
/** Segundos de volta à área até liberar a retomada. */
export const RESUME_S = 1.2;
/** Ausência que apaga o repouso (a calibração se refaz sozinha quando o segmento volta e fica parado). */
export const RECENTER_S = 3.0;

/** O que a presença lê do controle corporal. */
export interface PresenceBody {
  readonly error: string | null;
  readonly calibrated: boolean;
  readonly visible: boolean;
  readonly missingTime: number;
  readonly seenTime: number;
}

/** Falha da câmera pausa já; perda de pose usa a tolerância normal (AUTO_PAUSE_S). */
export function outOfArea(body: PresenceBody | null): boolean {
  return body !== null && (body.error !== null || (body.calibrated && body.missingTime >= AUTO_PAUSE_S));
}

/** Volta à área: pose válida e calibrada por RESUME_S seguidos. Falha de câmera nunca conta como volta. */
export function backInArea(body: PresenceBody | null): boolean {
  return body !== null && body.error === null && body.calibrated && body.visible && body.seenTime >= RESUME_S;
}

/** Onde o jogo está, do ponto de vista da presença. */
export type PresenceMode = "voo" | "pausa-ausencia" | "outro";

export type PresenceAction = "pausar" | "retomar" | null;

/** Decide o que fazer neste quadro: pausar o voo por ausência ou retomar a pausa por ausência. */
export function presenceAction(body: PresenceBody | null, mode: PresenceMode): PresenceAction {
  if (mode === "voo") return outOfArea(body) ? "pausar" : null;
  if (mode === "pausa-ausencia") return backInArea(body) ? "retomar" : null;
  return null;
}

/** Estado para o indicador de presença. */
export type PresenceStatus = "presente" | "ausente" | "calibrando";

export function presenceStatus(body: PresenceBody | null): PresenceStatus {
  if (body === null || !body.calibrated) return "calibrando";
  return body.visible ? "presente" : "ausente";
}
