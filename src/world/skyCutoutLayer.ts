/**
 * Desenhos da era final no céu: o veículo do horizonte (bonde) e os adornos (dirigível e balões),
 * como no Python: aparecem com o estágio solarpunk, andam devagar e deslizam com a paralaxe. Ficam
 * numa profundidade fixa, depois das silhuetas e antes da pista, com o tom puxado para o horizonte
 * (o ar encobre) e sem escrever profundidade.
 */

import { Color, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import type { Biome } from "../content";
import type { CutoutLibrary } from "./cutoutLibrary";
import {
  SKY_CUTOUT_Z,
  cutoutExtent,
  horizonVehicleAmount,
  isCutout,
  skyCenterPx,
  skyDecorStart,
  skyWorldPoint,
} from "./cutouts";
import type { ScenePalette } from "./palette";
import { DECOR_CYCLE, FOV, HORIZON_Y } from "../rules/config";

const HORIZON_HAZE = 0.35;
const DECOR_HAZE = 0.15;
/** O veículo desce 3 px abaixo da linha do horizonte (como no Python). */
const VEHICLE_DROP_PX = 3;
const RENDER_ORDER = -85;

interface Item {
  name: string;
  mesh: Mesh;
  material: MeshBasicMaterial;
  /** Altura de referência (px), velocidade (px/s), paralaxe, posição inicial (px) e topo (px; null = no horizonte). */
  height: number;
  speed: number;
  parallax: number;
  start: number;
  top: number | null;
  haze: number;
}

export class SkyCutoutLayer {
  readonly group = new Group();
  private readonly geometry = new PlaneGeometry(1, 1);
  private items: Item[] = [];
  private biomeKey = "";
  private visible = true;
  private builtVersion = -1;
  private readonly tint = new Color();
  private readonly white = new Color(1, 1, 1);

  constructor(
    private readonly library: CutoutLibrary,
    private biome: Biome,
  ) {}

  setBiome(biome: Biome): void {
    this.biome = biome;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
  }

  /** Refaz as placas quando muda o bioma ou chega desenho novo. */
  private sync(): void {
    if (this.biome.key === this.biomeKey && this.library.version === this.builtVersion) return;
    this.biomeKey = this.biome.key;
    this.builtVersion = this.library.version;
    this.clear();
    const make = (spec: Omit<Item, "mesh" | "material">, copies: number, spread: number): void => {
      if (!isCutout(spec.name) || !this.library.has(spec.name)) return;
      for (let k = 0; k < copies; k++) {
        const material = new MeshBasicMaterial({
          map: this.library.get(spec.name) ?? null,
          transparent: true,
          depthWrite: false,
          fog: false,
          side: DoubleSide,
        });
        const mesh = new Mesh(this.geometry, material);
        mesh.renderOrder = RENDER_ORDER;
        mesh.frustumCulled = false;
        this.group.add(mesh);
        this.items.push({ ...spec, start: spec.start + k * spread, mesh, material });
      }
    };
    const [name, height, speed, parallax] = this.biome.horizonVehicle;
    // duas cópias, meio ciclo uma da outra; o veículo anda para a esquerda
    make({ name, height, speed: -speed, parallax, start: 0, top: null, haze: HORIZON_HAZE }, 2, DECOR_CYCLE / 2);
    const decor = this.biome.skyDecor;
    decor.forEach((d, i) => {
      make(
        {
          name: d.sprite,
          height: d.height,
          speed: d.speed,
          parallax: d.parallax,
          start: skyDecorStart(i, decor.length),
          top: d.top,
          haze: DECOR_HAZE,
        },
        1,
        0,
      );
    });
  }

  /**
   * `solar`: parcela solarpunk 0..1 (opacidade); `time` já vem parado em movimento reduzido; `tags`: decorações
   * do desafio comunitário (o veículo do horizonte aparece mais quando combina com o tema).
   */
  update(p: ScenePalette, camX: number, time: number, solar: number, tags: readonly string[] = []): void {
    this.sync();
    const show = this.visible && solar > 0.01;
    const k = SKY_CUTOUT_Z / FOV; // pixel de referência -> mundo, nessa profundidade
    for (const item of this.items) {
      item.mesh.visible = show;
      if (!show) continue;
      const ref = cutoutExtent(item.name, item.height); // tamanho em pixels da tela de referência
      const px = skyCenterPx(item.start, item.speed, time, camX, item.parallax, ref.width);
      const topPx = item.top ?? HORIZON_Y + VEHICLE_DROP_PX - item.height;
      const centre = skyWorldPoint(camX, px, topPx + item.height / 2, SKY_CUTOUT_Z);
      item.mesh.position.set(centre.x, centre.y, -SKY_CUTOUT_Z);
      item.mesh.scale.set(ref.width * k, ref.height * k, 1);
      item.material.color.copy(this.white).lerp(this.tint.copy(p.skyHorizon), item.haze);
      item.material.opacity = item.top === null ? horizonVehicleAmount(item.name, solar, tags) : solar;
    }
  }

  private clear(): void {
    for (const item of this.items) {
      this.group.remove(item.mesh);
      item.material.dispose(); // a textura é da biblioteca
    }
    this.items = [];
  }

  dispose(): void {
    this.clear();
    this.geometry.dispose();
  }
}
