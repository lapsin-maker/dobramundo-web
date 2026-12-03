/** Objetos do mundo e caixas de colisão. */

import type { ObstacleSpec } from "../content";
import { LANE_WIDTH } from "./config";
import type { Color } from "./util";

/** Caixa de colisão no mundo 3D (x lateral, y altura, z profundidade). */
export class Hitbox {
  constructor(
    readonly xMin: number,
    readonly xMax: number,
    readonly yMin: number,
    readonly yMax: number,
    readonly zMin: number,
    readonly zMax: number,
  ) {}

  intersects(other: Hitbox): boolean {
    return (
      this.xMin <= other.xMax &&
      this.xMax >= other.xMin &&
      this.yMin <= other.yMax &&
      this.yMax >= other.yMin &&
      this.zMin <= other.zMax &&
      this.zMax >= other.zMin
    );
  }
}

export class Entity {
  /** waste | low | gate | tower | shield | magnet | repair */
  kind: string;
  z: number;
  lane: number;
  /** Altura (resíduos e power-ups flutuam). */
  y: number;
  /** Modelo usado no desenho (resíduo: tipo). */
  sprite: string;
  /** Obstáculos: medidas de colisão. */
  spec: ObstacleSpec | null;
  /** Obstáculo do estágio solarpunk (alerta no chão). */
  solar: boolean;
  collected = false;
  /** Obstáculo que acertou o avião (não conta como desviado). */
  hit = false;
  /** Já passou pelo avião (contado nas metas). */
  passed = false;
  /** Já abriu um momento de foco (não abre outro). */
  focused = false;
  /** Desviado no momento de foco: não bate mais. */
  dodged = false;
  /** Objeto da abertura didática (tipo apresentado na legenda). */
  lesson = "";
  /** A legenda da lição já apareceu. */
  announced = false;

  constructor(
    z: number,
    lane: number,
    kind: string,
    y = 0,
    sprite = "",
    spec: ObstacleSpec | null = null,
    solar = false,
  ) {
    this.z = z;
    this.lane = lane;
    this.kind = kind;
    this.y = y;
    this.sprite = sprite;
    this.spec = spec;
    this.solar = solar;
  }

  get x(): number {
    return this.lane * LANE_WIDTH;
  }

  /** Caixa física usada pela colisão, compartilhada com a representação visual. */
  hitbox(): Hitbox {
    return entityHitbox(this);
  }
}

export class Beam {
  constructor(
    public x: number,
    public z: number,
    public color: Color = [255, 245, 157],
    public ttl = 0.18,
  ) {}
}

export class FloatingText {
  constructor(
    public text: string,
    public x: number,
    public y: number,
    public color: Color = [255, 245, 157],
    public ttl = 0.9,
  ) {}
}

export function entityHitbox(entity: Entity): Hitbox {
  const x = entity.x;
  const spec = entity.spec;
  if (spec !== null) {
    return new Hitbox(x - spec.width / 2, x + spec.width / 2, spec.yMin, spec.yMax, entity.z - 16.0, entity.z + 16.0);
  }
  const r = entity.kind === "waste" ? 30.0 : 28.0;
  return new Hitbox(x - r, x + r, entity.y - r, entity.y + r, entity.z - 18.0, entity.z + 18.0);
}
