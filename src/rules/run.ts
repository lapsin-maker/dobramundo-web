/**
 * Um voo (partida): mundo + avião + regras de pontuação, vidas e estrelas.
 *
 * Não desenha nem lê o teclado: recebe os eixos de controle a cada quadro e
 * publica eventos (coleta, colisão, estágio, estrela, fim) que as cenas usam
 * para som, mensagens e efeitos.
 */

import {
  POWERUP_MANEUVERS,
  RESOURCES_PER_WASTE,
  START_MANEUVER,
  WASTE_BY_KEY,
  WASTE_KEYS,
  planeStats,
  starsFor,
} from "../content";
import type { Biome, ManeuverRow } from "../content";
import * as C from "./config";
import { Beam, Entity, FloatingText, Hitbox, entityHitboxInto } from "./entities";
import { BONUS_POINTS, BONUS_RESOURCES, BONUS_RESTORATION, MissionTracker } from "./missions";
import type { Mission } from "./missions";
import { Player } from "./player";
import type { Point } from "./player";
import { createRng } from "./rng";
import type { Rng } from "./rng";
import { World, secureSeed } from "./world";

export type FlightEvent = [string, unknown];
export const SPLASH_S = 0.55; // respingo de aquarela da coleta
export const COMPLETE_GLIDE_S = 3.0; // depois de 100%, o avião segue voando para a criança ver a cidade

/** Resultado do assentamento do voo no perfil (ver settlement.ts). */
export interface RunSettlement {
  newStars: number;
  newRecord: boolean;
}

/** Oferta à frente do avião, no formato que o MissionTracker espera. */
export interface MissionSupply {
  coletar: Record<string, number>;
  desviar: number;
  portal: number;
  powerup: number;
}

export interface FlightRunOptions {
  parts?: Readonly<Record<string, number>> | null;
  maneuvers?: Readonly<Record<string, readonly ManeuverRow[]>> | null;
  /** Gerador injetado: só serve para derivar a semente (não avança o estado dele). */
  rng?: Rng | null;
  intro?: boolean;
  seed?: number | null;
  sessionLimitS?: number;
  exploration?: boolean;
  predictableAssistance?: boolean;
  communityChallenge?: boolean;
  missionPreferredWaste?: string | null;
  cityRestoration?: number;
  startingStars?: number;
  spawnEnabled?: boolean;
  activeRecovery?: boolean;
}

/** Mistura de 32 bits (finalizador do murmur3): deriva a semente do estado do gerador injetado. */
function mixSeed(state: number): number {
  let h = state >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export class FlightRun {
  biome: Biome;
  mode: string;
  parts: Record<string, number>;
  /** Semente de 32 bits: reproduz a pista e as metas do voo. */
  seed: number;
  intro: boolean;
  world: World;
  communityChallenge: boolean;
  missionPreferredWaste: string | null;
  missions: MissionTracker;
  player: Player;
  exploration: boolean;
  activeRecovery: boolean;
  predictableAssistance: boolean;
  maxLives: number;
  invulnerableDuration: number;
  lives: number;
  sessionLimitS: number;
  timeout = false;
  score = 0;
  resources: Record<string, number>;
  combo = 1;
  comboTimer = 0.0;
  streak = 0;
  shieldTimer = 0.0;
  magnetTimer = 0.0;
  invulnerableTimer = 0.0;
  hitFlashTimer = 0.0;
  /** Modo de demonstração do supervisor (F2). */
  invincible = false;
  gameOver = false;
  complete = false;
  cityRestorationAtStart: number;
  localRestoration: number = C.START_RESTORATION;
  /** Um voo interrompido guarda as recompensas obtidas, mas não conclui a fase. */
  interrupted = false;
  /** Pronto para a tela de resultado. */
  finished = false;
  /** Estado em memória do assentamento. Resultado pode ser reaberto ou salvo de novo. */
  settlement: RunSettlement | null = null;
  settlementCallbackSent = false;
  completeTimer = 0.0;
  stars: number;
  stage: number;
  beams: Beam[] = [];
  floating: FloatingText[] = [];
  /** Caixas de rascunho de `checkCollisions`. */
  private readonly playerBox = new Hitbox(0, 0, 0, 0, 0, 0);
  private readonly entityBox = new Hitbox(0, 0, 0, 0, 0, 0);
  /** Alvo de rascunho do passo (o avião não o guarda). */
  private readonly aim: [number, number] = [0, 0];
  events: FlightEvent[] = [];
  // medida de movimento (resultado e histórico): só com controle corporal
  /** Segundos reais de voo (sem pausas). */
  flightTime = 0.0;
  /** Segundos com o comando corporal em movimento. */
  activeTime = 0.0;
  /** Caminho do comando: 1 = de um extremo ao outro do alcance. */
  travel = 0.0;
  /** Segundos com o corpo controlando. */
  bodyTime = 0.0;
  lastCommand: Point | null = null;
  hits = 0;
  wasteCollected = 0;
  pauseCount = 0;
  pauseDurationS = 0.0;

  constructor(biome: Biome, mode = "normal", options: FlightRunOptions = {}) {
    this.biome = biome;
    this.mode = mode;
    this.parts = { ...(options.parts ?? {}) };
    let seed = options.seed ?? null;
    if (seed === null) {
      // Python usa secrets.randbits(32) sem rng, ou um hash do estado do rng injetado;
      // aqui: crypto.getRandomValues, ou uma mistura do estado (sem avançar o rng).
      seed = options.rng ? mixSeed(options.rng.getState()) : secureSeed();
    }
    this.seed = Math.trunc(seed) >>> 0;
    this.intro = options.intro ?? false;
    this.world = new World(biome, mode, createRng(this.seed), {
      intro: this.intro,
      restoration: options.cityRestoration ?? C.START_RESTORATION,
      challengeSeed: options.communityChallenge ? this.seed : null,
      spawnEnabled: options.spawnEnabled ?? true,
    });
    this.communityChallenge = this.world.challengeTheme !== null;
    const preferred = options.missionPreferredWaste ?? null;
    this.missionPreferredWaste =
      preferred !== null && WASTE_KEYS.includes(preferred) && this.communityChallenge ? preferred : null;
    this.missions = new MissionTracker(
      mode,
      createRng(Math.floor(this.world.rng.random() * 4294967296)),
      this.intro,
      this.missionPreferredWaste,
    );
    this.player = new Player(planeStats(this.parts), options.maneuvers ?? undefined);
    this.exploration = options.exploration ?? false;
    const spawnEnabled = options.spawnEnabled ?? true;
    this.activeRecovery = (options.activeRecovery ?? true) && spawnEnabled;
    this.predictableAssistance = options.predictableAssistance ?? false;
    this.maxLives = this.predictableAssistance ? C.ASSISTED_MAX_LIVES : C.MAX_LIVES;
    this.invulnerableDuration = this.predictableAssistance ? C.ASSISTED_INVULNERABLE_S : C.INVULNERABLE_S;
    this.lives = this.maxLives;
    const requestedLimit = Math.max(0, Math.trunc(options.sessionLimitS ?? 0));
    this.sessionLimitS = (C.SESSION_LIMITS_S as readonly number[]).includes(requestedLimit) ? requestedLimit : 0;
    this.resources = Object.fromEntries(WASTE_KEYS.map((k) => [k, 0]));
    this.cityRestorationAtStart = this.world.restoration;
    this.stars = Math.min(3, Math.max(0, Math.trunc(options.startingStars ?? 0)));
    this.stage = this.world.stage;
    this.player.startManeuver(START_MANEUVER);
  }

  // --------------------------------------------------------------- regras
  /** Transformação da cidade, de 0 a 100%. */
  get restoration(): number {
    return this.world.restoration;
  }

  /** Velocidade da pista: base + transformação + rampa de dificuldade (metade no Normal). */
  get speed(): number {
    const factor = this.mode === "normal" ? C.NORMAL_SPEED_FACTOR : 1.0;
    return (
      (C.BASE_SPEED +
        this.localRestoration * C.RESTORATION_SPEED_GAIN +
        this.world.difficulty * C.DIFFICULTY_SPEED_GAIN) *
      factor
    );
  }

  /** Publica um acontecimento do voo para a cena (som, avisos, efeitos). */
  emit(name: string, data: unknown = null): void {
    this.events.push([name, data]);
  }

  /** Entrega e esvazia os acontecimentos desde a última chamada. */
  takeEvents(): FlightEvent[] {
    if (this.events.length === 0) return NO_EVENTS;
    const events = this.events;
    this.events = [];
    return events;
  }

  /** Transforma a cidade e publica mudança de estágio, estrelas e fase completa. */
  addRestoration(amount: number, speedAmount: number | null = null, earned = true): void {
    const previous = this.world.restoration;
    this.world.addRestoration(amount, earned);
    const speedGain = speedAmount === null ? amount : speedAmount;
    this.localRestoration = Math.min(100.0, this.localRestoration + Math.max(0.0, speedGain));
    const stage = this.world.stage;
    if (stage > this.stage) {
      this.stage = stage;
      this.emit("stage", stage);
    }
    const stars = starsFor(this.world.restoration, this.biome.requiredParts, this.parts);
    while (this.stars < stars) {
      this.stars += 1;
      this.emit("star", this.stars);
    }
    if (previous < 100.0 && 100.0 <= this.world.restoration && !this.complete) {
      this.complete = true;
      this.emit("complete", this.stars);
    }
  }

  /** Recupera a cidade enquanto este voo está ativo, sem dar recursos ou acelerar o avião. */
  addActiveRecovery(dt: number): void {
    if (this.world.restoration >= 100.0) return;
    if (this.activeRecovery && dt > 0.0) this.addRestoration(C.ACTIVE_RECOVERY_PER_S * dt, 0.0, false);
  }

  collectWaste(entity: Entity): void {
    if (entity.collected) return;
    entity.collected = true;
    this.wasteCollected += 1;
    const normal = this.mode === "normal";
    const value = normal ? C.NORMAL_TRASH_POINTS : C.HARD_TRASH_POINTS * this.combo;
    this.score += value;
    this.resources[entity.sprite] = (this.resources[entity.sprite] ?? 0) + (RESOURCES_PER_WASTE[this.mode] ?? 0);
    const comboBonus = this.combo >= C.COMBO_BONUS_FROM ? C.RESTORATION_COMBO_BONUS : 0.0;
    let gain: number;
    let speedGain: number;
    if (normal) {
      gain = C.NORMAL_RESTORATION_PER_TRASH;
      speedGain = C.NORMAL_SPEED_RESTORATION_PER_TRASH;
    } else {
      gain = C.RESTORATION_PER_TRASH + comboBonus;
      speedGain = C.DIFFICULT_SPEED_RESTORATION_PER_TRASH + comboBonus;
    }
    this.streak += 1;
    this.comboTimer = C.COMBO_WINDOW_S;
    if (!normal && this.streak % C.COMBO_STEP === 0) this.combo = Math.min(C.MAX_COMBO, this.combo + 1); // Normal: pontos fixos, sem combo
    this.beams.push(new Beam(entity.x, entity.z, WASTE_BY_KEY[entity.sprite]?.color, SPLASH_S));
    this.floating.push(new FloatingText(`+${value}`, entity.x, entity.y + 35.0));
    this.emit("collect", entity.sprite);
    this.missionEvent("coletar", entity.sprite);
    this.addRestoration(gain, speedGain);
  }

  collectPowerup(entity: Entity): void {
    if (entity.collected) return;
    entity.collected = true;
    let bonus = 0.0;
    let label: string;
    if (entity.kind === "shield") {
      this.shieldTimer = Math.max(this.shieldTimer, C.SHIELD_S);
      label = "ESCUDO";
    } else if (entity.kind === "magnet") {
      this.magnetTimer = Math.max(this.magnetTimer, C.MAGNET_S);
      label = "ÍMÃ";
    } else if (this.lives < this.maxLives) {
      this.lives += 1;
      label = "+1 VIDA";
    } else {
      // reparo com vidas cheias: transforma a cidade
      bonus = C.REPAIR_RESTORATION;
      label = `+${bonus}%`;
    }
    this.floating.push(new FloatingText(label, entity.x, entity.y + 48.0, [178, 255, 210]));
    this.player.startManeuver(
      Object.hasOwn(POWERUP_MANEUVERS, entity.kind) ? (POWERUP_MANEUVERS[entity.kind] ?? null) : null,
    );
    this.emit("powerup", entity.kind);
    this.missionEvent("powerup");
    if (bonus) this.addRestoration(bonus);
  }

  takeHit(): void {
    if (this.invincible || this.complete || this.shieldTimer > 0 || this.invulnerableTimer > 0) return;
    this.lives = Math.max(0, this.lives - 1);
    this.hits += 1;
    this.invulnerableTimer = this.invulnerableDuration;
    this.hitFlashTimer = C.HIT_FLASH_S;
    this.combo = 1;
    this.streak = 0;
    this.comboTimer = 0.0;
    this.emit("hit", this.lives);
    if (this.lives === 0 && this.exploration) {
      this.lives = this.maxLives;
      this.emit("exploration_continue", this.hits);
    } else if (this.lives === 0) {
      this.gameOver = true;
      this.finished = true;
      this.emit("game_over", this.stars);
    }
  }

  updateCombo(dt: number): void {
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.streak = 0;
      }
    }
  }

  // ---------------------------------------------------------------- quadro
  /**
   * Um quadro de tempo real. ix, iy: velocidade (-1..1); target: comando de posição
   * (-1..1 nos dois eixos, 0 na postura calibrada), que tem prioridade sobre ix e iy.
   */
  update(dt: number, ix = 0.0, iy = 0.0, target: Point | null = null): void {
    if (this.finished) return;
    dt = Math.min(dt, C.MAX_DT);
    if (this.sessionLimitS) {
      const remaining = Math.max(0.0, this.sessionLimitS - this.flightTime);
      if (remaining <= 1e-9) {
        this.timeout = true;
        this.interrupted = !this.complete;
        this.finished = true;
        this.emit("session_end", this.flightTime);
        return;
      }
      dt = Math.min(dt, remaining);
    }
    this.flightTime += dt;
    this.addActiveRecovery(dt);
    const hadShield = this.shieldTimer > 0;
    this.shieldTimer = Math.max(0.0, this.shieldTimer - dt);
    if (hadShield && this.shieldTimer === 0) this.emit("shield_end");
    this.magnetTimer = Math.max(0.0, this.magnetTimer - dt);
    this.invulnerableTimer = Math.max(0.0, this.invulnerableTimer - dt);
    this.hitFlashTimer = Math.max(0.0, this.hitFlashTimer - dt);
    this.updateCombo(dt);
    const aim = target === null ? null : Player.commandTargetInto(target[0], target[1], this.aim);
    this.player.update(dt, ix, iy, aim);
    this.world.advance(dt, this.speed * dt);
    this.announceLessons();
    this.checkCollisions();
    this.countPasses();
    let expired: boolean;
    if (this.missions.current === null && this.missions.wait <= dt) {
      expired = this.missions.update(dt, this.missionSupply());
    } else {
      expired = this.missions.update(dt);
    }
    if (expired) this.emit("mission_expired");
    this.world.prune();
    for (const beam of this.beams) {
      beam.z -= this.speed * dt;
      beam.ttl -= dt;
    }
    compactAlive(this.beams);
    for (const text of this.floating) {
      text.y += 48.0 * dt;
      text.ttl -= dt;
    }
    compactAlive(this.floating);
    if (this.complete) {
      this.completeTimer += dt;
      if (this.completeTimer >= COMPLETE_GLIDE_S) this.finished = true;
    }
    if (this.sessionLimitS && this.flightTime >= this.sessionLimitS - 1e-9 && !this.finished) {
      this.timeout = true;
      this.interrupted = !this.complete;
      this.finished = true;
      this.emit("session_end", this.flightTime);
    }
  }

  /** Oferta concreta à frente do avião para evitar metas sem alvo no percurso. */
  missionSupply(): MissionSupply {
    const cutoff = C.PLAYER_Z + Math.max(120.0, this.speed * 3.0);
    const supply: MissionSupply = { coletar: {}, desviar: 0, portal: 0, powerup: 0 };
    for (const entity of this.world.entities) {
      if (entity.collected || entity.passed || entity.z <= cutoff) continue;
      if (entity.kind === "waste") {
        supply.coletar[entity.sprite] = (supply.coletar[entity.sprite] ?? 0) + 1;
      } else if (entity.kind === "shield" || entity.kind === "magnet" || entity.kind === "repair") {
        supply.powerup += 1;
      } else if (entity.spec !== null) {
        supply.desviar += 1;
        if (entity.kind === "gate") supply.portal += 1;
      }
    }
    return supply;
  }

  /** Legenda de cada objeto da abertura didática, LESSON_LEAD_S antes de ele chegar. */
  announceLessons(): void {
    const reach = this.speed * C.LESSON_LEAD_S;
    for (const entity of this.world.entities) {
      if (entity.lesson && !entity.announced && entity.z - C.PLAYER_Z <= reach) {
        entity.announced = true;
        this.emit("lesson", entity.lesson);
      }
    }
  }

  /** Comando corporal do quadro (-1..1) para a medida de movimento do resultado. */
  recordMovement(dt: number, command: Point): void {
    this.bodyTime += dt;
    const last = this.lastCommand;
    this.lastCommand = command;
    if (last === null || dt <= 0) return;
    const step = Math.hypot(command[0] - last[0], command[1] - last[1]);
    this.travel += step / 2.0;
    if (step / dt >= C.ACTIVE_COMMAND_SPEED) this.activeTime += dt;
  }

  /** Resumo do voo para o histórico do perfil (supervisor, terapeuta, cartucho). */
  summary(): Record<string, number | string> {
    const round1 = (value: number): number => Number(value.toFixed(1)); // round(x, 1) do Python
    const res = this.resources;
    return {
      fase: this.biome.key,
      modo: this.mode,
      abertura_didatica: Number(this.intro),
      desafio_comunitario: Number(this.communityChallenge),
      material_preferido_missao: this.missionPreferredWaste ?? "",
      exploracao: Number(this.exploration),
      assistencia_previsivel: Number(this.predictableAssistance),
      limite_s: this.sessionLimitS,
      semente: this.seed,
      tempo_esgotado: Number(this.timeout),
      vidas_maximas: this.maxLives,
      vidas_finais: this.lives,
      concluida: Number(this.complete),
      interrompida: Number(this.interrupted),
      transformacao: round1(this.restoration),
      estrelas: this.stars,
      pontos: this.score,
      batidas: this.hits,
      coletas: this.wasteCollected,
      recursos_total: Object.values(res).reduce((a, b) => a + b, 0),
      recurso_papel: res["papel"] ?? 0,
      recurso_plastico: res["plastico"] ?? 0,
      recurso_metal: res["metal"] ?? 0,
      recurso_vidro: res["vidro"] ?? 0,
      pausas: this.pauseCount,
      pausa_s: round1(this.pauseDurationS),
      duracao_s: round1(this.flightTime),
      corpo_s: round1(this.bodyTime),
      movimento_s: round1(this.activeTime),
      alcances: round1(this.travel),
    };
  }

  /** Conta para a meta atual; cumprida, dá a recompensa e avisa a cena. */
  missionEvent(kind: string, waste: string | null = null): void {
    const mission: Mission | null = this.missions.record(kind, waste);
    if (mission === null) return;
    const bonusType = mission.waste ?? (WASTE_KEYS[this.missions.completed % WASTE_KEYS.length] as string);
    this.resources[bonusType] = (this.resources[bonusType] ?? 0) + BONUS_RESOURCES;
    this.score += BONUS_POINTS;
    this.emit("mission", mission);
    this.addRestoration(BONUS_RESTORATION);
  }

  /** Obstáculos que passaram pelo avião sem acertá-lo: desvios e portais atravessados. */
  countPasses(): void {
    const player = this.player;
    for (const entity of this.world.entities) {
      if (entity.spec === null || entity.passed || entity.z > C.PLAYER_Z - 30.0) continue;
      entity.passed = true;
      if (entity.hit || Math.abs(entity.x - player.x) > C.LANE_WIDTH * 0.75) continue; // bateu, ou o obstáculo estava longe da faixa do avião
      this.missionEvent("desviar");
      if (entity.kind === "gate") this.missionEvent("portal");
    }
  }

  checkCollisions(): void {
    const player = this.player;
    const box = player.hitboxInto(this.playerBox);
    const other = this.entityBox;
    const magnet = this.magnetTimer > 0;
    for (const entity of this.world.entities) {
      if (entity.collected) continue;
      const overlaps = box.intersects(entityHitboxInto(entity, other));
      if (entity.kind === "waste") {
        const reaches =
          magnet &&
          Math.abs(entity.z - C.PLAYER_Z) <= C.MAGNET_REACH_Z &&
          Math.abs(player.x - entity.x) < C.LANE_WIDTH * C.MAGNET_REACH_LANES &&
          Math.abs(player.y - entity.y) < C.MAGNET_REACH_Y;
        if (overlaps || reaches) this.collectWaste(entity);
      } else if (entity.kind === "shield" || entity.kind === "magnet" || entity.kind === "repair") {
        if (overlaps) this.collectPowerup(entity);
      } else if (overlaps) {
        entity.hit = true;
        this.takeHit();
        if (this.gameOver) break;
      }
    }
  }
}

/** Sem acontecimentos: mesmo vetor vazio congelado a cada passo. */
const NO_EVENTS: FlightEvent[] = Object.freeze([]) as unknown as FlightEvent[];

/** Remove no lugar os itens com `ttl <= 0`, mantendo a ordem. */
function compactAlive(items: { ttl: number }[]): void {
  let kept = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i] as { ttl: number };
    if (item.ttl > 0) items[kept++] = item;
  }
  items.length = kept;
}
