/**
 * Momento de foco: perto de uma batida, o tempo desacelera e uma seta pede um movimento.
 *
 * Quando um obstáculo vai atingir o avião em pouco tempo e a criança ainda não
 * reagiu, o mundo passa a andar a FOCUS_SLOW da velocidade e a cena mostra uma seta
 * com o movimento que resolve: subir (obstáculo baixo), descer (portal) ou ir para
 * o lado livre (torre). Os relógios do momento correm em tempo real, então a janela
 * dura o mesmo por mais lento que o mundo esteja.
 *
 * Só vale um movimento novo, medido a partir do comando que havia quando a seta
 * apareceu: já estar inclinado antes não conta. Acertou: o avião faz um desvio
 * guiado até um ponto seguro, espera ali o obstáculo passar e o obstáculo não bate.
 * Não deu: o tempo volta ao normal e o obstáculo só bate se o avião continuar no
 * caminho.
 *
 * Não desenha nem toca som: publica eventos no voo ("foco", "foco_ok", "foco_quase").
 */

import * as C from "./config";
import { Entity, Hitbox, entityHitbox } from "./entities";
import type { Player, Point } from "./player";
import { clamp, smoothstep } from "./util";

export type { Point } from "./player";

/** O que o momento de foco precisa do voo (o FlightRun inteiro fica para outra etapa). */
export interface FocusRun {
  finished: boolean;
  complete: boolean;
  gameOver: boolean;
  invincible: boolean;
  invulnerableTimer: number;
  shieldTimer: number;
  speed: number;
  score: number;
  player: Player;
  world: { entities: readonly Entity[] };
  emit(name: string, detail: unknown): void;
}

export const DIRECTIONS = ["up", "down", "left", "right"] as const;
// Movimento que cada tipo de obstáculo ensina; os lados ficam como alternativa.
export const PREFERRED: Readonly<Record<string, readonly string[]>> = {
  low: ["up", "left", "right"],
  gate: ["down", "left", "right"],
  tower: ["left", "right"],
};

/** Segundos de mundo até a frente do obstáculo tocar a caixa do avião (null se já tocou). */
export function timeToContact(entity: Entity, speed: number): number | null {
  const gap = entity.z - 16.0 - (C.PLAYER_Z + 27.0);
  if (gap < 0 || speed <= 0) return null;
  return gap / speed;
}

/** Sobreposição só em x e y (a profundidade é o tempo até a batida). */
export function overlapsAcross(a: Hitbox, b: Hitbox): boolean {
  return a.xMin <= b.xMax && a.xMax >= b.xMin && a.yMin <= b.yMax && a.yMax >= b.yMin;
}

/** A caixa do avião deslocada para o ponto (x, y). */
export function boxAt(box: Hitbox, x: number, y: number): Hitbox {
  const cx = (box.xMin + box.xMax) / 2;
  const cy = (box.yMin + box.yMax) / 2;
  return new Hitbox(box.xMin + x - cx, box.xMax + x - cx, box.yMin + y - cy, box.yMax + y - cy, box.zMin, box.zMax);
}

/** Ponto do avião que passa livre do obstáculo indo na direção pedida (null se não couber). */
export function safePoint(entity: Entity, box: Hitbox, start: Point, direction: string): Point | null {
  const obstacle = entityHitbox(entity);
  const halfW = (box.xMax - box.xMin) / 2;
  const halfH = (box.yMax - box.yMin) / 2;
  let [x, y] = start;
  let ok: boolean;
  if (direction === "up") {
    y = obstacle.yMax + halfH + C.FOCUS_MARGIN;
    ok = y <= C.MAX_ALTITUDE;
  } else if (direction === "down") {
    y = obstacle.yMin - halfH - C.FOCUS_MARGIN;
    ok = y >= C.MIN_ALTITUDE;
  } else if (direction === "left") {
    x = obstacle.xMin - halfW - C.FOCUS_MARGIN;
    ok = x >= -C.MAX_PLAYER_X;
  } else {
    x = obstacle.xMax + halfW + C.FOCUS_MARGIN;
    ok = x <= C.MAX_PLAYER_X;
  }
  return ok ? [x, y] : null;
}

/** Direção e ponto seguro para o obstáculo; nos lados, primeiro o mais perto. */
export function chooseEscape(entity: Entity, box: Hitbox, start: Point): [string, Point] | null {
  let options = [
    ...((Object.hasOwn(PREFERRED, entity.kind) ? PREFERRED[entity.kind] : undefined) ?? ["left", "right"]),
  ];
  const sides = options.filter((d) => d === "left" || d === "right");
  if (start[0] > entity.x) sides.reverse(); // o lado em que o avião já está vem primeiro
  options = [...options.filter((d) => d !== "left" && d !== "right"), ...sides];
  for (const direction of options) {
    const point = safePoint(entity, box, start, direction);
    if (point !== null) return [direction, point];
  }
  return null;
}

/** O comando andou ao menos step na direção pedida desde baseline. */
export function movedTowards(direction: string, baseline: Point, command: Point, step: number = C.FOCUS_STEP): boolean {
  const dx = command[0] - baseline[0];
  const dy = command[1] - baseline[1];
  const moved = { up: dy, down: -dy, left: -dx, right: dx }[direction as "up" | "down" | "left" | "right"];
  return moved >= step;
}

/** Estados: null (voo normal), "pending" (seta esperando), "success" ou "miss" (legenda). */
export class FocusMoment {
  enabled: boolean;
  window: number;
  state: "pending" | "success" | "miss" | null = null;
  /** Segundos reais da seta ou da legenda. */
  remaining = 0;
  cooldown: number = C.FOCUS_FIRST_S;
  direction = "up";
  target: Entity | null = null;
  baseline: Point | null = null;
  guideFrom: Point = [0, 0];
  guideTo: Point | null = null;
  /** Ponto seguro calculado ao abrir a seta. */
  planned: Point = [0, 0];
  /** Segundos reais desde o início do desvio guiado. */
  guideTime = 0;
  successes = 0;
  misses = 0;

  constructor(mode = "normal", enabled = true) {
    this.enabled = enabled;
    this.window = (Object.hasOwn(C.FOCUS_WINDOW_S, mode) ? C.FOCUS_WINDOW_S[mode] : undefined) ?? 1.8;
  }

  // ---------------------------------------------------------- consultas
  /** Fração da velocidade normal em que o mundo anda agora. */
  get timeScale(): number {
    if (this.state === "pending") return C.FOCUS_SLOW;
    if (this.guideTo !== null && this.guideTime < C.FOCUS_GUIDE_S) return C.FOCUS_GUIDE_SLOW;
    return 1.0;
  }

  /** Parte da janela que ainda resta (1 -> 0) enquanto a seta espera. */
  get progress(): number {
    return this.state === "pending" ? this.remaining / this.window : 0.0;
  }

  get guiding(): boolean {
    return this.guideTo !== null;
  }

  get total(): number {
    return this.successes + this.misses;
  }

  /** Onde o avião deve estar agora no desvio guiado (null fora dele). */
  guidePoint(): Point | null {
    if (this.guideTo === null) return null;
    const t = smoothstep(this.guideTime / C.FOCUS_GUIDE_S);
    const [x0, y0] = this.guideFrom;
    const [x1, y1] = this.guideTo;
    return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
  }

  // ------------------------------------------------------------ quadro
  /**
   * Um quadro em tempo real. command: comando atual (-1..1); intended: aonde o avião
   * está indo (alvo do controle por posição ou projeção da velocidade).
   */
  update(run: FocusRun, realDt: number, command: Point, intended: Point): void {
    if (run.finished || run.complete || run.gameOver) {
      this.cancel();
      return;
    }
    this.cooldown = Math.max(0.0, this.cooldown - realDt);
    if (this.guideTo !== null) this.updateGuide(realDt);
    if (this.state === "pending") {
      this.remaining = Math.max(0.0, this.remaining - realDt);
      if (this.baseline !== null && movedTowards(this.direction, this.baseline, command)) {
        this.succeed(run);
      } else if (this.remaining === 0.0) {
        this.miss(run);
      }
    } else if (this.state !== null) {
      this.remaining = Math.max(0.0, this.remaining - realDt);
      if (this.remaining === 0.0) this.state = null;
    } else if (this.canOpen(run)) {
      this.findThreat(run, command, intended);
    }
  }

  canOpen(run: FocusRun): boolean {
    return (
      this.enabled &&
      this.guideTo === null &&
      !run.invincible &&
      run.invulnerableTimer === 0.0 &&
      run.shieldTimer === 0.0
    );
  }

  /** Abre o momento para o obstáculo que bateria primeiro, dentro de FOCUS_IMPACT_S. */
  findThreat(run: FocusRun, command: Point, intended: Point): void {
    const player = run.player;
    const box = player.hitbox();
    const here: Point = [player.x, player.y];
    let best: Entity | null = null;
    let soonest: number = C.FOCUS_IMPACT_S[1];
    for (const entity of FocusMoment.obstacles(run.world.entities)) {
      if (this.cooldown > 0.0 && entity.lesson === "") continue; // os obstáculos da abertura didática sempre têm o seu momento
      const contact = timeToContact(entity, run.speed);
      if (contact === null || !(C.FOCUS_IMPACT_S[0] <= contact && contact <= soonest)) continue;
      const obstacle = entityHitbox(entity);
      // só se bate onde o avião está E aonde ele está indo (a criança não reagiu)
      if (overlapsAcross(box, obstacle) && overlapsAcross(boxAt(box, intended[0], intended[1]), obstacle)) {
        best = entity;
        soonest = contact;
      }
    }
    if (best === null) return;
    const escape = chooseEscape(best, box, here);
    if (escape === null) return;
    this.direction = escape[0];
    this.guideTo = null;
    this.planned = escape[1];
    best.focused = true;
    this.target = best;
    this.baseline = command;
    this.state = "pending";
    this.remaining = this.window;
    this.cooldown = C.FOCUS_COOLDOWN_S;
    run.emit("foco", this.direction);
  }

  static obstacles(entities: Iterable<Entity>): Entity[] {
    return [...entities].filter((e) => e.spec !== null && !(e.hit || e.passed || e.dodged || e.focused));
  }

  succeed(run: FocusRun): void {
    this.successes += 1;
    this.state = "success";
    this.remaining = C.FOCUS_CAPTION_S;
    const player = run.player;
    this.guideFrom = [player.x, player.y];
    this.guideTo = this.planned;
    this.guideTime = 0.0;
    if (this.target !== null) this.target.dodged = true; // o desvio guiado garante a passagem
    run.score += C.FOCUS_POINTS;
    run.emit("foco_ok", this.direction);
  }

  miss(run: FocusRun): void {
    this.misses += 1;
    this.state = "miss";
    this.remaining = C.FOCUS_CAPTION_S;
    this.target = null;
    run.emit("foco_quase", this.direction);
  }

  /** Desvio guiado e espera no ponto seguro até o obstáculo passar. */
  updateGuide(realDt: number): void {
    this.guideTime += realDt;
    const target = this.target;
    const passed = target === null || target.z < C.PLAYER_Z - 40.0;
    if (this.guideTime >= C.FOCUS_GUIDE_S && (passed || this.guideTime >= C.FOCUS_GUIDE_S + C.FOCUS_GUIDE_HOLD_S)) {
      this.guideTo = null;
      this.target = null;
    }
  }

  cancel(): void {
    this.state = null;
    this.guideTo = null;
    this.target = null;
  }
}

/** Aonde o avião vai: o alvo do controle por posição ou a projeção da velocidade atual. */
export function intendedPoint(player: Player, target: Point | null): Point {
  if (target !== null) return target;
  const lead = C.FOCUS_IMPACT_S[1];
  return [
    clamp(player.x + player.vx * lead, -C.MAX_PLAYER_X, C.MAX_PLAYER_X),
    clamp(player.y + player.vy * lead, C.MIN_ALTITUDE, C.MAX_ALTITUDE),
  ];
}
