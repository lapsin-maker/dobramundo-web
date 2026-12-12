/**
 * Desenhos da era final no céu: o veículo do horizonte (bonde) e os adornos (dirigível e balões),
 * como no Python: aparecem com o estágio solarpunk, andam devagar e deslizam com a paralaxe. Ficam
 * numa profundidade fixa, depois das silhuetas e antes da pista, com o tom puxado para o horizonte
 * (o ar encobre) e sem escrever profundidade. Quando o veículo do horizonte é modelo 3D (o barco de
 * Manaus), ele vai de lado, com o mesmo tamanho, ciclo, paralaxe e névoa do bonde.
 */

import { Color, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import type { BufferGeometry } from "three";
import type { Biome } from "../content";
import type { CutoutLibrary } from "./cutoutLibrary";
import {
  SKY_CUTOUT_Z,
  cutoutExtent,
  horizonModelExtent,
  horizonVehicleAmount,
  isCutout,
  skyCenterPx,
  skyDecorStart,
  skyWorldPointInto,
} from "./cutouts";
import type { LoadedModel, ModelLibrary } from "./modelLibrary";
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
  /** Modelo 3D de lado (barco), em vez de placa com desenho. */
  model: LoadedModel | null;
  /** Largura e altura em pixels da tela de referência (fixas por item). */
  refWidth: number;
  refHeight: number;
}

export class SkyCutoutLayer {
  readonly group = new Group();
  private readonly geometry = new PlaneGeometry(1, 1);
  private items: Item[] = [];
  private biomeKey = "";
  private visible = true;
  private builtVersion = -1;
  private builtModels = -1;
  /** Bioma e quais desenhos/modelos dele estavam disponíveis na última montagem. */
  private builtKey = "";
  private readonly centre = { x: 0, y: 0 };
  private readonly tint = new Color();
  private readonly white = new Color(1, 1, 1);

  constructor(
    private readonly library: CutoutLibrary,
    private biome: Biome,
    private readonly models: ModelLibrary | null = null,
  ) {}

  setBiome(biome: Biome): void {
    this.biome = biome;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.group.visible = visible;
  }

  /** Disponibilidade de um nome, como a montagem a lê: 2 = desenho, 1 = modelo, 0 = nenhum. */
  private availability(name: string): string {
    if (isCutout(name) && this.library.has(name)) return "2";
    return this.models?.get(name) === undefined ? "0" : "1";
  }

  /** Refaz as placas quando muda o bioma ou chega desenho ou modelo que o céu usa. */
  private sync(): void {
    const modelsVersion = this.models?.version ?? 0;
    if (
      this.biome.key === this.biomeKey &&
      this.library.version === this.builtVersion &&
      modelsVersion === this.builtModels
    )
      return;
    this.biomeKey = this.biome.key;
    this.builtVersion = this.library.version;
    this.builtModels = modelsVersion;
    let key = `${this.biome.key}|${this.availability(this.biome.horizonVehicle[0])}`;
    for (const d of this.biome.skyDecor) key += this.availability(d.sprite);
    if (key === this.builtKey) return;
    this.builtKey = key;
    this.clear();
    const make = (
      spec: Omit<Item, "mesh" | "material" | "model" | "refWidth" | "refHeight">,
      copies: number,
      spread: number,
    ): void => {
      const cutout = isCutout(spec.name) && this.library.has(spec.name);
      const model = cutout ? undefined : this.models?.get(spec.name);
      if (!cutout && model === undefined) return;
      // tamanho em pixels da tela de referência
      const ref = model
        ? horizonModelExtent((model.box.max.x - model.box.min.x) / model.height, spec.height)
        : cutoutExtent(spec.name, spec.height);
      for (let k = 0; k < copies; k++) {
        const material = new MeshBasicMaterial({
          map: cutout ? (this.library.get(spec.name) ?? null) : null,
          vertexColors: !cutout,
          transparent: true,
          depthWrite: false,
          fog: false,
          side: DoubleSide,
        });
        const mesh = new Mesh(model === undefined ? this.geometry : (model.merged as BufferGeometry), material);
        // o barco anda para a esquerda: a proa (ponta baixa do casco, em +x) aponta para lá
        if (model !== undefined) mesh.rotation.y = Math.PI;
        mesh.renderOrder = RENDER_ORDER;
        mesh.frustumCulled = false;
        this.group.add(mesh);
        this.items.push({
          ...spec,
          start: spec.start + k * spread,
          mesh,
          material,
          model: model ?? null,
          refWidth: ref.width,
          refHeight: ref.height,
        });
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
    // escondida (grupo invisível): nada a montar; o primeiro quadro visível refaz tudo
    if (!this.visible) return;
    this.sync();
    const show = solar > 0.01;
    const k = SKY_CUTOUT_Z / FOV; // pixel de referência -> mundo, nessa profundidade
    for (const item of this.items) {
      item.mesh.visible = show;
      if (!show) continue;
      const model = item.model;
      const px = skyCenterPx(item.start, item.speed, time, camX, item.parallax, item.refWidth);
      const topPx = item.top ?? HORIZON_Y + VEHICLE_DROP_PX - item.height;
      const centre = skyWorldPointInto(this.centre, camX, px, topPx + item.height / 2, SKY_CUTOUT_Z);
      if (model) {
        // a base do modelo no pé da placa; o meio do comprimento no centro
        const s = (item.refHeight * k) / model.height;
        item.mesh.scale.set(s, s, s);
        const midX = (model.box.min.x + model.box.max.x) / 2;
        item.mesh.position.set(
          centre.x + midX * s,
          centre.y - (item.refHeight * k) / 2 - model.box.min.y * s,
          -SKY_CUTOUT_Z,
        );
      } else {
        item.mesh.position.set(centre.x, centre.y, -SKY_CUTOUT_Z);
        item.mesh.scale.set(item.refWidth * k, item.refHeight * k, 1);
      }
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
    this.builtKey = "";
  }

  dispose(): void {
    this.clear();
    this.geometry.dispose();
  }
}
