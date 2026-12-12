/**
 * Pista e margens. Na Amazônia a pista é o rio (Rio Negro); na Caatinga, uma estrada de terra
 * sobre o leito seco; nos demais biomas, uma faixa de estrada. O chão é malha real com textura
 * de aquarela que rola com a distância percorrida. As margens usam os modelos low-poly do
 * bioma (GLB em instâncias), na ordem e com o crescimento de cada trecho (World.segmentGreen /
 * segmentSolar): fábricas -> mata -> cidade solarpunk. Se nenhum GLB do bioma estiver
 * disponível, as margens caem nas silhuetas procedurais.
 *
 * Com as aquarelas do voo (`setPaintedGround`), o chão passa a ser pintado como no Python: o rio
 * com o Negro à esquerda e o Solimões à direita, o sertão em solo, as margens em capim ou solo.
 */

import {
  Color,
  DoubleSide,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
} from "three";
import type { DataTexture, Texture } from "three";
import type { Biome } from "../content";
import type { Color as RgbColor } from "../rules/util";
import { LANE_WIDTH, MARGIN_X, MID_ROW_X, ROAD_WIDTH } from "../rules/config";
import { World } from "../rules/world";
import { CutoutLayer } from "./cutoutLayer";
import type { CutoutLibrary } from "./cutoutLibrary";
import { isCutout } from "./cutouts";
import { InstancePool } from "./instancePool";
import type { ModelLibrary } from "./modelLibrary";
import type { ScenePalette } from "./palette";
import { modelsForBiome, segmentPlacementsInto } from "./sceneryPlan";
import type { Placement } from "./sceneryPlan";
import { factoryGeometry, stiltHouseGeometry, treeGeometry } from "./shapes";
import { RIVER_ENCOUNTER, RIVER_NEGRO, riverMeeting } from "./riverMeeting";
import { drawWatercolor, toRepeatTexture } from "./textures";
import { groundCopy, groundOffset, paintedRiverMaterial, updatePaintedRiver } from "./paintedGround";
import type { GroundSet } from "./paintedGround";

const TRACK_NEAR = -120; // começa um pouco atrás da câmera
const TRACK_FAR = 3300;
const TRACK_LENGTH = TRACK_FAR - TRACK_NEAR;
const RIVER_HALF = 640;
const BANK_REACH = 9000;
const MODEL_POOL = 64;
const NO_TAGS: readonly string[] = [];
// A cor do material multiplica a textura da água: misturar até o fim apagaria a água (o Negro ficaria
// preto). No 3D o encontro vai até a metade do caminho; a linha entre as duas águas continua nítida.
const MEETING_RIGHT = 0.5;
const MEETING_LEFT = 0.4;

/** Mistura determinística 0..1 a partir de um inteiro (para jitter estável por trecho). */
export function hash01(n: number, salt: number): number {
  let h = Math.imul(n | 0, 0x27d4eb2d) ^ Math.imul(salt | 0, 0x165667b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Distância lateral de cada fileira: a de fundo e a da borda, sempre fora da pista (ou do rio). */
export function rowOffset(row: "mid" | "margin", half: number): number {
  return row === "mid" ? Math.max(MID_ROW_X, half + 90) : Math.max(MARGIN_X, half + 30);
}

interface Slot {
  side: number;
  row: number;
}
const SLOTS: readonly Slot[] = [
  { side: -1, row: 0 },
  { side: 1, row: 0 },
  { side: -1, row: 1 },
  { side: 1, row: 1 },
];

/** Quanto a peça afunda no chão enquanto cresce (fração `f` de 0 a 1). */
function sunk(f: number): number {
  return -(1 - f) * 90;
}

export class Track {
  readonly group = new Group();
  private readonly surface: Mesh;
  /** Metade direita do rio (encontro das águas); null fora da Amazônia. */
  private readonly surfaceRight: Mesh | null = null;
  private readonly banks: Mesh[] = [];
  private readonly shore: Mesh[] = [];
  private readonly surfaceTexture: Texture;
  private readonly bankTexture: Texture;
  private readonly treePool: InstancePool;
  private readonly factoryPool: InstancePool;
  private readonly housePool: InstancePool;
  private readonly modelPools = new Map<string, InstancePool>();
  private readonly modelMaterial: MeshToonMaterial;
  private readonly cutoutLayer: CutoutLayer | null;
  private readonly wanted: readonly string[];
  private readonly placements: Placement[] = [];
  private readonly river: boolean;
  private readonly half: number;
  private readonly tile: number;
  private readonly bankTile = 520;
  private readonly tint = new Color();
  private readonly target = new Color();
  private readonly white = new Color(1, 1, 1);
  private propsVisible = true;
  /** Pools das margens já vazios com as margens escondidas: nada a refazer até voltarem a aparecer. */
  private propsCleared = false;
  /** Modelo ou recorte disponível (as bibliotecas são fixas por pista). */
  private readonly hasPiece: (name: string) => boolean;
  /** Cópias das texturas pintadas (esquerda, direita do rio, margens), ou null no chão desenhado. */
  private painted: { mesh: Mesh; texture: Texture | null; bankTexture: Texture | null } | null = null;
  private reducedMotion = false;

  constructor(
    private readonly biome: Biome,
    gradient: DataTexture,
    anisotropy: number,
    private readonly library: ModelLibrary | null = null,
    cutouts: CutoutLibrary | null = null,
  ) {
    this.river = biome.river;
    this.half = biome.river ? RIVER_HALF : ROAD_WIDTH / 2;
    this.tile = biome.river ? 640 : 800;
    this.wanted = modelsForBiome(biome);

    const dryland = biome.key === "caatinga";
    const laneCenters = [-1, 0, 1].map((lane) => 0.5 + (lane * LANE_WIDTH) / (this.half * 2));
    const surfaceCanvas = drawWatercolor(
      biome.river
        ? { size: 1024, blobs: 190, radius: 0.09, stretch: 3.2, seed: 7, base: 165, contrast: 95 }
        : {
            size: 512,
            blobs: dryland ? 90 : 70,
            radius: 0.1,
            stretch: 1.3,
            seed: 7,
            base: dryland ? 186 : 190,
            contrast: dryland ? 52 : 38,
            laneLines: [0.5 - LANE_WIDTH / 2 / (this.half * 2), 0.5 + LANE_WIDTH / 2 / (this.half * 2)],
            ...(dryland ? { cracks: 26, ruts: laneCenters.flatMap((c) => [c - 0.03, c + 0.03]), pebbles: 160 } : {}),
          },
    );
    this.surfaceTexture = toRepeatTexture(surfaceCanvas, anisotropy);
    this.surfaceTexture.repeat.set(biome.river ? (this.half * 2) / this.tile : 1, TRACK_LENGTH / this.tile);
    const surfaceCenter = -(TRACK_FAR + TRACK_NEAR) / 2;
    if (biome.river) {
      // o rio tem duas metades com a mesma textura, para o encontro das águas colorir cada lado
      const half = (side: number): Mesh => {
        const geometry = new PlaneGeometry(this.half, TRACK_LENGTH).rotateX(-Math.PI / 2);
        const uv = geometry.getAttribute("uv");
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + side * 0.5);
        const mesh = new Mesh(geometry, new MeshBasicMaterial({ map: this.surfaceTexture, color: 0xffffff }));
        mesh.position.set((side - 0.5) * this.half, 0, surfaceCenter);
        mesh.renderOrder = -10;
        mesh.frustumCulled = false;
        this.group.add(mesh);
        return mesh;
      };
      this.surface = half(0);
      this.surfaceRight = half(1);
    } else {
      this.surface = new Mesh(
        new PlaneGeometry(this.half * 2, TRACK_LENGTH).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ map: this.surfaceTexture, color: 0xffffff }),
      );
      this.surface.position.set(0, 0, surfaceCenter);
      this.surface.renderOrder = -10;
      this.surface.frustumCulled = false;
      this.group.add(this.surface);
    }

    const bankCanvas = drawWatercolor({
      size: 512,
      blobs: 110,
      radius: 0.08,
      stretch: 1.4,
      seed: 19,
      base: 176,
      contrast: 70,
      ...(dryland ? { cracks: 44, pebbles: 220 } : {}),
    });
    this.bankTexture = toRepeatTexture(bankCanvas, anisotropy);
    this.bankTexture.repeat.set(BANK_REACH / this.bankTile, TRACK_LENGTH / this.bankTile);
    for (const side of [-1, 1]) {
      const bank = new Mesh(
        new PlaneGeometry(BANK_REACH, TRACK_LENGTH).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ map: this.bankTexture, color: 0xffffff }),
      );
      bank.position.set(side * (this.half + BANK_REACH / 2), 0.2, -(TRACK_FAR + TRACK_NEAR) / 2);
      bank.renderOrder = -11;
      bank.frustumCulled = false;
      this.banks.push(bank);
      this.group.add(bank);
      // faixa de margem mais escura, junto da água (ou da estrada)
      const shore = new Mesh(
        new PlaneGeometry(46, TRACK_LENGTH).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide }),
      );
      shore.position.set(side * (this.half + 12), 0.5, -(TRACK_FAR + TRACK_NEAR) / 2);
      shore.frustumCulled = false;
      this.shore.push(shore);
      this.group.add(shore);
    }

    const toon = (): MeshToonMaterial => new MeshToonMaterial({ vertexColors: true, gradientMap: gradient });
    this.treePool = new InstancePool(treeGeometry(), toon(), 64);
    this.factoryPool = new InstancePool(factoryGeometry(), toon(), 64);
    this.housePool = new InstancePool(stiltHouseGeometry(), toon(), 64);
    this.group.add(this.treePool.mesh, this.factoryPool.mesh, this.housePool.mesh);
    this.modelMaterial = new MeshToonMaterial({ vertexColors: true, gradientMap: gradient, side: DoubleSide });
    this.cutoutLayer = cutouts === null ? null : new CutoutLayer(cutouts, gradient);
    if (this.cutoutLayer !== null) this.group.add(this.cutoutLayer.group);
    const cutoutLayer = this.cutoutLayer;
    this.hasPiece = (name) => library?.has(name) === true || (cutoutLayer !== null && cutoutLayer.has(name));
  }

  /** Contorno de placa dos recortes: alto contraste sem o passe a lápis (com o passe, o contorno vem dele). */
  setCutoutOutline(visible: boolean, edge: RgbColor): void {
    this.cutoutLayer?.setOutline(visible, edge);
  }

  setPropsVisible(visible: boolean): void {
    this.propsVisible = visible;
    if (visible) this.propsCleared = false;
  }

  /** Meia largura da pista (ou do rio), em unidades do mundo. */
  get halfWidth(): number {
    return this.half;
  }

  /**
   * Liga o chão pintado (texturas das aquarelas) ou volta ao desenhado no código (null). No rio, uma
   * superfície única com a emenda ondulada entre o Negro e o Solimões e margens de capim; no sertão,
   * um só chão de solo de ponta a ponta (sem a borda reta da estrada).
   */
  setPaintedGround(set: GroundSet | null): void {
    this.releasePainted();
    const normal = set === null;
    this.surface.visible = normal;
    if (this.surfaceRight !== null) this.surfaceRight.visible = normal;
    for (const shore of this.shore) shore.visible = normal;
    for (const bank of this.banks) bank.visible = normal || this.river;
    if (set === null) return;
    const center = -(TRACK_FAR + TRACK_NEAR) / 2;
    let mesh: Mesh;
    let texture: Texture | null = null;
    let bankTexture: Texture | null = null;
    if (this.river) {
      const width = this.half * 2;
      mesh = new Mesh(
        new PlaneGeometry(width, TRACK_LENGTH).rotateX(-Math.PI / 2),
        paintedRiverMaterial(set, width, TRACK_LENGTH),
      );
      bankTexture = groundCopy(set.verde, BANK_REACH, TRACK_LENGTH);
      for (const bank of this.banks) {
        const material = bank.material as MeshBasicMaterial;
        material.map = bankTexture;
        material.color.copy(this.white);
        material.needsUpdate = true;
      }
    } else {
      const width = (this.half + BANK_REACH) * 2;
      texture = groundCopy(set.solo, width, TRACK_LENGTH);
      mesh = new Mesh(
        new PlaneGeometry(width, TRACK_LENGTH).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ map: texture }),
      );
    }
    mesh.position.set(0, 0, center);
    mesh.renderOrder = -10;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.painted = { mesh, texture, bankTexture };
  }

  private releasePainted(): void {
    const painted = this.painted;
    if (painted === null) return;
    this.group.remove(painted.mesh);
    painted.mesh.geometry.dispose();
    (painted.mesh.material as Material).dispose();
    painted.texture?.dispose();
    if (painted.bankTexture !== null) {
      painted.bankTexture.dispose();
      for (const bank of this.banks) {
        const material = bank.material as MeshBasicMaterial;
        material.map = this.bankTexture;
        material.needsUpdate = true;
      }
    }
    this.painted = null;
  }

  /** Movimento reduzido: a água não ondula para os lados. */
  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  /** `distance`: avanço total do mundo (World.distance); rola a textura e mantém as margens no lugar. */
  update(p: ScenePalette, world: World, time: number): void {
    const dist = world.distance;
    if (this.painted !== null) {
      this.updatePainted(dist, time);
      this.placeProps(world);
      return;
    }
    const surf = this.surfaceTexture;
    surf.offset.y = ((dist + TRACK_NEAR) / this.tile) % 1;
    // a água respira de leve para os lados; a estrada não
    surf.offset.x = this.river && !this.reducedMotion ? Math.sin(time * 0.35) * 0.012 : 0;
    const surfaceMat = this.surface.material as MeshBasicMaterial;
    const gain = this.river ? 1.9 : 1.35;
    surfaceMat.color.copy(this.river ? p.water : p.road).multiplyScalar(gain);
    if (this.surfaceRight !== null) this.meetRivers(surfaceMat, p, world, gain);

    const bankTex = this.bankTexture;
    bankTex.offset.y = ((dist + TRACK_NEAR) / this.bankTile) % 1;
    for (const bank of this.banks) (bank.material as MeshBasicMaterial).color.copy(p.bank).multiplyScalar(1.45);
    for (const shore of this.shore) (shore.material as MeshBasicMaterial).color.copy(p.bank).multiplyScalar(0.7);

    this.placeProps(world);
  }

  /** Chão pintado: rola com a distância; a cor é a da pintura (a neblina faz o resto). */
  private updatePainted(dist: number, time: number): void {
    const painted = this.painted;
    if (painted === null) return;
    const y = groundOffset(dist + TRACK_NEAR);
    if (this.river) {
      const sway = this.reducedMotion ? 0 : Math.sin(time * 0.35) * 0.012;
      updatePaintedRiver(painted.mesh.material as ShaderMaterial, dist, y, sway);
    }
    painted.texture?.offset.set(0, y);
    painted.bankTexture?.offset.set(0, y);
  }

  /** Encontro das águas: a metade direita vai para a cor do Solimões e a esquerda escurece como o Negro. */
  private meetRivers(leftMat: MeshBasicMaterial, p: ScenePalette, world: World, gain: number): void {
    const meeting = riverMeeting(this.river, world.visual, world.challengeTheme?.decorations ?? NO_TAGS);
    const rightMat = (this.surfaceRight as Mesh).material as MeshBasicMaterial;
    const base = this.tint.copy(p.water).multiplyScalar(gain);
    rightMat.color.copy(base);
    if (meeting.right > 0) {
      this.target.setRGB(RIVER_ENCOUNTER[0] / 255, RIVER_ENCOUNTER[1] / 255, RIVER_ENCOUNTER[2] / 255, SRGBColorSpace);
      rightMat.color.lerp(this.target.multiplyScalar(gain), meeting.right * MEETING_RIGHT);
    }
    if (meeting.left > 0) {
      this.target.setRGB(RIVER_NEGRO[0] / 255, RIVER_NEGRO[1] / 255, RIVER_NEGRO[2] / 255, SRGBColorSpace);
      leftMat.color.lerp(this.target.multiplyScalar(gain), meeting.left * MEETING_LEFT);
    }
  }

  /** Pool do modelo (criado quando o GLB chega), ou undefined se ainda não há. */
  private poolFor(name: string): InstancePool | undefined {
    const existing = this.modelPools.get(name);
    if (existing !== undefined) return existing;
    const model = this.library?.get(name);
    if (model === undefined) return undefined;
    const pool = new InstancePool(model.merged, this.modelMaterial, MODEL_POOL);
    this.modelPools.set(name, pool);
    this.group.add(pool.mesh);
    return pool;
  }

  private placeProps(world: World): void {
    // Escondidas, as margens só precisam ser esvaziadas uma vez.
    if (this.propsCleared) return;
    this.propsCleared = !this.propsVisible;
    for (const pool of this.modelPools.values()) pool.begin();
    this.cutoutLayer?.begin();
    const library = this.library;
    const useModels = this.propsVisible && library !== null && this.wanted.some((name) => library.has(name));
    if (useModels) this.placeModels(world, library);
    for (const pool of this.modelPools.values()) pool.end();
    this.cutoutLayer?.end();
    this.placeProceduralProps(world, this.propsVisible && !useModels);
  }

  private placeModels(world: World, library: ModelLibrary): void {
    const list = this.placements;
    const cutouts = this.cutoutLayer;
    const has = this.hasPiece;
    const segments = world.segments;
    const tags = world.challengeTheme?.decorations ?? NO_TAGS;
    for (let i = 0; i < segments.length; i++) {
      const z = segments[i] as number;
      if (z < 30) continue;
      const seg = world.segmentBase + i;
      const count = segmentPlacementsInto(
        this.biome,
        seg,
        z,
        world.segmentGreen(seg),
        world.segmentSolar(seg),
        has,
        list,
        0,
        tags,
      );
      for (let k = 0; k < count; k++) {
        const item = list[k] as Placement;
        const key = seg * 8 + k * 2 + (item.side > 0 ? 1 : 0);
        const x = item.side * (rowOffset(item.row, this.half) + (hash01(key, 1) - 0.5) * 70);
        const zz = -(z + (item.row === "margin" ? 50 : 0) + hash01(key, 2) * 40);
        if (isCutout(item.model)) {
          // desenho da era final: placa de frente para a câmera; do lado direito, espelhada (como no Python)
          const shade = 0.94 + hash01(key, 5) * 0.12;
          this.tint.setRGB(shade, shade, shade);
          cutouts?.add(item.model, x, zz, item.height * item.grow, this.tint, item.side > 0);
          continue;
        }
        const model = library.get(item.model);
        const pool = this.poolFor(item.model);
        if (model === undefined || pool === undefined) continue;
        const scale = (item.height * item.grow) / model.height;
        // de frente para a câmera, um pouco virado para a pista
        const yaw = -item.side * 0.4 + (hash01(key, 3) - 0.5) * 0.5;
        const tone = 0.9 + hash01(key, 5) * 0.2;
        this.tint.setRGB(tone, tone, tone);
        pool.add(x, 0, zz, scale, scale, scale, this.tint, yaw);
      }
    }
  }

  /** Margens de reserva (silhuetas procedurais), quando não há GLB do bioma. */
  private placeProceduralProps(world: World, active: boolean): void {
    const trees = this.treePool;
    const factories = this.factoryPool;
    const houses = this.housePool;
    trees.begin();
    factories.begin();
    houses.begin();
    if (active) {
      const margin = this.half + 90;
      const segments = world.segments;
      for (let i = 0; i < segments.length; i++) {
        const z = segments[i] as number;
        if (z < 30) continue;
        const seg = world.segmentBase + i;
        const g = world.segmentGreen(seg);
        const s = world.segmentSolar(seg);
        for (let k = 0; k < SLOTS.length; k++) {
          const slot = SLOTS[k] as Slot;
          const key = seg * 8 + k;
          const jitterX = hash01(key, 1);
          const jitterZ = hash01(key, 2);
          const x = slot.side * (margin + slot.row * 260 + jitterX * 120);
          const zz = -(z + jitterZ * 80);
          const sizeVar = 0.85 + hash01(key, 3) * 0.55;
          const solarPick = hash01(key, 4) < 0.55 ? 1 : 0;
          const tone = 0.82 + hash01(key, 5) * 0.3;
          this.tint.setRGB(tone, tone, tone);
          if (slot.row === 0) {
            const factoryF = 1 - g;
            if (factoryF > 0.04)
              factories.add(x, sunk(factoryF), zz, factoryF, factoryF, factoryF, this.white, slot.side * 0.3);
            const treeF = g * (1 - s * solarPick);
            if (treeF > 0.04)
              trees.add(x, sunk(treeF), zz, sizeVar * treeF, sizeVar * treeF, sizeVar * treeF, this.tint);
            const houseF = s * solarPick;
            if (houseF > 0.04) houses.add(x, sunk(houseF), zz, houseF, houseF, houseF, this.white, 0);
          } else {
            // fileira de fundo: a mata está sempre lá, mais alta e densa com o verde
            const f = 0.55 + 0.45 * g;
            trees.add(x, 0, zz, sizeVar * f * 1.2, sizeVar * f * 1.35, sizeVar * f * 1.2, this.tint);
          }
        }
      }
    }
    trees.end();
    factories.end();
    houses.end();
  }

  dispose(): void {
    this.releasePainted();
    this.surfaceTexture.dispose();
    this.bankTexture.dispose();
    for (const pool of [this.treePool, this.factoryPool, this.housePool]) {
      pool.mesh.geometry.dispose();
      (pool.mesh.material as Material).dispose();
      pool.dispose();
    }
    for (const pool of this.modelPools.values()) pool.dispose(); // as geometrias são da biblioteca
    this.modelMaterial.dispose();
    this.cutoutLayer?.dispose();
    const meshes = [
      this.surface,
      ...(this.surfaceRight === null ? [] : [this.surfaceRight]),
      ...this.banks,
      ...this.shore,
    ];
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      (mesh.material as Material).dispose();
    }
  }
}
