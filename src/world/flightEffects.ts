import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
} from "three";
import { MAX_ROLL_DEG, MAX_VERTICAL_SPEED, PLAYER_Z } from "../rules/config";
import type { Entity } from "../rules/entities";
import { SPLASH_S } from "../rules/run";
import type { FlightRun } from "../rules/run";
import { clamp } from "../rules/util";
import { InstancePool } from "./instancePool";

const PAPER = new Color(0xfff5d7);
const AMBER = new Color(0xffbc39);
const NEARBY = 12;
const FLECKS = 9;

/** Retalho de duas faces: a dobra recebe um pouco de sombra. */
function fleck(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute(
    "position",
    new Float32BufferAttribute([-0.54, 0, 0, 0.48, 0, 0, -0.12, 0.33, 0, -0.54, 0, 0, 0.18, -0.26, 0, 0.48, 0, 0], 3),
  );
  g.setAttribute(
    "color",
    new Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1, 0.54, 0.58, 0.63, 0.54, 0.58, 0.63, 0.54, 0.58, 0.63], 3),
  );
  return g;
}

/** A regra retira a peça da pista na coleta. Só guardamos as que estavam ao alcance no quadro anterior. */
export class PickupEffects {
  private readonly scraps = new InstancePool(
    fleck(),
    new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
    NEARBY * FLECKS,
  );
  readonly mesh = this.scraps.mesh;
  private readonly targets: { entity: Entity; color: Color }[] = [];
  private readonly bursts = Array.from({ length: NEARBY }, () => ({
    x: 0,
    y: 0,
    z: 0,
    started: -Infinity,
    color: PAPER,
  }));
  private watched = 0;
  private next = 0;
  private run: FlightRun | null = null;
  private time = 0;
  private animate = true;

  begin(run: FlightRun, animate: boolean): void {
    this.scraps.begin();
    const time = run.world.elapsed;
    this.animate = animate && !run.finished;
    if (this.run !== run || time < this.time || !this.animate) {
      if (this.run !== null) {
        for (const burst of this.bursts) burst.started = -Infinity;
        this.targets.length = 0;
      }
      this.run = this.animate ? run : null;
    } else if (time > this.time) {
      for (let i = 0; i < this.watched; i++) {
        const target = this.targets[i];
        if (!target?.entity.collected) continue;
        const burst = this.bursts[this.next];
        this.next = (this.next + 1) % this.bursts.length;
        if (burst === undefined) continue;
        burst.x = target.entity.x;
        burst.y = target.entity.y;
        burst.z = -target.entity.z;
        burst.started = time;
        burst.color = target.color;
      }
    }
    this.time = time;
    this.watched = 0;
    if (!this.animate) return;
    for (const burst of this.bursts) {
      const age = (time - burst.started) / SPLASH_S;
      if (age < 1) this.scatter(burst.x, burst.y, burst.z, burst.color, age);
    }
  }

  mark(e: Entity, color: Color): void {
    if (this.animate && e.z < PLAYER_Z + 180 && this.watched < NEARBY) {
      const target = this.targets[this.watched];
      if (target === undefined) this.targets.push({ entity: e, color });
      else {
        target.entity = e;
        target.color = color;
      }
      this.watched++;
    }
  }

  private scatter(x: number, y: number, z: number, color: Color, age: number): void {
    const ease = age * (2 - age);
    const fall = 23 * age * age;
    for (let i = 0; i < FLECKS; i++) {
      const angle = i * 2.4 + x * 0.01 + y * 0.02;
      const radius = 15 + (34 + (i % 4) * 8) * ease;
      const size = (9 + (i % 3) * 2) * (1 - age * age);
      const ink = i % 3 === 0 ? PAPER : i % 3 === 1 ? color : AMBER;
      this.scraps.add(
        x + Math.cos(angle) * radius,
        y + Math.sin(angle) * radius + ease * 14 - fall,
        z,
        size,
        size,
        1,
        ink,
        0,
        0,
        angle + (i % 2 === 0 ? 3 : -3) * age,
      );
    }
  }

  end(): void {
    this.scraps.end();
  }

  dispose(): void {
    this.run = null;
    this.targets.length = 0;
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
    this.scraps.dispose();
  }
}

const STEPS = 8;

/** Duas pinceladas de vento atrás das asas, arqueadas pela inclinação real, sem histórico de quadros. */
export class WingTrails {
  private readonly positions = new BufferAttribute(new Float32Array(4 * (STEPS + 1) * 3), 3);
  private readonly material = new MeshBasicMaterial({
    color: PAPER,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
  });
  readonly mesh = new Mesh(new BufferGeometry(), this.material);

  constructor() {
    const indices: number[] = [];
    const colors: number[] = [];
    for (let wing = 0; wing < 2; wing++) {
      for (let i = 0; i <= STEPS; i++) {
        const k = (wing * (STEPS + 1) + i) * 2;
        const alpha = 1 - i / STEPS;
        colors.push(1, 1, 1, alpha, 1, 1, 1, alpha);
        if (i < STEPS) indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    this.mesh.geometry.setIndex(indices);
    this.mesh.geometry.setAttribute("color", new Float32BufferAttribute(colors, 4));
    this.mesh.geometry.setAttribute("position", this.positions.setUsage(DynamicDrawUsage));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  update(run: FlightRun, roll: number, span: number, enabled: boolean): void {
    const bank = clamp(run.player.roll / MAX_ROLL_DEG, -1, 1);
    const climb = clamp(run.player.vy / MAX_VERTICAL_SPEED, -1, 1);
    const strength = Math.max(Math.abs(bank), Math.abs(climb) * 0.65);
    this.mesh.visible = enabled && !run.finished && strength > 0.04;
    if (!this.mesh.visible) return;
    this.mesh.rotation.z = roll;
    this.material.opacity = strength * 0.78;
    const length = 39 + strength * 36 + climb * 13;
    let k = 0;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS;
        const x = side * (span * 0.35 + 5 * t) + bank * 19 * t * t;
        const y = -length * t;
        const width = (1.2 + strength) * (1 - t * t);
        this.positions.setXYZ(k++, x - width, y, -2);
        this.positions.setXYZ(k++, x + width, y, -2);
      }
    }
    this.positions.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
