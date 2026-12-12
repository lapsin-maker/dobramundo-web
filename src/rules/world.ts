/**
 * Pista, trechos e objetos de uma fase.
 *
 * A pista é uma fila de trechos de SEGMENT_LENGTH unidades que andam em direção
 * ao avião; quando um trecho passa pela câmera, ele volta para o fim da fila e
 * recebe novos objetos. A transformação da cidade chega DO HORIZONTE PARA O AVIÃO:
 * a partir de cada limiar, uma parcela crescente dos trechos que entram lá longe
 * (na neblina) já vem no estágio novo, e a peça antiga afunda enquanto a nova
 * cresce. Assim o cenário muda aos poucos, sem "brotar" na frente do jogador.
 */

import { OBSTACLE_KINDS, POWERUP_KINDS, WASTE_KEYS, planeStats } from "../content";
import type { Biome, ObstacleKind, ObstacleSpec } from "../content";
import * as C from "./config";
import { ChallengeTheme, challengeThemeFor } from "./challenges";
import { Entity } from "./entities";
import { createRng, secureSeed } from "./rng";
import type { Rng } from "./rng";
import { clamp, smoothstep } from "./util";

export const GOLDEN = 0.6180339887498949; // ordem espalhada em que os trechos viram verdes
export const PLASTIC = 0.7548776662466927; // outra sequência para o estágio solarpunk

/**
 * Semente de 32 bits vinda do sistema (equivale a random.Random() sem semente).
 * É o único ponto das regras que usa entropia do ambiente; o resto é determinístico.
 */
export { secureSeed };

// Contrato do gerador: uma rota de referência deve existir no modelo discreto,
// partindo do avião centrado, com 0,35 s de reação + 0,15 s de reversão e só
// 75% da velocidade máxima comum. O limite é o menor deslocamento possível entre
// (a) d'=min(v,r*(D-d)), calibrado para o dt máximo de Player.steerTo, e (b) a
// aceleração exponencial do comando de velocidade. Obstáculos sobrepostos mantêm
// o mesmo ponto seguro durante toda a janela de colisão.
// Isso protege contra sequências geométricas ruins, não garante alcançabilidade
// física para toda pessoa/controle.
export const ROUTE_REACTION_MARGIN_S = 0.35;
export const ROUTE_REVERSAL_MARGIN_S = 0.15;
export const ROUTE_CONTROL_FACTOR = 0.75;
export const ROUTE_X_STEP = 10.0;
export const ROUTE_Y_STEP = 11.0;
export const ROUTE_Z_HALF = 16.0 + 27.0;
export const ROUTE_POSITION_RESPONSE = (1.0 - Math.exp(-C.POSITION_RESPONSE * C.MAX_DT)) / C.MAX_DT;

/** Posição (x, altura) de um ponto da rota. */
export type RoutePoint = readonly [number, number];

/** bisect_left do Python: primeiro índice com grid[i] >= value. */
function bisectLeft(grid: readonly number[], value: number): number {
  let lo = 0;
  let hi = grid.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((grid[mid] as number) < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** bisect_right do Python: primeiro índice com grid[i] > value. */
function bisectRight(grid: readonly number[], value: number): number {
  let lo = 0;
  let hi = grid.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (value < (grid[mid] as number)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

function routeGrid(): [number[], number[]] {
  const xs: number[] = [];
  for (let v = Math.trunc(-C.MAX_PLAYER_X); v < Math.trunc(C.MAX_PLAYER_X) + 1; v += Math.trunc(ROUTE_X_STEP)) {
    xs.push(v);
  }
  if (xs[xs.length - 1] !== C.MAX_PLAYER_X) xs.push(C.MAX_PLAYER_X);
  const ys: number[] = [];
  for (let v = Math.trunc(C.MIN_ALTITUDE); v < Math.trunc(C.MAX_ALTITUDE) + 1; v += Math.trunc(ROUTE_Y_STEP)) {
    ys.push(v);
  }
  ys.push(C.START_ALTITUDE, C.REST_ALTITUDE, C.MAX_ALTITUDE);
  const sorted = (values: number[]): number[] => [...new Set(values)].sort((a, b) => a - b);
  return [sorted(xs), sorted(ys)];
}

const [ROUTE_XS, ROUTE_YS] = routeGrid();
const ROUTE_Y_COUNT = ROUTE_YS.length;

/**
 * Um bit por célula (x * alturas + y). Estas máscaras repetem uma coluna de
 * alturas em intervalos de x; multiplicá-las pela máscara y forma o retângulo.
 */
const ROUTE_X_MASKS: readonly (readonly bigint[])[] = (() => {
  const yCount = BigInt(ROUTE_Y_COUNT);
  const column = (1n << yCount) - 1n;
  const masks: bigint[][] = [];
  for (let start = 0; start <= ROUTE_XS.length; start++) {
    const row: bigint[] = [];
    for (let end = 0; end <= ROUTE_XS.length; end++) {
      row.push(end > start ? (((1n << (yCount * BigInt(end - start))) - 1n) / column) << (yCount * BigInt(start)) : 0n);
    }
    masks.push(row);
  }
  return masks;
})();

/** Célula discreta (xi, yi) como inteiro: xi * alturas + yi. */
function cellKey(xi: number, yi: number): number {
  return xi * ROUTE_Y_COUNT + yi;
}

export function axisReachLimit(
  start: number,
  direction: number,
  elapsed: number,
  speed: number,
  minimum: number,
  maximum: number,
  positionResponse: number,
  velocityResponse: number,
): number {
  if (Math.abs(direction) < 1e-9 || elapsed <= 0.0) return 0.0;
  const targetLimit = direction > 0.0 ? maximum : minimum;
  const targetDistance = Math.abs(targetLimit - start);
  const saturationTime = Math.max(0.0, (targetDistance - speed / positionResponse) / speed);
  let distance: number;
  if (elapsed <= saturationTime) {
    distance = speed * elapsed;
  } else {
    distance =
      targetDistance -
      Math.min(targetDistance, speed / positionResponse) * Math.exp(-positionResponse * (elapsed - saturationTime));
  }
  const velocityDistance = speed * (elapsed - (1.0 - Math.exp(-velocityResponse * elapsed)) / velocityResponse);
  return Math.min(distance, velocityDistance);
}

function axisReachable(
  start: number,
  end: number,
  elapsed: number,
  speed: number,
  minimum: number,
  maximum: number,
  positionResponse: number,
  velocityResponse: number,
): boolean {
  if (Math.abs(end - start) < 1e-9) return true;
  const direction = end > start ? 1.0 : -1.0;
  return (
    Math.abs(end - start) <=
    axisReachLimit(start, direction, elapsed, speed, minimum, maximum, positionResponse, velocityResponse) + 1e-9
  );
}

type ThreatGroup = [number, number, Entity[]];

/** Agrupa janelas de colisão sobrepostas sem reordenar a pista por outro critério. */
function routeThreatGroups(entities: readonly Entity[]): ThreatGroup[] {
  const threats = entities.filter(
    (e) => e.spec !== null && !e.collected && !e.hit && e.z - C.PLAYER_Z >= -ROUTE_Z_HALF,
  );
  const intervals: ThreatGroup[] = threats.map((e): ThreatGroup => {
    return [e.z - C.PLAYER_Z - ROUTE_Z_HALF, e.z - C.PLAYER_Z + ROUTE_Z_HALF, [e]];
  });
  // sort estável, como o sorted() do Python (chave: início, fim)
  intervals.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const groups: ThreatGroup[] = [];
  for (const [start, end, [entity]] of intervals) {
    const last = groups[groups.length - 1];
    if (last !== undefined && start <= last[1]) {
      last[2].push(entity as Entity);
      last[1] = Math.max(last[1], end);
    } else {
      groups.push([start, end, [entity as Entity]]);
    }
  }
  return groups;
}

/** A caixa expandida do avião em (x, y) intercepta algum membro do grupo? */
function blockedAt(members: readonly Entity[], x: number, y: number, halfW: number, halfH: number): boolean {
  return members.some((entity) => {
    const spec = entity.spec as ObstacleSpec;
    return Math.abs(x - entity.x) <= spec.width * 0.5 + halfW && y + halfH >= spec.yMin && y - halfH <= spec.yMax;
  });
}

/** Células discretas cuja hitbox expandida não intercepta nenhum membro do grupo. */
function freeRouteCells(members: readonly Entity[], halfW: number, halfH: number): Set<number> {
  const safe = new Set<number>();
  ROUTE_XS.forEach((x, xi) => {
    ROUTE_YS.forEach((y, yi) => {
      if (!blockedAt(members, x, y, halfW, halfH)) safe.add(cellKey(xi, yi));
    });
  });
  return safe;
}

/** Os dois eixos devem caber no mesmo intervalo, com seus limites físicos. */
function pointReachable(
  start: RoutePoint,
  end: RoutePoint,
  elapsed: number,
  speed: RoutePoint,
  positionResponse: number,
  velocityResponse: number,
): boolean {
  return (
    axisReachable(
      start[0],
      end[0],
      elapsed,
      speed[0],
      -C.MAX_PLAYER_X,
      C.MAX_PLAYER_X,
      positionResponse,
      velocityResponse,
    ) &&
    axisReachable(
      start[1],
      end[1],
      elapsed,
      speed[1],
      C.MIN_ALTITUDE,
      C.MAX_ALTITUDE,
      positionResponse,
      velocityResponse,
    )
  );
}

/**
 * Planeja uma rota de referência por grupos de obstáculos no eixo x/altura.
 *
 * Cada obstáculo bloqueia a caixa real expandida pela hitbox comum do avião.
 * Grupos com janelas de colisão sobrepostas são resolvidos juntos; entre grupos,
 * o movimento usa o controlador de posição exponencial, 75% da velocidade
 * comum e margens explícitas de reação/reversão. A rota retorna um ponto seguro por
 * grupo ou null. É um filtro geométrico determinístico, não uma simulação de
 * câmera, input, latência, dinâmica contínua ou habilidade individual.
 */
export function findReachableRoute(entities: readonly Entity[], mode: string): RoutePoint[] | null {
  const stats = planeStats({});
  const halfW = C.PLANE_WIDTH * 0.42 * stats.hitbox;
  const halfH = C.PLANE_HEIGHT * 0.5 * stats.hitbox;
  const groups = routeThreatGroups(entities);
  if (groups.length === 0) return [];

  const factor = mode === "normal" ? C.NORMAL_SPEED_FACTOR : 1.0;
  const worstCaseSpeed = (C.BASE_SPEED + 100.0 * C.RESTORATION_SPEED_GAIN + C.DIFFICULTY_SPEED_GAIN) * factor;
  const moveX = C.MAX_LATERAL_SPEED * stats.maxSpeed * ROUTE_CONTROL_FACTOR;
  const moveY = C.MAX_VERTICAL_SPEED * stats.maxSpeed * ROUTE_CONTROL_FACTOR;
  const positionResponse = ROUTE_POSITION_RESPONSE * stats.response;
  const velocityResponse = C.FLIGHT_RESPONSE * stats.response;
  const movementMargin = ROUTE_REACTION_MARGIN_S + ROUTE_REVERSAL_MARGIN_S;

  const parents: Map<number, number | null>[] = [];
  let previous = new Set<number>();
  let previousEnd = 0.0;
  for (const [index, [start, end, members]] of groups.entries()) {
    const safe = freeRouteCells(members, halfW, halfH);
    if (safe.size === 0) return null;
    const current = new Map<number, number | null>();
    if (index === 0) {
      const available = Math.max(0.0, start / worstCaseSpeed - movementMargin);
      ROUTE_XS.forEach((x, xi) => {
        ROUTE_YS.forEach((y, yi) => {
          const key = cellKey(xi, yi);
          if (
            safe.has(key) &&
            pointReachable(
              [0.0, C.START_ALTITUDE],
              [x, y],
              available,
              [moveX, moveY],
              positionResponse,
              velocityResponse,
            )
          ) {
            current.set(key, null);
          }
        });
      });
    } else {
      const available = Math.max(0.0, (start - previousEnd) / worstCaseSpeed - movementMargin);
      for (const prev of previous) {
        if (current.size === safe.size) break; // todas as células já têm um predecessor válido
        const px = Math.floor(prev / ROUTE_Y_COUNT);
        const py = prev % ROUTE_Y_COUNT;
        const pxv = ROUTE_XS[px] as number;
        const pyv = ROUTE_YS[py] as number;
        const x0 = bisectLeft(ROUTE_XS, pxv - moveX * available);
        const x1 = bisectRight(ROUTE_XS, pxv + moveX * available);
        const y0 = bisectLeft(ROUTE_YS, pyv - moveY * available);
        const y1 = bisectRight(ROUTE_YS, pyv + moveY * available);
        for (let xi = x0; xi < x1; xi++) {
          for (let yi = y0; yi < y1; yi++) {
            const key = cellKey(xi, yi);
            if (
              !current.has(key) &&
              safe.has(key) &&
              pointReachable(
                [pxv, pyv],
                [ROUTE_XS[xi] as number, ROUTE_YS[yi] as number],
                available,
                [moveX, moveY],
                positionResponse,
                velocityResponse,
              )
            ) {
              current.set(key, prev);
            }
          }
        }
      }
    }
    if (current.size === 0) return null;
    parents.push(current);
    previous = new Set(current.keys());
    previousEnd = end;
  }

  let cell = previous.values().next().value as number;
  const route: RoutePoint[] = [];
  for (let i = parents.length - 1; i >= 0; i--) {
    route.push([ROUTE_XS[Math.floor(cell / ROUTE_Y_COUNT)] as number, ROUTE_YS[cell % ROUTE_Y_COUNT] as number]);
    const parent = (parents[i] as Map<number, number | null>).get(cell);
    if (parent !== null && parent !== undefined) cell = parent;
  }
  route.reverse();
  return route;
}

interface RouteGroup {
  start: number;
  end: number;
  members: Entity[];
  beforeFrontier: Set<number>;
  beforeEnd: number;
  frontier: Set<number>;
}

/** Mantém o corredor de uma sequência em append; não recomeça do centro no voo. */
export class RoutePlanner {
  mode: string;
  factor: number;
  speed: number;
  stats = planeStats({});
  moveX: number;
  moveY: number;
  response: number;
  velocityResponse: number;
  margin: number;
  basePlayerGlobal: number = C.PLAYER_Z;
  frontier = new Set<number>();
  end = 0.0;
  lastGroup: RouteGroup | null = null;

  constructor(mode: string) {
    this.mode = mode;
    this.factor = mode === "normal" ? C.NORMAL_SPEED_FACTOR : 1.0;
    this.speed = (C.BASE_SPEED + 100.0 * C.RESTORATION_SPEED_GAIN + C.DIFFICULTY_SPEED_GAIN) * this.factor;
    this.moveX = C.MAX_LATERAL_SPEED * this.stats.maxSpeed * ROUTE_CONTROL_FACTOR;
    this.moveY = C.MAX_VERTICAL_SPEED * this.stats.maxSpeed * ROUTE_CONTROL_FACTOR;
    this.response = ROUTE_POSITION_RESPONSE * this.stats.response;
    this.velocityResponse = C.FLIGHT_RESPONSE * this.stats.response;
    this.margin = ROUTE_REACTION_MARGIN_S + ROUTE_REVERSAL_MARGIN_S;
    this.reset();
  }

  reset(basePlayerGlobal: number = C.PLAYER_Z): void {
    this.basePlayerGlobal = basePlayerGlobal;
    const centerX = bisectLeft(ROUTE_XS, 0.0);
    const startY = bisectLeft(ROUTE_YS, C.START_ALTITUDE);
    this.frontier = new Set([cellKey(centerX, startY)]);
    this.end = 0.0;
    this.lastGroup = null;
  }

  private safeCells(members: readonly Entity[]): Set<number> {
    const halfW = C.PLANE_WIDTH * 0.42 * this.stats.hitbox;
    const halfH = C.PLANE_HEIGHT * 0.5 * this.stats.hitbox;
    return freeRouteCells(members, halfW, halfH);
  }

  private extend(
    start: number,
    end: number,
    members: Entity[],
    beforeFrontier: ReadonlySet<number>,
    beforeEnd: number,
  ): RouteGroup | null {
    const safe = this.safeCells(members);
    if (safe.size === 0) return null;
    const available = Math.max(0.0, (start - beforeEnd) / this.speed - this.margin);
    const axisMasks: bigint[][] = [];
    for (const [grid, speed, minimum, maximum, horizontal] of [
      [ROUTE_XS, this.moveX, -C.MAX_PLAYER_X, C.MAX_PLAYER_X, true],
      [ROUTE_YS, this.moveY, C.MIN_ALTITUDE, C.MAX_ALTITUDE, false],
    ] as const) {
      const masks: bigint[] = [];
      for (const value of grid) {
        const lower = axisReachLimit(
          value,
          -1.0,
          available,
          speed,
          minimum,
          maximum,
          this.response,
          this.velocityResponse,
        );
        const upper = axisReachLimit(
          value,
          1.0,
          available,
          speed,
          minimum,
          maximum,
          this.response,
          this.velocityResponse,
        );
        const lo = bisectLeft(grid, value - lower - 1e-9);
        const hi = bisectRight(grid, value + upper + 1e-9);
        masks.push(
          horizontal
            ? ((ROUTE_X_MASKS[lo] as readonly bigint[])[hi] as bigint)
            : ((1n << BigInt(hi - lo)) - 1n) << BigInt(lo),
        );
      }
      axisMasks.push(masks);
    }
    let safeMask = 0n;
    for (const key of safe) safeMask |= 1n << BigInt(key);
    const xMasks = axisMasks[0] as bigint[];
    const yMasks = axisMasks[1] as bigint[];
    let reachable = 0n;
    for (const key of beforeFrontier) {
      const px = Math.floor(key / ROUTE_Y_COUNT);
      const py = key % ROUTE_Y_COUNT;
      // Y tem menos de 2**ny: a multiplicação replica bits em blocos
      // disjuntos, sem carry entre colunas nem novas células.
      reachable |= (xMasks[px] as bigint) * (yMasks[py] as bigint);
      if ((reachable & safeMask) === safeMask) break;
    }
    const remaining = reachable & safeMask;
    if (remaining === 0n) return null;
    // bits acesos em ordem crescente (como o laço de menor bit do Python)
    const text = remaining.toString(2);
    const current = new Set<number>();
    for (let i = 0; i < text.length; i++) {
      if (text[text.length - 1 - i] === "1") current.add(i);
    }
    return { start, end, members, beforeFrontier: new Set(beforeFrontier), beforeEnd, frontier: current };
  }

  /** Acrescenta um perigo futuro sem descartar o corredor já validado. */
  tryAdd(entity: Entity, entityGlobalZ: number): boolean {
    if (entity.spec === null || entity.collected || entity.hit) return true;
    const start = entityGlobalZ - this.basePlayerGlobal - ROUTE_Z_HALF;
    const end = entityGlobalZ - this.basePlayerGlobal + ROUTE_Z_HALF;
    if (end < 0.0) return true;

    const last = this.lastGroup;
    if (last !== null && start < last.start) return false; // preserva a ordem planejada; não reancora num estado inventado
    let group: RouteGroup | null;
    if (last !== null && start <= last.end) {
      group = this.extend(
        last.start,
        Math.max(last.end, end),
        [...last.members, entity],
        last.beforeFrontier,
        last.beforeEnd,
      );
    } else {
      group = this.extend(start, end, [entity], this.frontier, this.end);
    }
    if (group === null) return false;
    this.lastGroup = group;
    this.frontier = new Set(group.frontier);
    this.end = group.end;
    return true;
  }
}

export interface WorldOptions {
  /** Abertura didática: uma coisa por vez antes do sorteio. */
  intro?: boolean;
  /** Transformação inicial (padrão START_RESTORATION). */
  restoration?: number | null;
  challengeSeed?: number | null;
  spawnEnabled?: boolean;
}

/** Estado da pista: trechos, transformação e objetos. */
export class World {
  biome: Biome;
  mode: string;
  intro: boolean;
  spawnEnabled: boolean;
  challengeTheme: ChallengeTheme | null;
  rng: Rng;
  routePlanner: RoutePlanner;
  restoration: number = C.START_RESTORATION; // transformação real (jogabilidade)
  visual: number = C.START_RESTORATION; // transformação desenhada (alcança a real aos poucos)
  /** Cache de `greenShare`/`solarShare` pelo `visual` em que foram calculados. */
  private greenVisual = Number.NaN;
  private greenValue = 0.0;
  private solarVisual = Number.NaN;
  private solarValue = 0.0;
  /** Tupla de rascunho de `visualStagePair`. */
  private readonly stagePair: [Biome["stages"][number], Biome["stages"][number], number];
  spawnRestoration: number = C.START_RESTORATION; // avanço de voo ganho; não inclui recuperação passiva
  segments: number[] = [];
  segmentBase = 0;
  entities: Entity[] = [];
  greenSince = new Map<number, number>();
  solarSince = new Map<number, number>();
  distance = 0.0;
  elapsed = 0.0;
  wasteCounter = 0;
  wasteRoll = 0;
  routeObstaclesRequested = 0;
  routeObstaclesKept = 0;
  routeObstaclesAdjusted = 0;
  routeObstaclesSkipped = 0;
  routeTutorialFailures = 0;
  obstacleCounters: Record<string, number> = {};
  introWasteFrom = 0.0;
  introUntil = 0.0;
  pendingLessons: [string, number][] = [];
  firstWasteTaught = true;

  constructor(biome: Biome, mode = "normal", rng: Rng | null = null, options: WorldOptions = {}) {
    this.biome = biome;
    const first = biome.stages[0] as Biome["stages"][number];
    this.stagePair = [first, first, 0.0];
    this.mode = mode;
    this.intro = options.intro ?? false;
    this.spawnEnabled = options.spawnEnabled ?? true;
    this.challengeTheme = challengeThemeFor(biome.key, options.challengeSeed ?? null);
    this.rng = rng ?? createRng(secureSeed());
    this.routePlanner = new RoutePlanner(mode);
    this.reset(options.restoration ?? C.START_RESTORATION);
  }

  // ------------------------------------------------------------ início
  reset(restoration: number = C.START_RESTORATION): void {
    this.distance = 0.0;
    this.elapsed = 0.0;
    this.routePlanner.reset(this.distance + C.PLAYER_Z);
    this.segments = [];
    for (let z = C.SEGMENT_LENGTH; z < C.TRACK_LENGTH + 1; z += C.SEGMENT_LENGTH) this.segments.push(z);
    this.segmentBase = 0; // índice absoluto de segments[0] na pista
    this.entities = [];
    this.wasteCounter = 0;
    this.wasteRoll = 0;
    this.routeObstaclesRequested = 0;
    this.routeObstaclesKept = 0;
    this.routeObstaclesAdjusted = 0;
    this.routeObstaclesSkipped = 0;
    this.routeTutorialFailures = 0;
    this.obstacleCounters = {};
    for (const s of ["industrial", "solar"]) for (const k of OBSTACLE_KINDS) this.obstacleCounters[`${s}:${k}`] = 0;
    this.greenSince = new Map();
    this.solarSince = new Map();
    this.setRestoration(restoration);
    this.planIntro();
    let z = 520.0;
    if (this.spawnEnabled) {
      while (z <= C.TRACK_LENGTH) {
        this.spawnPattern(z);
        z += this.rng.choice([100.0, 120.0, 140.0]);
      }
    }
    if (this.intro && this.spawnEnabled) this.spawnLessons();
  }

  /** Atribuição direta (início, testes): o cenário fica no estado final na hora. */
  setRestoration(value: number): void {
    this.restoration = clamp(value, 0.0, 100.0);
    this.spawnRestoration = this.restoration;
    this.visual = this.restoration;
    this.greenSince = new Map();
    this.solarSince = new Map();
    for (let i = 0; i < this.segments.length; i++) {
      const seg = this.segmentBase + i;
      if (World.greenRank(seg) < this.greenShare()) this.greenSince.set(seg, -1e12);
      if (World.solarRank(seg) < this.solarShare()) this.solarSince.set(seg, -1e12);
    }
  }

  // ------------------------------------------------------- transformação
  addRestoration(amount: number, earned = true): void {
    this.restoration = clamp(this.restoration + amount, 0.0, 100.0);
    if (earned) this.spawnRestoration = clamp(this.spawnRestoration + amount, 0.0, 100.0);
  }

  /** Estágio da jogabilidade (0, 1 ou 2), pela transformação real. */
  get stage(): number {
    return Math.min(2, Math.floor((this.restoration + 1e-6) / C.ERA_SPAN));
  }

  /**
   * (estágio de origem, estágio de destino, mistura 0..1) pela transformação visual. Devolve sempre a
   * mesma tupla de rascunho: leia na hora e não guarde.
   */
  visualStagePair(): [Biome["stages"][number], Biome["stages"][number], number] {
    const stages = this.biome.stages;
    const value = this.visual;
    const pair = this.stagePair;
    for (let i = 0; i < stages.length - 1; i++) {
      const low = i * C.ERA_SPAN;
      const high = (i + 1) * C.ERA_SPAN;
      if (low <= value && value < high) {
        pair[0] = stages[i] as Biome["stages"][number];
        pair[1] = stages[i + 1] as Biome["stages"][number];
        pair[2] = (value - low) / C.ERA_SPAN;
        return pair;
      }
    }
    const last = stages[stages.length - 1] as Biome["stages"][number];
    pair[0] = last;
    pair[1] = last;
    pair[2] = 1.0;
    return pair;
  }

  /** O cenário (cores, céu, frentes) alcança a transformação real aos poucos. */
  easeVisual(dt: number): void {
    const k = 1.0 - Math.exp(-dt / C.VISUAL_RESTORATION_TIME);
    this.visual += (this.restoration - this.visual) * k;
    if (Math.abs(this.restoration - this.visual) < 0.01) this.visual = this.restoration;
  }

  static greenRank(seg: number): number {
    return (seg * GOLDEN) % 1.0;
  }

  static solarRank(seg: number): number {
    return (seg * PLASTIC + 0.31) % 1.0;
  }

  /** Memorizado pelo valor de `visual` (campo público, também escrito fora daqui). */
  greenShare(): number {
    const visual = this.visual;
    if (visual !== this.greenVisual) {
      this.greenVisual = visual;
      this.greenValue =
        visual < C.GRASS_START_RESTORATION
          ? 0.0
          : smoothstep((visual - C.GRASS_START_RESTORATION) / C.GREEN_SWEEP_RESTORATION);
    }
    return this.greenValue;
  }

  /** Memorizado pelo valor de `visual`, como `greenShare`. */
  solarShare(): number {
    const visual = this.visual;
    if (visual !== this.solarVisual) {
      this.solarVisual = visual;
      this.solarValue =
        visual < C.SOLAR_START_RESTORATION
          ? 0.0
          : smoothstep((visual - C.SOLAR_START_RESTORATION) / C.SOLAR_SWEEP_RESTORATION);
    }
    return this.solarValue;
  }

  /** Share de ameaças solares baseado apenas no progresso ganho em jogo. */
  spawnSolarShare(): number {
    if (this.spawnRestoration < C.SOLAR_START_RESTORATION) return 0.0;
    return smoothstep((this.spawnRestoration - C.SOLAR_START_RESTORATION) / C.SOLAR_SWEEP_RESTORATION);
  }

  private sweep(since: Map<number, number>, rank: (seg: number) => number, share: number): void {
    const base = this.segmentBase;
    for (const seg of since.keys()) if (seg < base) since.delete(seg);
    if (share <= 0.0) return;
    const segments = this.segments;
    for (let i = 0; i < segments.length; i++) {
      const seg = base + i;
      if ((segments[i] as number) >= C.GREEN_CONVERT_Z && !since.has(seg) && rank(seg) < share) {
        since.set(seg, this.distance);
      }
    }
  }

  /** 0 = indústria, 1 = flora crescida; cresce enquanto o trecho vem chegando. */
  segmentGreen(seg: number): number {
    const since = this.greenSince.get(seg);
    if (since === undefined) return 0.0;
    return smoothstep((this.distance - since) / C.GREEN_GROW_DISTANCE);
  }

  /** 0 = estágio anterior, 1 = peça solarpunk crescida. */
  segmentSolar(seg: number): number {
    const since = this.solarSince.get(seg);
    if (since === undefined) return 0.0;
    return smoothstep((this.distance - since) / C.SOLAR_GROW_DISTANCE);
  }

  segmentIndex(z: number): number | null {
    const first = this.segments[0];
    if (first === undefined) return null;
    const i = Math.floor((z - first) / C.SEGMENT_LENGTH);
    return i >= 0 && i < this.segments.length ? i : null;
  }

  segmentAt(z: number): number | null {
    const i = this.segmentIndex(z);
    return i === null ? null : this.segmentBase + i;
  }

  solarAt(z: number): boolean {
    const seg = this.segmentAt(z);
    return seg !== null && this.segmentSolar(seg) > 0.0;
  }

  /** Objeto novo em z: usa os obstáculos solarpunk se o trecho dele chega no estágio 3. */
  spawnIsSolar(z: number): boolean {
    let seg = this.segmentAt(z);
    if (seg === null) seg = this.segmentBase + this.segments.length;
    return World.solarRank(seg) < this.spawnSolarShare();
  }

  /** Por trecho: (chão verde, estágio solarpunk), calculados uma vez por quadro. */
  stageFlags(): [boolean[] | null, boolean[] | null] {
    const flags = (since: Map<number, number>, fn: (seg: number) => number): boolean[] | null =>
      since.size > 0 ? this.segments.map((_, i) => fn.call(this, this.segmentBase + i) > 0.0) : null;
    return [flags(this.greenSince, this.segmentGreen), flags(this.solarSince, this.segmentSolar)];
  }

  // ------------------------------------------------- abertura didática
  /** Converte os tempos da abertura em posições absolutas da pista (velocidade inicial). */
  planIntro(): void {
    const factor = this.mode === "normal" ? C.NORMAL_SPEED_FACTOR : 1.0;
    const speed = (C.BASE_SPEED + this.restoration * C.RESTORATION_SPEED_GAIN) * factor;
    const at = (seconds: number): number => C.PLAYER_Z + seconds * speed;

    this.introWasteFrom = this.intro ? at(C.INTRO_FIRST_WASTE_S) : 0.0;
    this.introUntil = this.intro ? at(C.INTRO_END_S) : 0.0;
    this.pendingLessons = this.intro
      ? C.INTRO_LESSONS.map(([kind, seconds]): [string, number] => [kind, at(seconds)])
      : [];
    this.firstWasteTaught = !this.intro;
  }

  inIntro(z: number): boolean {
    return this.distance + z < this.introUntil;
  }

  /** Põe na pista cada obstáculo da abertura quando a posição dele entra no alcance. */
  spawnLessons(): void {
    while (
      this.pendingLessons.length > 0 &&
      (this.pendingLessons[0] as [string, number])[1] - this.distance <= C.TRACK_LENGTH
    ) {
      const [kind, position] = this.pendingLessons.shift() as [string, number];
      const z = position - this.distance;
      const solar = this.spawnIsSolar(z);
      const spec = this.nextObstacle(kind, solar);
      const obstacle = new Entity(z, 0, kind, 0.0, spec.sprite, spec, solar);
      obstacle.lesson = kind;
      if (!this.routePlanner.tryAdd(obstacle, position)) this.routeTutorialFailures += 1;
      this.entities.push(obstacle);
      // um resíduo no caminho certo mostra a resposta: por cima, por baixo ou ao lado
      // (o sorteio do lado acontece sempre, como no argumento padrão de dict.get do Python)
      const side = this.rng.choice([-1, 1]);
      let lane = side;
      let height: number = C.TRASH_HEIGHTS[1];
      if (kind === "low") [lane, height] = [0, C.TRASH_HEIGHTS[2]];
      else if (kind === "gate") [lane, height] = [0, C.TRASH_HEIGHTS[0]];
      this.entities.push(new Entity(z, lane, "waste", height, this.nextWaste()));
    }
  }

  /** Trecho da abertura: só resíduos, longe do caminho dos obstáculos apresentados. */
  introPattern(z: number): void {
    const position = this.distance + z;
    if (position < this.introWasteFrom) return;
    const lane = this.rng.choice([-1, 1]); // a faixa do meio fica para as lições
    if (this.wasteAllowed() || !this.firstWasteTaught) {
      const entity = new Entity(z, lane, "waste", C.TRASH_HEIGHTS[1], this.nextWaste());
      if (!this.firstWasteTaught) {
        entity.lesson = "waste";
        this.firstWasteTaught = true;
      }
      this.entities.push(entity);
    }
  }

  // -------------------------------------------------------------- spawn
  get difficulty(): number {
    return clamp(this.elapsed / C.DIFFICULTY_RAMP_S, 0.0, 1.0);
  }

  /** Normal: só 1 de cada NORMAL_TRASH_EVERY resíduos sorteados aparece. */
  wasteAllowed(): boolean {
    if (this.mode !== "normal") return true;
    this.wasteRoll += 1;
    return (this.wasteRoll - 1) % C.NORMAL_TRASH_EVERY === 0;
  }

  /** Os quatro tipos se alternam em ordem fixa: recursos equilibrados. */
  nextWaste(): string {
    const kind = WASTE_KEYS[this.wasteCounter % WASTE_KEYS.length] as string;
    this.wasteCounter += 1;
    return kind;
  }

  private obstacleOptions(kind: string, solar: boolean): readonly ObstacleSpec[] {
    const table = solar ? this.biome.solarObstacles : this.biome.industrialObstacles;
    return table[kind as ObstacleKind];
  }

  /** Modelos de cada tipo aparecem sempre na mesma ordem (não sorteados). */
  nextObstacle(kind: string, solar: boolean): ObstacleSpec {
    const options = this.obstacleOptions(kind, solar);
    const key = `${solar ? "solar" : "industrial"}:${kind}`;
    const spec = options[(this.obstacleCounters[key] ?? 0) % options.length] as ObstacleSpec;
    this.obstacleCounters[key] = (this.obstacleCounters[key] ?? 0) + 1;
    return spec;
  }

  /** Mantém desafio e procura variante com rota segura no modelo de referência. */
  addReachableObstacle(z: number, preferredLane: number, preferredKind: string, solar: boolean): boolean {
    this.routeObstaclesRequested += 1;
    const alternateLanes = [-1, 0, 1].filter((lane) => lane !== preferredLane);
    this.rng.shuffle(alternateLanes);
    const lanes = [preferredLane, ...alternateLanes];
    const alternateKinds: string[] = OBSTACLE_KINDS.filter((kind) => kind !== preferredKind);
    this.rng.shuffle(alternateKinds);
    const kinds = [preferredKind, ...alternateKinds];
    for (const kind of kinds) {
      const options = this.obstacleOptions(kind, solar);
      const counterKey = `${solar ? "solar" : "industrial"}:${kind}`;
      const spec = options[(this.obstacleCounters[counterKey] ?? 0) % options.length] as ObstacleSpec;
      for (const lane of lanes) {
        const candidate = new Entity(z, lane, kind, 0.0, spec.sprite, spec, solar);
        if (!this.routePlanner.tryAdd(candidate, this.distance + z)) continue;
        this.entities.push(candidate);
        this.obstacleCounters[counterKey] = (this.obstacleCounters[counterKey] ?? 0) + 1;
        this.routeObstaclesKept += 1;
        if (lane !== preferredLane || kind !== preferredKind) this.routeObstaclesAdjusted += 1;
        return true;
      }
    }
    this.routeObstaclesSkipped += 1;
    return false;
  }

  spawnPattern(z: number): void {
    if (!this.spawnEnabled) return;
    if (this.inIntro(z)) {
      this.introPattern(z);
      return;
    }
    const rng = this.rng;
    const lanes = [-1, 0, 1];
    const wasteLane = rng.choice(lanes);
    const wasteY = rng.choice(C.TRASH_HEIGHTS);
    if (this.wasteAllowed()) this.entities.push(new Entity(z, wasteLane, "waste", wasteY, this.nextWaste()));
    const available = lanes.filter((lane) => lane !== wasteLane);
    if (rng.random() < 0.45) {
      const lane2 = rng.choice(available);
      const y2 = rng.choice(C.TRASH_HEIGHTS);
      if (this.wasteAllowed()) this.entities.push(new Entity(z + 45.0, lane2, "waste", y2, this.nextWaste()));
    }
    if (rng.random() < 0.35 + this.difficulty * 0.3) {
      const kind = this.chooseObstacleKind(rng.random());
      const solar = this.spawnIsSolar(z);
      this.addReachableObstacle(z, rng.choice(available), kind, solar);
    }
    if (rng.random() < 0.13) {
      const kind = rng.choice(POWERUP_KINDS);
      this.entities.push(new Entity(z + 30.0, rng.choice(lanes), kind, rng.choice(C.TRASH_HEIGHTS)));
    }
  }

  /** Desafios regionais inclinam a sequência sem remover variedades nem planner. */
  chooseObstacleKind(roll: number): string {
    if (this.challengeTheme === null) return roll < 0.45 ? "low" : roll < 0.75 ? "gate" : "tower";
    const preferred = this.challengeTheme.preferredObstacle;
    const alternatives: string[] = OBSTACLE_KINDS.filter((kind) => kind !== preferred);
    if (roll < 0.55) return preferred;
    return (roll < 0.55 + 0.225 ? alternatives[0] : alternatives[1]) as string;
  }

  // -------------------------------------------------------------- avanço
  /** Move a pista dz unidades em direção ao avião e recicla os trechos que passaram. */
  advance(dt: number, dz: number): void {
    this.elapsed += dt;
    this.distance += dz;
    this.easeVisual(dt);
    this.sweep(this.greenSince, World.greenRank, this.greenShare());
    this.sweep(this.solarSince, World.solarRank, this.solarShare());
    // Atualize a pista existente antes de adicionar objetos novos: o z local
    // usado pelo planner deve ser o mesmo que a entidade manterá neste quadro.
    for (const entity of this.entities) entity.z -= dz;
    if (this.intro && this.spawnEnabled) this.spawnLessons();
    const segments = this.segments;
    for (let i = 0; i < segments.length; i++) segments[i] = (segments[i] as number) - dz;
    while (segments.length > 0 && (segments[0] as number) < -40.0) {
      segments.shift();
      this.segmentBase += 1;
      this.solarSince.delete(this.segmentBase - 1);
      const newZ =
        (segments.length > 0 ? (segments[segments.length - 1] as number) : C.SEGMENT_LENGTH) + C.SEGMENT_LENGTH;
      segments.push(newZ);
      if (this.spawnEnabled) this.spawnPattern(newZ + 20.0);
    }
  }

  /** Remove o que já passou pelo avião ou foi coletado (não cobre a visão). */
  prune(): void {
    const limit = C.PLAYER_Z - 70.0;
    const entities = this.entities;
    let kept = 0;
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i] as Entity;
      if (e.z > limit && !e.collected) entities[kept++] = e;
    }
    entities.length = kept;
  }
}
