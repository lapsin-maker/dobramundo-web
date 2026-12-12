/**
 * Silhuetas do horizonte (indústria regional, flora e cidade solarpunk) desenhadas com os desenhos da era
 * final (recortes EF_*) e, para os nomes AM_/CA_, os modelos low-poly achatados e de cor única. Tudo fica
 * numa profundidade fixa depois das silhuetas procedurais, com o tom puxado para o horizonte (o ar encobre)
 * e a troca de estágio por opacidade. A posição de cada peça vem de `skyline.ts`.
 */

import { Color, DoubleSide, Group, MeshBasicMaterial, PlaneGeometry } from "three";
import type { BufferGeometry } from "three";
import type { Biome } from "../content";
import { FAR_TILE, FOV, HORIZON_Y } from "../rules/config";
import type { CutoutLibrary } from "./cutoutLibrary";
import { cutoutAspect, isCutout, skyWorldPointInto } from "./cutouts";
import { InstancePool } from "./instancePool";
import type { LoadedModel, ModelLibrary } from "./modelLibrary";
import type { ScenePalette } from "./palette";
import {
  SKYLINE_ROWS,
  layoutSkyline,
  skylineOffset,
  skylineOpacitiesInto,
  skylineScreenLeft,
  skylineStages,
} from "./skyline";
import type { SkylineItem, SkylineStage, SkylineStageSpec } from "./skyline";

/** A faixa desce 2 px abaixo da linha do horizonte (como no Python: topo em HORIZON_Y - altura da faixa + 2). */
const BASE_DROP_PX = 2;
const POOL_CAPACITY = 32;
/** Espessura do modelo achatado, como fração da altura (a silhueta é plana). */
const FLAT_DEPTH = 0.05;

interface NamedPool {
  pool: InstancePool;
  material: MeshBasicMaterial;
  /** Geometria própria (clone do modelo); null nos recortes, que dividem a placa. */
  geometry: BufferGeometry | null;
  /** Modelo 3D achatado, ou null se for recorte. */
  model: LoadedModel | null;
}

interface StageGroup {
  spec: SkylineStageSpec;
  items: SkylineItem[];
  pools: Map<string, NamedPool>;
}

export class SkylineLayer {
  readonly group = new Group();
  private readonly plane = new PlaneGeometry(1, 1);
  private groups: StageGroup[] = [];
  private biomeKey = "";
  private builtCutouts = -1;
  private builtModels = -1;
  /** Bioma e quais desenhos dele estavam disponíveis na última montagem. */
  private builtKey = "";
  private visible = true;
  private readonly opacity: Record<SkylineStage, number> = { industrial: 0, green: 0, solar: 0 };
  private readonly point = { x: 0, y: 0 };
  private readonly tint = new Color();
  private readonly base = new Color();
  private readonly white = new Color(1, 1, 1);

  constructor(
    private readonly cutouts: CutoutLibrary,
    private readonly models: ModelLibrary,
    private biome: Biome,
  ) {}

  setBiome(biome: Biome): void {
    this.biome = biome;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.group.visible = visible;
  }

  /** Largura/altura do desenho, ou null se ele ainda não carregou (é pulado, como no Python). */
  private aspectOf(name: string): number | null {
    if (isCutout(name)) return this.cutouts.has(name) ? cutoutAspect(name) : null;
    const model = this.models.get(name);
    if (model === undefined) return null;
    return (model.box.max.x - model.box.min.x) / model.height;
  }

  /** Refaz as faixas quando muda o bioma ou chega desenho ou modelo que as faixas usam. */
  private sync(): void {
    if (
      this.biome.key === this.biomeKey &&
      this.cutouts.version === this.builtCutouts &&
      this.models.version === this.builtModels
    ) {
      return;
    }
    this.biomeKey = this.biome.key;
    this.builtCutouts = this.cutouts.version;
    this.builtModels = this.models.version;
    const stages = skylineStages(this.biome);
    // chave: bioma + disponibilidade de cada desenho das faixas (o que a montagem lê das bibliotecas)
    let key = this.biome.key;
    for (const spec of stages) {
      key += "|";
      for (const [name] of spec.layout) key += this.aspectOf(name) === null ? "0" : "1";
    }
    if (key === this.builtKey) return;
    this.builtKey = key;
    this.clear();
    for (const spec of stages) {
      const items = layoutSkyline(spec.layout, (name) => this.aspectOf(name), spec.sparse, FAR_TILE);
      const pools = new Map<string, NamedPool>();
      for (const item of items) {
        if (pools.has(item.name)) continue;
        const made = this.makePool(item.name, SKYLINE_ROWS[spec.row].order);
        if (made !== null) pools.set(item.name, made);
      }
      this.groups.push({ spec, items, pools });
    }
  }

  private makePool(name: string, order: number): NamedPool | null {
    const material = new MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: DoubleSide,
    });
    let geometry: BufferGeometry | null = null;
    let model: LoadedModel | null = null;
    if (isCutout(name)) {
      material.map = this.cutouts.get(name) ?? null;
    } else {
      model = this.models.get(name) ?? null;
      if (model === null) {
        material.dispose();
        return null;
      }
      // origem no centro da base, para a placa em pé no horizonte
      geometry = model.merged.clone().translate(-(model.box.min.x + model.box.max.x) / 2, -model.box.min.y, 0);
    }
    const pool = new InstancePool(geometry ?? this.plane, material, POOL_CAPACITY);
    pool.mesh.renderOrder = order;
    this.group.add(pool.mesh);
    return { pool, material, geometry, model };
  }

  /**
   * `distance`: caminho voado; `green` e `solar`: parcelas 0..1 do trecho. Estágio a estágio, as peças
   * que caem na tela viram instâncias; fora da tela ou com a opacidade zerada, nada é pedido ao desenho.
   */
  update(p: ScenePalette, camX: number, distance: number, green: number, solar: number): void {
    // escondida (grupo invisível): nada a montar; o primeiro quadro visível refaz tudo
    if (!this.visible) return;
    this.sync();
    const opacity = skylineOpacitiesInto(this.opacity, green, solar);
    for (const stage of this.groups) {
      const { spec, items, pools } = stage;
      const alpha = opacity[spec.stage];
      const show = alpha > 0.01;
      const far = spec.stage === "industrial" ? p.cityFar : spec.stage === "green" ? p.forestFar : p.solarFar;
      for (const entry of pools.values()) {
        entry.pool.begin();
        entry.material.opacity = alpha;
      }
      if (show) {
        const row = SKYLINE_ROWS[spec.row];
        const offset = skylineOffset(spec.row, camX, distance);
        const k = row.z / FOV; // pixel de referência -> mundo, nessa profundidade
        const bottomPx = HORIZON_Y + BASE_DROP_PX;
        for (const item of items) {
          const entry = pools.get(item.name);
          if (entry === undefined) continue;
          const left = skylineScreenLeft(item.left, item.width, offset);
          if (left === null) continue;
          const worldW = item.width * k;
          const worldH = item.height * k;
          const point = skyWorldPointInto(this.point, camX, left + item.width / 2, bottomPx, row.z);
          // recorte: cor própria com o ar por cima; modelo: cor única do estágio, também com o ar por cima
          if (entry.model === null) this.base.copy(this.white);
          else this.base.copy(far);
          this.tint.copy(this.base).lerp(p.skyHorizon, spec.haze);
          if (entry.model === null) {
            entry.pool.add(point.x, point.y + worldH / 2, -row.z, worldW, worldH, 1, this.tint);
          } else {
            const s = worldH / entry.model.height;
            entry.pool.add(point.x, point.y, -row.z, s, s, s * FLAT_DEPTH, this.tint);
          }
        }
      }
      for (const entry of pools.values()) entry.pool.end();
    }
  }

  private clear(): void {
    for (const stage of this.groups) {
      for (const entry of stage.pools.values()) {
        this.group.remove(entry.pool.mesh);
        entry.pool.dispose();
        entry.material.dispose(); // a textura é da biblioteca
        entry.geometry?.dispose();
      }
    }
    this.groups = [];
    this.builtKey = "";
  }

  dispose(): void {
    this.clear();
    this.plane.dispose();
  }
}
