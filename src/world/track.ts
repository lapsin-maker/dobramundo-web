/**
 * Pista e margens. Na Amazônia a pista é o rio (Rio Negro) com margens dos lados; nos demais
 * biomas, uma faixa de estrada. O chão é malha real com textura de aquarela que rola com a
 * distância percorrida; as margens têm fileiras de instâncias (fábricas -> mata -> palafitas)
 * que seguem a transformação de cada trecho (World.segmentGreen / segmentSolar).
 */

import { Color, DoubleSide, Group, Material, Mesh, MeshBasicMaterial, MeshToonMaterial, PlaneGeometry } from "three";
import type { DataTexture, Texture } from "three";
import type { Biome } from "../content";
import { LANE_WIDTH, ROAD_WIDTH } from "../rules/config";
import { World } from "../rules/world";
import { InstancePool } from "./instancePool";
import type { ScenePalette } from "./palette";
import { factoryGeometry, stiltHouseGeometry, treeGeometry } from "./shapes";
import { drawWatercolor, toRepeatTexture } from "./textures";

const TRACK_NEAR = -120; // começa um pouco atrás da câmera
const TRACK_FAR = 3300;
const TRACK_LENGTH = TRACK_FAR - TRACK_NEAR;
const RIVER_HALF = 640;
const BANK_REACH = 9000;

/** Mistura determinística 0..1 a partir de um inteiro (para jitter estável por trecho). */
export function hash01(n: number, salt: number): number {
  let h = Math.imul(n | 0, 0x27d4eb2d) ^ Math.imul(salt | 0, 0x165667b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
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

export class Track {
  readonly group = new Group();
  private readonly surface: Mesh;
  private readonly banks: Mesh[] = [];
  private readonly shore: Mesh[] = [];
  private readonly surfaceTexture: Texture;
  private readonly bankTexture: Texture;
  private readonly treePool: InstancePool;
  private readonly factoryPool: InstancePool;
  private readonly housePool: InstancePool;
  private readonly river: boolean;
  private readonly half: number;
  private readonly tile: number;
  private readonly bankTile = 520;
  private readonly tint = new Color();
  private readonly white = new Color(1, 1, 1);
  private propsVisible = true;

  constructor(biome: Biome, gradient: DataTexture, anisotropy: number) {
    this.river = biome.river;
    this.half = biome.river ? RIVER_HALF : ROAD_WIDTH / 2;
    this.tile = biome.river ? 640 : 800;

    const surfaceCanvas = drawWatercolor(
      biome.river
        ? { size: 1024, blobs: 190, radius: 0.09, stretch: 3.2, seed: 7, base: 165, contrast: 95 }
        : {
            size: 512,
            blobs: 70,
            radius: 0.1,
            stretch: 1.3,
            seed: 7,
            base: 190,
            contrast: 38,
            laneLines: [0.5 - LANE_WIDTH / 2 / (this.half * 2), 0.5 + LANE_WIDTH / 2 / (this.half * 2)],
          },
    );
    this.surfaceTexture = toRepeatTexture(surfaceCanvas, anisotropy);
    this.surfaceTexture.repeat.set(biome.river ? (this.half * 2) / this.tile : 1, TRACK_LENGTH / this.tile);
    this.surface = new Mesh(
      new PlaneGeometry(this.half * 2, TRACK_LENGTH).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ map: this.surfaceTexture, color: 0xffffff }),
    );
    this.surface.position.set(0, 0, -(TRACK_FAR + TRACK_NEAR) / 2);
    this.surface.renderOrder = -10;
    this.surface.frustumCulled = false;
    this.group.add(this.surface);

    const bankCanvas = drawWatercolor({
      size: 512,
      blobs: 110,
      radius: 0.08,
      stretch: 1.4,
      seed: 19,
      base: 176,
      contrast: 70,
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
      // faixa de margem mais escura, junto da água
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
  }

  setPropsVisible(visible: boolean): void {
    this.propsVisible = visible;
  }

  /** `distance`: avanço total do mundo (World.distance); rola a textura e mantém as margens no lugar. */
  update(p: ScenePalette, world: World, time: number): void {
    const dist = world.distance;
    const surf = this.surfaceTexture;
    surf.offset.y = ((dist + TRACK_NEAR) / this.tile) % 1;
    // a água respira de leve para os lados; a estrada não
    surf.offset.x = this.river ? Math.sin(time * 0.35) * 0.012 : 0;
    const surfaceMat = this.surface.material as MeshBasicMaterial;
    surfaceMat.color.copy(this.river ? p.water : p.road).multiplyScalar(this.river ? 1.9 : 1.35);

    const bankTex = this.bankTexture;
    bankTex.offset.y = ((dist + TRACK_NEAR) / this.bankTile) % 1;
    for (const bank of this.banks) (bank.material as MeshBasicMaterial).color.copy(p.bank).multiplyScalar(1.45);
    for (const shore of this.shore) (shore.material as MeshBasicMaterial).color.copy(p.bank).multiplyScalar(0.7);

    this.placeProps(world);
  }

  private placeProps(world: World): void {
    const trees = this.treePool;
    const factories = this.factoryPool;
    const houses = this.housePool;
    trees.begin();
    factories.begin();
    houses.begin();
    if (this.propsVisible) {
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
          const sunk = (f: number): number => -(1 - f) * 90;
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
            // fileira de fundo: a mata está sempre lá (Amazônia), mais alta e densa com o verde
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
    this.surfaceTexture.dispose();
    this.bankTexture.dispose();
    for (const pool of [this.treePool, this.factoryPool, this.housePool]) {
      pool.mesh.geometry.dispose();
      (pool.mesh.material as Material).dispose();
      pool.dispose();
    }
    for (const mesh of [this.surface, ...this.banks, ...this.shore]) {
      mesh.geometry.dispose();
      (mesh.material as Material).dispose();
    }
  }
}
