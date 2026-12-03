/**
 * Objetos do voo: resíduos, power-ups e obstáculos, desenhados com malhas instanciadas
 * (capacidade fixa; por quadro só se reescrevem as matrizes). Também as sombras no chão e os
 * respingos de cor da coleta.
 */

import { AdditiveBlending, BackSide, Color, DoubleSide, Group, MeshBasicMaterial, MeshToonMaterial } from "three";
import type { BufferGeometry, DataTexture } from "three";
import { POWERUP_COLORS, WASTE_TYPES } from "../content";
import type { PowerupKind } from "../content";
import { SPLASH_S } from "../rules/run";
import type { FlightRun } from "../rules/run";
import { clamp } from "../rules/util";
import type { Color as Rgb } from "../rules/util";
import { InstancePool } from "./instancePool";
import { obstacleParts } from "./obstacleParts";
import type { PartTone } from "./obstacleParts";
import { OBSTACLE_COLORS } from "./palette";
import { groundDisc, magnetGeometry, plusGeometry, shieldGeometry, splashRing, unitBox, wasteGeometry } from "./shapes";

const WASTE_CAPACITY = 96;
const BOX_CAPACITY = 480;
const OUTLINE = 0x1d2a4a;

function srgb(out: Color, c: Rgb): Color {
  return out.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, "srgb");
}

export class EntityLayer {
  readonly group = new Group();
  private readonly waste = new Map<string, InstancePool>();
  private readonly wasteColors = new Map<string, Color>();
  private readonly shield: InstancePool;
  private readonly magnet: InstancePool;
  private readonly plus: InstancePool;
  private readonly boxes: InstancePool;
  private readonly shadows: InstancePool;
  private readonly splash: InstancePool;
  private readonly toneColors: Record<"industrial" | "solar", Record<PartTone, Color>>;
  private readonly powerColors: Record<PowerupKind, Color>;
  private readonly scratch = new Color();
  private readonly shadowColor = new Color(0x000000);
  private readonly outlineMaterial = new MeshBasicMaterial({ color: OUTLINE, side: BackSide });
  private outlines = true;

  constructor(gradient: DataTexture) {
    const toon = (): MeshToonMaterial => new MeshToonMaterial({ color: 0xffffff, gradientMap: gradient });
    for (const type of WASTE_TYPES) {
      const pool = new InstancePool(wasteGeometry(type.key), toon(), WASTE_CAPACITY, this.outlineMaterial, 1.14);
      this.waste.set(type.key, pool);
      this.wasteColors.set(type.key, srgb(new Color(), type.color));
      this.group.add(pool.mesh);
      if (pool.outline) this.group.add(pool.outline);
    }
    const make = (geometry: BufferGeometry, capacity: number): InstancePool => {
      const pool = new InstancePool(geometry, toon(), capacity, this.outlineMaterial, 1.14);
      this.group.add(pool.mesh);
      if (pool.outline) this.group.add(pool.outline);
      return pool;
    };
    this.shield = make(shieldGeometry(), 16);
    this.magnet = make(magnetGeometry(), 16);
    this.plus = make(plusGeometry(), 16);
    this.boxes = new InstancePool(unitBox(), toon(), BOX_CAPACITY);
    this.group.add(this.boxes.mesh);

    this.shadows = new InstancePool(
      groundDisc(),
      new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }),
      WASTE_CAPACITY * 2,
    );
    this.shadows.mesh.renderOrder = -5;
    this.group.add(this.shadows.mesh);

    this.splash = new InstancePool(
      splashRing(),
      new MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
      }),
      32,
    );
    this.group.add(this.splash.mesh);

    const tones = (palette: Record<PartTone, Rgb>): Record<PartTone, Color> => ({
      body: srgb(new Color(), palette.body),
      dark: srgb(new Color(), palette.dark),
      stripe: srgb(new Color(), palette.stripe),
    });
    this.toneColors = { industrial: tones(OBSTACLE_COLORS.industrial), solar: tones(OBSTACLE_COLORS.solar) };
    this.powerColors = {
      shield: srgb(new Color(), POWERUP_COLORS.shield),
      magnet: srgb(new Color(), POWERUP_COLORS.magnet),
      repair: srgb(new Color(), POWERUP_COLORS.repair),
    };
  }

  setOutlinesVisible(visible: boolean): void {
    this.outlines = visible;
  }

  update(run: FlightRun, time: number): void {
    for (const pool of this.waste.values()) pool.begin();
    this.shield.begin();
    this.magnet.begin();
    this.plus.begin();
    this.boxes.begin();
    this.shadows.begin();
    this.splash.begin();

    const entities = run.world.entities;
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (e === undefined || e.collected) continue;
      const x = e.x;
      const z = -e.z;
      const kind = e.kind;
      if (kind === "waste") {
        const pool = this.waste.get(e.sprite) ?? this.waste.get("papel");
        const color = this.wasteColors.get(e.sprite) ?? this.wasteColors.get("papel");
        if (pool === undefined || color === undefined) continue;
        const bob = Math.sin(time * 3.2 + e.z * 0.01) * 4;
        const spin = time * 1.6 + e.z * 0.02;
        pool.add(x, e.y + bob, z, 1, 1, 1, color, spin, 0.25 * Math.sin(time * 1.3 + x), 0.2);
        this.shadow(x, e.y, z, 21);
      } else if (kind === "shield") {
        this.shield.add(
          x,
          e.y + Math.sin(time * 3) * 5,
          z,
          1,
          1,
          1,
          this.powerColors.shield,
          time * 1.1,
          time * 0.7,
          0,
        );
        this.shadow(x, e.y, z, 26);
      } else if (kind === "magnet") {
        this.magnet.add(x, e.y + Math.sin(time * 3) * 5, z, 1, 1, 1, this.powerColors.magnet, time * 2.0, 0, 0.5);
        this.shadow(x, e.y, z, 24);
      } else if (kind === "repair") {
        this.plus.add(x, e.y + Math.sin(time * 3) * 5, z, 1, 1, 1, this.powerColors.repair, time * 1.8, 0, 0);
        this.shadow(x, e.y, z, 24);
      } else if (e.spec !== null) {
        const palette = this.toneColors[e.solar ? "solar" : "industrial"];
        for (const part of obstacleParts(e.spec)) {
          this.boxes.add(x + part.cx, part.y0, z, part.w, part.y1 - part.y0, part.d, palette[part.tone]);
        }
      }
    }

    // respingo de cor da coleta: anel que cresce e esmaece (aditivo: escurece até sumir)
    const planeY = run.player.y;
    for (const beam of run.beams) {
      const p = clamp(1 - beam.ttl / SPLASH_S, 0, 1);
      const fade = (1 - p) * (1 - p);
      this.scratch.setRGB(
        (beam.color[0] / 255) * fade,
        (beam.color[1] / 255) * fade,
        (beam.color[2] / 255) * fade,
        "srgb",
      );
      const r = 22 + 70 * p;
      this.splash.add(beam.x, planeY, -beam.z, r, r, 1, this.scratch);
    }

    for (const pool of this.waste.values()) this.finish(pool);
    this.finish(this.shield);
    this.finish(this.magnet);
    this.finish(this.plus);
    this.boxes.end();
    this.shadows.end();
    this.splash.end();
  }

  private finish(pool: InstancePool): void {
    pool.end();
    pool.setOutlineVisible(this.outlines);
  }

  private shadow(x: number, y: number, z: number, radius: number): void {
    const k = clamp(1 - y / 380, 0.4, 1);
    this.shadows.add(x, 0.8, z, radius * k, 1, radius * k * 0.8, this.shadowColor);
  }

  dispose(): void {
    const pools = [...this.waste.values(), this.shield, this.magnet, this.plus, this.boxes, this.shadows, this.splash];
    for (const pool of pools) {
      pool.mesh.geometry.dispose();
      (pool.mesh.material as MeshToonMaterial).dispose();
      pool.dispose();
    }
    this.outlineMaterial.dispose();
  }
}
