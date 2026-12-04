/** Opções do supervisor (lógica pura): passos, atalhos de preparação e o que cada opção liga no jogo. */

import { SESSION_LIMITS_S } from "../rules/config";
import { CONTROL_SEGMENTS } from "../save/profile";
import type { Options } from "../save/profile";
import type { Volumes } from "../audio/audio";
import type { BodySettings } from "./bodyHub";

export type NumberOption =
  | "volumeGeral"
  | "volumeMusica"
  | "volumeEfeitos"
  | "sensibilidade"
  | "permanencia"
  | "permanenciaEditor"
  | "escalaContraste";

export type BooleanOption =
  | "silencio"
  | "altoContraste"
  | "telaCheia"
  | "inverterVertical"
  | "inverterHorizontal"
  | "momentoFoco"
  | "efeitosFortes"
  | "reduzirMovimento"
  | "modoExploracao"
  | "assistenciaPrevisivel"
  | "aberturaAutomatica";

/** Limites e passo de cada número (os mesmos do Python). */
export const NUMBER_RANGES: Readonly<Record<NumberOption, { low: number; high: number; step: number }>> = {
  volumeGeral: { low: 0, high: 1, step: 0.1 },
  volumeMusica: { low: 0, high: 1, step: 0.1 },
  volumeEfeitos: { low: 0, high: 1, step: 0.1 },
  sensibilidade: { low: 0.5, high: 2, step: 0.1 },
  permanencia: { low: 1, high: 3.5, step: 0.25 },
  permanenciaEditor: { low: 1, high: 5, step: 0.25 },
  escalaContraste: { low: 1, high: 1.6, step: 0.1 },
};

/** Soma `direction` passos ao valor, sem sair dos limites e sem acumular erro de ponto flutuante. */
export function adjustNumber(options: Options, name: NumberOption, direction: -1 | 1): number {
  const { low, high, step } = NUMBER_RANGES[name];
  const next = Math.round(Math.max(low, Math.min(high, options[name] + direction * step)) * 100) / 100;
  options[name] = next;
  return next;
}

export function toggleOption(options: Options, name: BooleanOption): boolean {
  options[name] = !options[name];
  return options[name];
}

/** Segmento de controle vizinho (gira pela lista, com o teclado primeiro). */
export function steppedControl(current: string, direction: -1 | 1): string {
  const index = Math.max(0, CONTROL_SEGMENTS.indexOf(current));
  const size = CONTROL_SEGMENTS.length;
  return CONTROL_SEGMENTS[(index + direction + size) % size] ?? "teclado";
}

/** "Ajuste calmo": menos movimento e efeitos, som baixo e editores mais lentos. */
export function applyCalmPreset(options: Options): void {
  options.reduzirMovimento = true;
  options.efeitosFortes = false;
  options.volumeGeral = 0.35;
  options.volumeMusica = 0.35;
  options.volumeEfeitos = 0.4;
  options.permanenciaEditor = 3.5;
}

/** "Mais visível": alto contraste com escala 1,3. */
export function applyVisiblePreset(options: Options): void {
  options.altoContraste = true;
  options.escalaContraste = 1.3;
}

/** Limite de voo seguinte: sem limite, 2, 3 e 4 minutos. */
export function nextFlightLimit(current: number): number {
  const index = (SESSION_LIMITS_S as readonly number[]).indexOf(current);
  return SESSION_LIMITS_S[(index + 1) % SESSION_LIMITS_S.length] ?? 0;
}

export function flightLimitLabel(seconds: number): string {
  return seconds === 0 ? "Sem limite" : `${Math.round(seconds / 60)} minutos`;
}

/** Volumes para o motor de som. */
export function volumesFor(options: Options): Volumes {
  return {
    geral: options.volumeGeral,
    musica: options.volumeMusica,
    efeitos: options.volumeEfeitos,
    silencio: options.silencio,
  };
}

/** Opções do controle corporal (sensibilidade e inversões; a zona morta fica no padrão). */
export function bodySettingsFor(options: Options): BodySettings {
  return {
    sensitivity: options.sensibilidade,
    deadScale: 1,
    invertY: options.inverterVertical,
    invertX: options.inverterHorizontal,
  };
}

/** Tempo de permanência (segundos) dos botões comuns e dos editores. */
export function dwellFor(options: Options, editor: boolean): number {
  return editor ? options.permanenciaEditor : options.permanencia;
}

/** Percentual para mostrar ("80%"). */
export function percentText(value: number): string {
  return `${Math.round(value * 100)}%`;
}
