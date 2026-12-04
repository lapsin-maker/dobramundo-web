/**
 * Ensaio de voo (lógica pura): os cinco passos do treino sem vidas antes da primeira decolagem.
 * Porte de TutorialScene em dobramundo/scenes/tutorial.py: limiares, objetos de cada passo e a regra
 * de "tentar de novo". Não conhece tela nem relógio: quem integra chama `check()` depois de cada passo
 * das regras e `tick(dt)` a cada quadro.
 */

import type { Biome } from "../content";
import { PLAYER_Z, REST_ALTITUDE } from "../rules/config";
import { Entity } from "../rules/entities";
import type { FlightRun } from "../rules";

/** Quanto o avião precisa se afastar do centro no passo "mover" (unidades do mundo, em x ou y). */
export const MOVE_DISTANCE = 36.0;
/** Altura mínima do avião ao passar pelo obstáculo baixo ("por cima"). */
export const UP_TARGET = 120.0;
/** Altura máxima do avião ao passar pelo portal ("por baixo"). */
export const DOWN_TARGET = 60.0;
/** Afastamento lateral mínimo ao passar pela torre ("para o lado"). */
export const SIDE_TARGET = 112.0;
/** Segundos de "Muito bem!" antes de seguir para o próximo passo. */
export const SUCCESS_S = 0.65;
/** Distância (em z) à frente do avião de onde o obstáculo parte. */
export const OBSTACLE_APPROACH_Z = 450.0;
/** Distância (em z) à frente do avião de onde o papel parte. */
export const COLLECT_APPROACH_Z = 240.0;

export type StepKind = "move" | "collect" | "up" | "down" | "side";

export interface PracticeStep {
  readonly kind: StepKind;
  readonly title: string;
  readonly hint: string;
}

/** Os cinco passos, na ordem do Python (PRACTICE_STEPS). */
export const PRACTICE_STEPS: readonly PracticeStep[] = [
  { kind: "move", title: "Mova o avião", hint: "Use o corpo ou as setas." },
  { kind: "collect", title: "Pegue o papel", hint: "Chegue até o papel azul." },
  { kind: "up", title: "Passe por cima", hint: "Suba para passar por cima." },
  { kind: "down", title: "Passe por baixo", hint: "Desça para passar por baixo." },
  { kind: "side", title: "Desvie para o lado", hint: "Vá para a esquerda ou para a direita." },
];

type ObstacleKey = "low" | "gate" | "tower";

/** Tipo de obstáculo de cada passo de manobra (kind_to_obstacle do Python). */
export function obstacleFor(kind: StepKind): ObstacleKey | null {
  if (kind === "up") return "low";
  if (kind === "down") return "gate";
  if (kind === "side") return "tower";
  return null;
}

/** O que o teste de sucesso lê do avião e do objeto do passo. */
export interface PlayerPoint {
  x: number;
  y: number;
}
export interface TrialEntity {
  z: number;
  collected: boolean;
  hit: boolean;
  passed: boolean;
}

/** O passo foi cumprido? (`_target_reached` do Python.) */
export function targetReached(
  kind: StepKind,
  player: PlayerPoint,
  origin: readonly [number, number],
  entity: TrialEntity | null,
): boolean {
  if (kind === "move") {
    return Math.abs(player.x - origin[0]) >= MOVE_DISTANCE || Math.abs(player.y - origin[1]) >= MOVE_DISTANCE;
  }
  if (entity === null) return false;
  if (kind === "collect") return entity.collected;
  if (!entity.passed || entity.hit) return false;
  if (kind === "up") return player.y >= UP_TARGET;
  if (kind === "down") return player.y <= DOWN_TARGET;
  return Math.abs(player.x) >= SIDE_TARGET;
}

export type TrialAction = "success" | "replace" | "none";

/** Sucesso, tentar de novo (o objeto volta ao começo) ou nada ainda (`_check_trial` do Python). */
export function trialAction(
  kind: StepKind,
  player: PlayerPoint,
  origin: readonly [number, number],
  entity: TrialEntity | null,
): TrialAction {
  if (targetReached(kind, player, origin, entity)) return "success";
  if (entity === null) return "none";
  if (kind !== "collect" && entity.passed && !entity.hit) return "replace";
  if (kind === "collect" && entity.z < PLAYER_Z + 10.0 && !entity.collected) return "replace";
  if (kind !== "collect" && entity.z < PLAYER_Z - 30.0) return "replace";
  return "none";
}

/** Deixa o voo pronto para o ensaio: sem vidas em jogo, sem objetos e o avião parado no meio. */
export function prepareRehearsalRun(run: FlightRun): void {
  run.invincible = true;
  run.world.entities.length = 0;
  run.world.pendingLessons.length = 0;
  const player = run.player;
  player.x = 0;
  player.y = REST_ALTITUDE;
  player.vx = player.vy = 0;
  player.camX = 0;
}

/** O ensaio em andamento: passo atual, objeto do passo e o "Muito bem!". */
export class Rehearsal {
  stepIndex = 0;
  /** Segundos restantes do "Muito bem!" (0 = sem retorno na tela). */
  feedback = 0;
  private entity: Entity | null = null;
  private origin: [number, number] = [0, REST_ALTITUDE];

  constructor(
    private readonly run: FlightRun,
    private readonly biome: Biome,
  ) {
    this.startStep();
  }

  get step(): PracticeStep {
    return PRACTICE_STEPS[this.stepIndex] as PracticeStep;
  }

  get total(): number {
    return PRACTICE_STEPS.length;
  }

  /** O objeto do passo (o papel ou o obstáculo), se houver. */
  get trial(): Entity | null {
    return this.entity;
  }

  /** Passo novo: avião parado no meio, mundo vazio e o objeto do passo à frente. */
  startStep(): void {
    const player = this.run.player;
    player.x = 0;
    player.y = REST_ALTITUDE;
    player.vx = player.vy = 0;
    player.camX = 0;
    this.origin = [player.x, player.y];
    this.feedback = 0;
    this.run.world.entities.length = 0;
    this.entity = null;
    const kind = this.step.kind;
    if (kind === "collect") {
      this.entity = new Entity(PLAYER_Z + COLLECT_APPROACH_Z, 1, "waste", REST_ALTITUDE, "papel");
    } else {
      const obstacle = obstacleFor(kind);
      const spec = obstacle === null ? undefined : this.biome.industrialObstacles[obstacle][0];
      if (obstacle !== null && spec !== undefined) {
        this.entity = new Entity(PLAYER_Z + OBSTACLE_APPROACH_Z, 0, obstacle, 0.0, spec.sprite, spec);
      }
    }
    if (this.entity !== null) this.run.world.entities.push(this.entity);
  }

  /** Devolve o objeto ao começo da pista para tentar de novo. */
  private replace(): void {
    const entity = this.entity;
    if (entity === null) return;
    this.run.world.entities = this.run.world.entities.filter((e) => e !== entity);
    entity.z = PLAYER_Z + (this.step.kind === "collect" ? COLLECT_APPROACH_Z : OBSTACLE_APPROACH_Z);
    entity.collected = entity.hit = entity.passed = false;
    this.run.world.entities.push(entity);
  }

  /** Chamar depois de cada passo das regras. Devolve true no quadro em que o passo foi cumprido. */
  check(): boolean {
    if (this.feedback > 0) return false;
    const action = trialAction(this.step.kind, this.run.player, this.origin, this.entity);
    if (action === "success") {
      this.feedback = SUCCESS_S;
      const entity = this.entity;
      // O objeto já cumpriu seu papel: não deixa a peça em primeiro plano cobrir o painel.
      if (entity !== null && entity.spec !== null) {
        this.run.world.entities = this.run.world.entities.filter((e) => e !== entity);
      }
      return true;
    }
    if (action === "replace") this.replace();
    return false;
  }

  /** Passa o tempo do "Muito bem!". Devolve true quando ele acaba (hora de seguir). */
  tick(dt: number): boolean {
    if (this.feedback <= 0) return false;
    this.feedback = Math.max(0, this.feedback - dt);
    return this.feedback === 0;
  }

  /** Vai ao próximo passo. Devolve false se era o último (o ensaio acabou). */
  advance(): boolean {
    if (this.stepIndex + 1 >= PRACTICE_STEPS.length) return false;
    this.stepIndex += 1;
    this.startStep();
    return true;
  }
}
