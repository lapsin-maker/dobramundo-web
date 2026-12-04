/** Como o perfil e as opções viram um voo (lógica pura). Porte do início de FlightScene em scenes/flight.py. */

import { MANEUVERS, STAR_THRESHOLDS, VILLAGE_UPGRADES } from "../content";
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

/**
 * Material que o desafio comunitário pede mais nas metas: o que mais falta para a próxima obra da vila
 * (null se nada falta). Mesma regra de `FlightScene` no Python.
 */
export function challengeWaste(profile: Profile): string | null {
  const next = VILLAGE_UPGRADES.find((item) => !profile.vila.includes(item.key));
  if (next === undefined) return null;
  let best: string | null = null;
  let bestShort = 0;
  for (const [key, amount] of Object.entries(next.cost)) {
    const short = amount - (profile.recursos[key] ?? 0);
    if (short > bestShort) {
      best = key;
      bestShort = short;
    }
  }
  return best;
}

/** Tudo o que o FlightRun precisa saber do piloto: modo, peças, opções do supervisor, cidade e estrelas. */
export function flightSetup(profile: Profile, biomeKey: string, seed: number | null = null): FlightSetup {
  const mode = profile.modo === "dificil" ? "dificil" : "normal";
  const o = profile.opcoes;
  // Semente: a pedida (testes); senão a do desafio escolhido pelo supervisor; senão sorteada pelo voo.
  const community = seed === null && o.sementeDesafio > 0;
  const flightSeed = seed ?? (community ? o.sementeDesafio : null);
  return {
    mode,
    options: {
      parts: profile.pecas,
      maneuvers: MANEUVERS,
      intro: wantsIntro(profile, biomeKey, mode),
      focus: o.momentoFoco,
      seed: flightSeed,
      communityChallenge: community,
      missionPreferredWaste: community ? challengeWaste(profile) : null,
      sessionLimitS: o.limiteVooS,
      exploration: o.modoExploracao,
      predictableAssistance: wantsAssistance(profile),
      cityRestoration: cityRestoration(profile, biomeKey),
      startingStars: profile.estrelas[biomeKey] ?? 0,
    },
  };
}
