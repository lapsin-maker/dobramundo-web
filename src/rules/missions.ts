/**
 * Metas curtas dentro do voo (GDD, seção 7: "metas curtas" e "retorno imediato").
 *
 * Uma meta por vez, de 20 a 60 segundos cada: coletar resíduos de um tipo, desviar
 * de obstáculos na faixa do avião, passar por baixo de portais ou pegar power-ups.
 * Cumprir uma meta rende um pouco de transformação, recursos e pontos, e a próxima
 * começa em seguida. Os alvos são menores no Normal.
 */

import { WASTE_BY_KEY, WASTE_KEYS } from "../content";
import * as C from "./config";
import { createRng, secureSeed } from "./rng";
import type { Rng } from "./rng";

export const KINDS = ["coletar", "desviar", "portal", "powerup"] as const;
export type MissionKind = (typeof KINDS)[number];

export const TARGETS: Readonly<Record<string, Readonly<Record<MissionKind, number>>>> = {
  normal: { coletar: 2, desviar: 3, portal: 2, powerup: 1 },
  dificil: { coletar: 6, desviar: 6, portal: 3, powerup: 2 },
};
export const FIRST_DELAY_S = 4.0; // voo sem abertura didática
export const NEXT_DELAY_S = 2.5; // pausa curta entre uma meta e a próxima
export const NO_SUPPLY_RETRY_S = 0.5; // não varre entidades em todos os quadros enquanto espera oferta
export const MISSION_TIMEOUT_S = 60.0; // metas não cumpridas saem sem prêmio ou punição
export const BONUS_RESTORATION = 0.5; // transformação extra por meta cumprida
export const BONUS_RESOURCES = 6; // recursos extras (do tipo da meta, ou um tipo qualquer)
export const BONUS_POINTS = 50;

/** O que existe à frente do avião: resíduos por tipo e contagens dos demais alvos. */
export interface Availability {
  coletar?: Readonly<Record<string, number>>;
  desviar?: number;
  portal?: number;
  powerup?: number;
}

export class Mission {
  constructor(
    readonly kind: string,
    readonly target: number,
    /** Meta "coletar": o tipo de resíduo pedido. */
    readonly waste: string | null = null,
  ) {}

  text(progress: number): string {
    const count = `(${progress}/${this.target})`;
    if (this.kind === "coletar") {
      const name = this.waste !== null ? (WASTE_BY_KEY[this.waste]?.name ?? this.waste) : "";
      return `Colete ${this.target} de ${name.toLowerCase()} ${count}`;
    }
    if (this.kind === "desviar") return `Desvie de ${this.target} obstáculos ${count}`;
    if (this.kind === "portal") return `Passe por baixo de ${this.target} portais ${count}`;
    return `Pegue ${this.target} power-up${this.target > 1 ? "s" : ""} ${count}`;
  }
}

/** Sorteia e acompanha as metas de um voo (determinístico com a mesma semente). */
export class MissionTracker {
  targets: Readonly<Record<MissionKind, number>>;
  rng: Rng;
  intro: boolean;
  preferredWaste: string | null;
  current: Mission | null = null;
  progress = 0;
  completed = 0;
  expired = 0;
  currentAge = 0;
  wait: number;
  lastKind = "";

  /** Sem rng, usa uma semente do gerador seguro (não determinístico). */
  constructor(mode: string, rng: Rng | null = null, intro = false, preferredWaste: string | null = null) {
    this.targets = (Object.hasOwn(TARGETS, mode) ? TARGETS[mode] : undefined) ?? TARGETS["normal"] ?? DEFAULT_TARGETS;
    this.rng = rng ?? createRng(secureSeed());
    this.intro = intro;
    this.preferredWaste = preferredWaste !== null && WASTE_KEYS.includes(preferredWaste) ? preferredWaste : null;
    // Não compete com as quatro demonstrações iniciais; a primeira meta aparece
    // depois do último ensino e só usa alvos presentes à frente do avião.
    this.wait = intro ? C.INTRO_END_S + 0.5 : FIRST_DELAY_S;
  }

  /** Avança o tempo da meta; devolve true quando uma meta expira sem recompensa. */
  update(dt: number, available: Availability | null = null): boolean {
    if (this.current !== null) {
      this.currentAge += dt;
      if (this.currentAge >= MISSION_TIMEOUT_S) {
        this.current = null;
        this.progress = 0;
        this.currentAge = 0.0;
        this.expired += 1;
        this.wait = NEXT_DELAY_S;
        return true;
      }
      return false;
    }
    this.wait -= dt;
    if (this.wait <= 0) {
      const mission = available !== null ? this.pick(available) : this.pick();
      if (mission !== null) {
        this.current = mission;
        this.progress = 0;
        this.currentAge = 0.0;
      }
    }
    return false;
  }

  pick(available: Availability | null = null): Mission | null {
    if (available === null) {
      const kind = this.rng.choice(KINDS.filter((k) => k !== this.lastKind));
      const waste = kind === "coletar" ? this.rng.choice(WASTE_KEYS) : null;
      this.lastKind = kind;
      return new Mission(kind, this.targets[kind], waste);
    }

    const offered: Mission[] = [];
    const supplies = available.coletar ?? {};
    for (const waste of WASTE_KEYS) {
      const count = Math.trunc(supplies[waste] ?? 0);
      if (count > 0) offered.push(new Mission("coletar", Math.min(this.targets.coletar, count), waste));
    }
    for (const kind of ["desviar", "portal", "powerup"] as const) {
      const count = Math.trunc(available[kind] ?? 0);
      if (count > 0) offered.push(new Mission(kind, Math.min(this.targets[kind], count)));
    }
    if (offered.length === 0) {
      // Reavaliar no próximo quadro; não oferecer uma meta sem alvos no percurso.
      this.wait = NO_SUPPLY_RETRY_S;
      return null;
    }
    const candidates = offered.filter((m) => m.kind !== this.lastKind);
    const preferred = candidates.filter((m) => m.kind === "coletar" && m.waste === this.preferredWaste);
    let mission: Mission;
    if (preferred.length > 0 && this.rng.random() < 0.5) {
      mission = this.rng.choice(preferred);
    } else {
      mission = this.rng.choice(candidates.length > 0 ? candidates : offered);
    }
    this.lastKind = mission.kind;
    return mission;
  }

  /** Conta um acontecimento; devolve a meta quando ela acaba de ser cumprida. */
  record(kind: string, waste: string | null = null): Mission | null {
    const mission = this.current;
    if (mission === null || mission.kind !== kind || (mission.waste !== null && mission.waste !== waste)) {
      return null;
    }
    this.progress += 1;
    if (this.progress < mission.target) return null;
    this.current = null;
    this.completed += 1;
    this.currentAge = 0.0;
    this.wait = NEXT_DELAY_S;
    return mission;
  }

  get text(): string {
    return this.current !== null ? this.current.text(this.progress) : "";
  }
}

const DEFAULT_TARGETS: Readonly<Record<MissionKind, number>> = { coletar: 2, desviar: 3, portal: 2, powerup: 1 };
