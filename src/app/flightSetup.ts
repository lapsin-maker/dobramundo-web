/** Como o perfil e as opções viram um voo (lógica pura). Porte do início de FlightScene em scenes/flight.py. */

import { MANEUVERS, STAR_THRESHOLDS } from "../content";
import { START_RESTORATION } from "../rules/config";
import type { FlightRunOptions } from "../rules";
import type { Profile } from "../save/profile";

export interface FlightSetup {
  mode: string;
  options: FlightRunOptions;
}

/** Quanto da cidade já está transformada: o último valor salvo, ou o que as estrelas provam. */
export function cityRestoration(profile: Profile, biomeKey: string): number {
  const saved = profile.transformacaoCidades[biomeKey];
  if (saved !== undefined) return saved;
  const stars = Math.min(3, Math.max(0, profile.estrelas[biomeKey] ?? 0));
  return stars > 0 ? (STAR_THRESHOLDS[stars - 1] ?? START_RESTORATION) : START_RESTORATION;
}

/**
 * Abertura didática: sempre no Normal; no Difícil, só no primeiro voo da fase (mesma regra do Python).
 */
export function wantsIntro(profile: Profile, biomeKey: string, mode: string): boolean {
  return mode === "normal" || (profile.voosFase[biomeKey] ?? 0) === 0;
}

/** Apoio previsível (5 vidas): o escolhido pelo supervisor ou, até o 3º voo, o padrão de quem ainda não escolheu. */
export function wantsAssistance(profile: Profile): boolean {
  return profile.opcoes.assistenciaPrevisivel || (!profile.apoioEscolhido && profile.voos < 3);
}

/** Tudo o que o FlightRun precisa saber do piloto: modo, peças, opções do supervisor, cidade e estrelas. */
export function flightSetup(profile: Profile, biomeKey: string, seed: number | null = null): FlightSetup {
  const mode = profile.modo === "dificil" ? "dificil" : "normal";
  const o = profile.opcoes;
  return {
    mode,
    options: {
      parts: profile.pecas,
      maneuvers: MANEUVERS,
      intro: wantsIntro(profile, biomeKey, mode),
      focus: o.momentoFoco,
      seed,
      sessionLimitS: o.limiteVooS,
      exploration: o.modoExploracao,
      predictableAssistance: wantsAssistance(profile),
      cityRestoration: cityRestoration(profile, biomeKey),
      startingStars: profile.estrelas[biomeKey] ?? 0,
    },
  };
}
