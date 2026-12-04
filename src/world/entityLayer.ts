/**
 * Objetos do voo: resíduos, power-ups e obstáculos, desenhados com malhas instanciadas
 * (capacidade fixa; por quadro só se reescrevem as matrizes). Resíduos e obstáculos usam os
 * modelos low-poly (GLB) quando já carregaram e as formas procedurais enquanto não chegam ou
 * se falharem. Também as sombras no chão e os respingos de cor da coleta.
 *
 * Com os desenhos em aquarela prontos (`setPainted`), resíduos, power-ups e obstáculos passam a ser
 * os desenhos da versão Python (PaintedEntities); os recortes da era final continuam como estão.
 */

import { AdditiveBlending, BackSide, Color, DoubleSide, Group, MeshBasicMaterial, MeshToonMaterial } from "three";
import type { BufferGeometry, DataTexture } from "three";
import { POWERUP_COLORS, WASTE_TYPES } from "../content";
import type { ObstacleSpec, PowerupKind } from "../content";
import { SPLASH_S } from "../rules/run";
import type { FlightRun } from "../rules/run";
import { clamp } from "../rules/util";
import type { Color as Rgb } from "../rules/util";
import { OBSTACLE_CONTRAST_COLORS, contrastLook, obstacleTint } from "./contrast";
import type { ContrastLook } from "./contrast";
import { CutoutLayer } from "./cutoutLayer";
import type { CutoutLibrary } from "./cutoutLibrary";
import { InstancePool } from "./instancePool";
import type { ModelLibrary } from "./modelLibrary";
import { isObstacleCutout, obstacleCutoutBox } from "./obstacleCutouts";
import { obstacleParts } from "./obstacleParts";
import type { PaintedEntities, PaintedItem } from "./paintedEntities";
import type { PartTone } from "./obstacleParts";
import { OBSTACLE_COLORS } from "./palette";
import { groundDisc, magnetGeometry, plusGeometry, shieldGeometry, splashRing, unitBox, wasteGeometry } from "./shapes";

const WASTE_CAPACITY = 96;
const BOX_CAPACITY = 480;
const MODEL_CAPACITY = 32;
const OUTLINE = 0x1d2a4a;
/** Altura no mundo de cada resíduo em GLB (o procedural tem uns 50). */
const WASTE_HEIGHT: Readonly<Record<string, number>> = { papel: 50, plastico: 58, metal: 48, vidro: 52 };
/** Maior medida dos desenhos: o diâmetro da coleta no Python (raios 30 e 28). */
const PAINTED_WASTE_SIZE = 60;
const PAINTED_POWERUP_SIZE = 56;

interface WasteModel {
  pool: InstancePool;
  /** Escala do GLB (metros) para o mundo. */
  scale: number;
}

function srgb(out: Color, c: Rgb): Color {
  return out.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, "srgb");
}

export class EntityLayer {
  readonly group = new Group();
  private readonly waste = new Map<string, InstancePool>();
  private readonly wasteColors = new Map<string, Color>();
  private readonly wasteModels = new Map<string, WasteModel>();
  private readonly obstaclePools = new Map<string, InstancePool>();
  private readonly obstacleTints = new Map<string, Color>();
  private readonly cutoutLayer: CutoutLayer | null;
  private readonly shield: InstancePool;
  private readonly magnet: InstancePool;
  private readonly plus: InstancePool;
  private readonly boxes: InstancePool;
  private readonly shadows: InstancePool;
  private readonly splash: InstancePool;
  private readonly toneColors: Record<"industrial" | "solar", Record<PartTone, Color>>;
  private readonly powerColors: Record<PowerupKind, Color>;
  private readonly scratch = new Color();
  private readonly boosted = new Color();
  private readonly boxTint = new Color();
  private readonly white = new Color(1, 1, 1);
  private readonly shadowColor = new Color(0x000000);
  private readonly outlineMaterial = new MeshBasicMaterial({ color: OUTLINE, side: BackSide });
  private readonly modelMaterial: MeshToonMaterial;
  private contrast: ContrastLook = contrastLook(false, 1);
  private reducedMotion = false;
  private outlines = true;
  private painted: PaintedEntities | null = null;

  constructor(
    gradient: DataTexture,
    private readonly library: ModelLibrary | null = null,
    cutouts: CutoutLibrary | null = null,
  ) {
    const toon = (): MeshToonMaterial => new MeshToonMaterial({ color: 0xffffff, gradientMap: gradient });
    this.modelMaterial = new MeshToonMaterial({ vertexColors: true, gradientMap: gradient, side: DoubleSide });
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

    // obstáculos da era final: placas de papel de frente para a câmera (o desenho é o obstáculo)
    this.cutoutLayer = cutouts === null ? null : new CutoutLayer(cutouts, gradient);
    if (this.cutoutLayer !== null) this.group.add(this.cutoutLayer.group);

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
    this.setContrast(this.contrast);
  }

  setOutlinesVisible(visible: boolean): void {
    this.outlines = visible;
  }

  /** Contorno de placa escura nos recortes: alto contraste sem o passe a lápis (com o passe, o contorno vem dele). */
  setCutoutOutline(visible: boolean, edge: Rgb): void {
    this.cutoutLayer?.setOutline(visible, edge);
  }

  /** Movimento reduzido: resíduos e power-ups ficam parados (sem giro nem flutuação). */
  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  /** Alto contraste: resíduos mais vivos, obstáculos na cor do seu tipo e contorno mais escuro. */
  setContrast(look: ContrastLook): void {
    this.contrast = look;
    this.outlineMaterial.color.setRGB(
      look.edgeColor[0] / 255,
      look.edgeColor[1] / 255,
      look.edgeColor[2] / 255,
      "srgb",
    );
    for (const kind of Object.keys(OBSTACLE_CONTRAST_COLORS)) {
      const [r, g, b] = obstacleTint(look, kind);
      this.obstacleTints.set(kind, new Color().setRGB(r, g, b, "srgb"));
    }
  }

  /** Pool do resíduo em GLB (geometria centrada, como a procedural), ou undefined se o GLB ainda não chegou. */
  private wasteModelFor(key: string): WasteModel | undefined {
    const existing = this.wasteModels.get(key);
    if (existing !== undefined) return existing;
    const model = this.library?.get(key);
    if (model === undefined) return undefined;
    const geometry = model.merged.clone().translate(0, -(model.box.min.y + model.box.max.y) / 2, 0);
    const pool = new InstancePool(geometry, this.modelMaterial, WASTE_CAPACITY, this.outlineMaterial, 1.14);
    const made = { pool, scale: (WASTE_HEIGHT[key] ?? 50) / model.height };
    this.wasteModels.set(key, made);
    this.group.add(pool.mesh);
    if (pool.outline) this.group.add(pool.outline);
    return made;
  }

  private obstaclePoolFor(sprite: string): InstancePool | undefined {
    const existing = this.obstaclePools.get(sprite);
    if (existing !== undefined) return existing;
    const model = this.library?.get(sprite);
    if (model === undefined) return undefined;
    const pool = new InstancePool(model.merged, this.modelMaterial, MODEL_CAPACITY);
    this.obstaclePools.set(sprite, pool);
    this.group.add(pool.mesh);
    return pool;
  }

  /** Liga os desenhos em aquarela (já carregados) ou volta aos modelos 3D (null). */
  setPainted(painted: PaintedEntities | null): void {
    this.painted = painted;
  }

  update(run: FlightRun, time: number): void {
    const painted = this.painted;
    painted?.begin();
    for (const pool of this.waste.values()) pool.begin();
    for (const made of this.wasteModels.values()) made.pool.begin();
    for (const pool of this.obstaclePools.values()) pool.begin();
    this.shield.begin();
    this.magnet.begin();
    this.plus.begin();
    this.boxes.begin();
    this.cutoutLayer?.begin();
    this.shadows.begin();
    this.splash.begin();

    const calm = this.reducedMotion;
    const motion = calm ? 0 : 1;
    const entities = run.world.entities;
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (e === undefined || e.collected) continue;
      const x = e.x;
      const z = -e.z;
      const kind = e.kind;
      if (painted !== null && e.spec === null) {
        const item = (kind === "waste" ? (e.sprite in WASTE_HEIGHT ? e.sprite : "papel") : kind) as PaintedItem;
        const bob = Math.sin(time * 3.2 + e.z * 0.01) * 4 * motion;
        const roll = 0.12 * Math.sin(time * 1.3 + x) * motion;
        const size = kind === "waste" ? PAINTED_WASTE_SIZE : PAINTED_POWERUP_SIZE;
        painted.addItem(item, x, e.y + bob, z, size, roll);
        this.shadow(x, e.y, z, kind === "waste" ? 21 : 24);
      } else if (kind === "waste") {
        const bob = Math.sin(time * 3.2 + e.z * 0.01) * 4 * motion;
        const spin = calm ? e.z * 0.02 : time * 1.6 + e.z * 0.02;
        const tilt = 0.25 * Math.sin(time * 1.3 + x) * motion;
        const key = e.sprite in WASTE_HEIGHT ? e.sprite : "papel";
        const glb = this.wasteModelFor(key);
        if (glb !== undefined) {
          const boost = this.contrast.wasteBoost;
          this.boosted.setRGB(boost, boost, boost);
          glb.pool.add(x, e.y + bob, z, glb.scale, glb.scale, glb.scale, this.boosted, spin, tilt, 0.2 * motion);
        } else {
          const pool = this.waste.get(key);
          const color = this.wasteColors.get(key);
          if (pool === undefined || color === undefined) continue;
          this.boosted.copy(color).multiplyScalar(this.contrast.wasteBoost);
          pool.add(x, e.y + bob, z, 1, 1, 1, this.boosted, spin, tilt, 0.2 * motion);
        }
        this.shadow(x, e.y, z, 21);
      } else if (kind === "shield") {
        const y = e.y + Math.sin(time * 3) * 5 * motion;
        this.shield.add(x, y, z, 1, 1, 1, this.powerColors.shield, time * 1.1 * motion, time * 0.7 * motion, 0);
        this.shadow(x, e.y, z, 26);
      } else if (kind === "magnet") {
        const y = e.y + Math.sin(time * 3) * 5 * motion;
        this.magnet.add(x, y, z, 1, 1, 1, this.powerColors.magnet, time * 2.0 * motion, 0, 0.5);
        this.shadow(x, e.y, z, 24);
      } else if (kind === "repair") {
        const y = e.y + Math.sin(time * 3) * 5 * motion;
        this.plus.add(x, y, z, 1, 1, 1, this.powerColors.repair, time * 1.8 * motion, 0, 0);
        this.shadow(x, e.y, z, 24);
      } else if (e.spec !== null) {
        this.obstacle(e.spec, e.solar, x, z);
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
    for (const made of this.wasteModels.values()) this.finish(made.pool);
    for (const pool of this.obstaclePools.values()) pool.end();
    this.finish(this.shield);
    this.finish(this.magnet);
    this.finish(this.plus);
    this.boxes.end();
    this.cutoutLayer?.end();
    this.shadows.end();
    this.splash.end();
    painted?.end();
  }

  /**
   * Obstáculo: o modelo GLB do sprite, o recorte da era final (EF_*) ou as caixas de reserva. No alto
   * contraste, na cor do tipo.
   */
  private obstacle(spec: ObstacleSpec, solar: boolean, x: number, z: number): void {
    const tint = this.obstacleTints.get(spec.kind);
    if (this.cutoutLayer !== null && isObstacleCutout(spec) && this.cutoutLayer.has(spec.sprite)) {
      // base no chão, altura do obstáculo, de frente; o vão do portão é o do próprio desenho
      this.cutoutLayer.add(spec.sprite, obstacleCutoutBox(spec, x).x, z, spec.visualHeight, tint ?? this.white, false);
      return;
    }
    if (this.painted !== null) {
      // desenho esticado sobre a caixa de colisão; no alto contraste, a placa de borda faz o papel da cor
      this.painted.addObstacle(spec, solar, x, z, undefined);
      return;
    }
    const model = this.library?.get(spec.sprite);
    const pool = model === undefined ? undefined : this.obstaclePoolFor(spec.sprite);
    if (model !== undefined && pool !== undefined) {
      const scale = spec.visualHeight / model.height;
      pool.add(x, 0, z, scale, scale, scale, tint ?? this.white);
      return;
    }
    const palette = this.toneColors[solar ? "solar" : "industrial"];
    const mix = this.contrast.enabled ? this.contrast.obstacleMix : 0;
    for (const part of obstacleParts(spec)) {
      const base = palette[part.tone];
      if (mix > 0 && tint !== undefined) this.boxTint.copy(base).lerp(tint, mix);
      this.boxes.add(x + part.cx, part.y0, z, part.w, part.y1 - part.y0, part.d, mix > 0 ? this.boxTint : base);
    }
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
    for (const made of this.wasteModels.values()) {
      made.pool.mesh.geometry.dispose();
      made.pool.dispose();
    }
    for (const pool of this.obstaclePools.values()) pool.dispose(); // a geometria é da biblioteca
    this.cutoutLayer?.dispose();
    this.modelMaterial.dispose();
    this.outlineMaterial.dispose();
  }
}
