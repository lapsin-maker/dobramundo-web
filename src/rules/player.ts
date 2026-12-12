/** Física do avião de papel e manobras (só visuais). */

import { MANEUVER_STYLES, planeStats } from "../content";
import type { ManeuverRow, PlaneStats } from "../content";
import * as C from "./config";
import { Hitbox } from "./entities";
import { clamp } from "./util";

export type Point = readonly [number, number];
/** (roll, pitch, dx, dy, dz) da manobra atual. */
export type ManeuverPose = readonly [number, number, number, number, number];

/** Avião: posição (x lateral, y altura), velocidade, inclinação e câmera que o segue. */
export class Player {
  stats: PlaneStats;
  curves: Readonly<Record<string, readonly ManeuverRow[]>>;
  x = 0;
  y = C.START_ALTITUDE;
  vx = 0;
  vy = 0;
  roll = 0;
  camX = 0;
  maneuver: string | null = null;
  maneuverTime = 0;

  constructor(stats: PlaneStats = planeStats({}), maneuvers: Readonly<Record<string, readonly ManeuverRow[]>> = {}) {
    this.stats = stats;
    this.curves = maneuvers;
  }

  reset(): void {
    this.x = 0;
    this.y = C.START_ALTITUDE;
    this.vx = 0;
    this.vy = 0;
    this.roll = 0;
    this.camX = 0;
    this.maneuver = null;
    this.maneuverTime = 0;
  }

  // ----------------------------------------------------------------- voo
  /**
   * Velocidade (ix: -1 esquerda .. 1 direita; iy: -1 descer .. 1 subir) ou, com target,
   * posição: (x, y) do mundo até onde o avião vai suavemente.
   */
  update(dt: number, ix: number, iy: number, target: Point | null = null): void {
    const stats = this.stats;
    const response = 1.0 - Math.exp(-C.FLIGHT_RESPONSE * stats.response * dt);
    if (target !== null) {
      this.steerTo(dt, target);
    } else {
      const cx = clamp(ix, -1.0, 1.0);
      const cy = clamp(iy, -1.0, 1.0);
      this.vx += (cx * C.MAX_LATERAL_SPEED * stats.maxSpeed - this.vx) * response;
      this.vy += (cy * C.MAX_VERTICAL_SPEED * stats.maxSpeed - this.vy) * response;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    }
    if (Math.abs(this.x) > C.MAX_PLAYER_X) {
      this.x = clamp(this.x, -C.MAX_PLAYER_X, C.MAX_PLAYER_X);
      this.vx = 0.0;
    }
    if (!(C.MIN_ALTITUDE <= this.y && this.y <= C.MAX_ALTITUDE)) {
      this.y = clamp(this.y, C.MIN_ALTITUDE, C.MAX_ALTITUDE);
      this.vy = 0.0;
    }
    const targetRoll = (-this.vx / C.MAX_LATERAL_SPEED) * C.MAX_ROLL_DEG * stats.roll;
    this.roll += (targetRoll - this.roll) * response;
    this.camX += (this.x * C.CAMERA_FOLLOW - this.camX) * response;
    this.updateManeuver(dt);
  }

  /** Aproxima o avião de target sem passar das velocidades máximas (sem ultrapassar o ponto). */
  steerTo(dt: number, target: Point): void {
    if (dt <= 0) return;
    const stats = this.stats;
    const follow = 1.0 - Math.exp(-C.POSITION_RESPONSE * stats.response * dt);
    const stepX = C.MAX_LATERAL_SPEED * stats.maxSpeed * dt;
    const stepY = C.MAX_VERTICAL_SPEED * stats.maxSpeed * dt;
    const dx = clamp((target[0] - this.x) * follow, -stepX, stepX);
    const dy = clamp((target[1] - this.y) * follow, -stepY, stepY);
    this.x += dx;
    this.y += dy;
    this.vx = dx / dt;
    this.vy = dy / dt;
  }

  /** Comando corporal (-1..1, 0 na postura calibrada) -> ponto da pista (x, altura). */
  static commandTarget(ax: number, ay: number): [number, number] {
    return Player.commandTargetInto(ax, ay, [0, 0]);
  }

  /** Mesmo alvo de `commandTarget`, gravado em `out`. */
  static commandTargetInto(ax: number, ay: number, out: [number, number]): [number, number] {
    const cx = clamp(ax, -1.0, 1.0);
    const cy = clamp(ay, -1.0, 1.0);
    const top = cy > 0 ? C.MAX_ALTITUDE - C.REST_ALTITUDE : C.REST_ALTITUDE - C.MIN_ALTITUDE;
    out[0] = cx * C.MAX_PLAYER_X;
    out[1] = C.REST_ALTITUDE + cy * top;
    return out;
  }

  hitbox(): Hitbox {
    return this.hitboxInto(new Hitbox(0, 0, 0, 0, 0, 0));
  }

  /** Mesma caixa de `hitbox`, gravada em `out`. */
  hitboxInto(out: Hitbox): Hitbox {
    const halfW = C.PLANE_WIDTH * 0.42 * this.stats.hitbox; // um pouco menor que o desenho
    const halfH = C.PLANE_HEIGHT * 0.5 * this.stats.hitbox;
    return out.set(
      this.x - halfW,
      this.x + halfW,
      this.y - halfH,
      this.y + halfH,
      C.PLAYER_Z - 27.0,
      C.PLAYER_Z + 27.0,
    );
  }

  // ------------------------------------------------------------ manobras
  startManeuver(name: string | null): void {
    if (name !== null && Object.hasOwn(MANEUVER_STYLES, name)) {
      this.maneuver = name;
      this.maneuverTime = 0.0;
    }
  }

  updateManeuver(dt: number): void {
    if (this.maneuver === null) return;
    this.maneuverTime += dt;
    const style = MANEUVER_STYLES[this.maneuver];
    if (style !== undefined && this.maneuverTime >= style.duration) {
      this.maneuver = null;
      this.maneuverTime = 0.0;
    }
  }

  /** (roll, pitch, dx, dy, dz) da manobra atual, interpolados no tempo; null sem manobra. */
  maneuverPose(): ManeuverPose | null {
    if (this.maneuver === null) return null;
    const rows = this.curves[this.maneuver];
    const style = MANEUVER_STYLES[this.maneuver];
    if (rows === undefined || style === undefined) return null;
    const u = clamp(this.maneuverTime / style.duration, 0.0, 1.0);
    for (let j = 1; j < rows.length; j++) {
      const a = rows[j - 1];
      const b = rows[j];
      if (a === undefined || b === undefined) return null;
      if (u <= b[0] || j === rows.length - 1) {
        const f = clamp((u - a[0]) / Math.max(1e-6, b[0] - a[0]), 0.0, 1.0);
        return [
          a[1] + (b[1] - a[1]) * f,
          a[2] + (b[2] - a[2]) * f,
          a[3] + (b[3] - a[3]) * f,
          a[4] + (b[4] - a[4]) * f,
          a[5] + (b[5] - a[5]) * f,
        ];
      }
    }
    return null;
  }
}
