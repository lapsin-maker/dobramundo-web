/**
 * Margens pintadas do voo: as 12 peças em aquarela do bioma (casas, porto, árvores, marcos) em pé
 * dos dois lados da pista, nas posições de `paintedPlacements`. Cada peça desbota para a do estágio
 * seguinte no próprio lugar (`paintedStageBlend`) e some devagar ao chegar perto da câmera.
 *
 * O material não recebe luz (a cor é a da pintura) e entra na neblina. A transparência das bordas
 * e das trocas usa alpha-to-coverage, então nada precisa ser ordenado.
 */

import {
  Color,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import type { Texture } from "three";
import { NEAR_CLIP_Z, ROAD_WIDTH } from "../rules/config";
import { clamp, smoothstep } from "../rules/util";
import { placeShore, shoreMaterial } from "./atmosfera";
import { InstancePool } from "./instancePool";
import { loadDecodedTexture } from "./paintedGround";
import { PAINTED_HEIGHTS, paintedPlacements, paintedStageBlendInto } from "./paintedRoute";
import type { PaintedPlacement } from "./paintedRoute";

const PIECES = 12;
const POOL_SIZE = 24;
/** Meia largura da pista na versão Python: as posições das peças são medidas a partir dela. */
const PYTHON_HALF = ROAD_WIDTH / 2;

/** Nome do arquivo da peça `index` do bioma. */
export function bankPieceName(biome: string, index: number): string {
  return `margem_${biome}_${String(index).padStart(2, "0")}`;
}

/** Opacidade de saída perto da câmera (0 no plano de corte, 1 a 55 unidades dele). */
export function nearFade(z: number): number {
  return smoothstep(clamp((z - NEAR_CLIP_Z) / 55, 0, 1));
}

/** Lateral da peça na pista web, que pode ser mais larga que a do Python (o rio). */
export function bankX(pythonX: number, half: number): number {
  return Math.sign(pythonX) * (Math.abs(pythonX) - PYTHON_HALF + half);
}

interface Piece {
  pool: InstancePool;
  material: MeshBasicMaterial;
  aspect: number;
}

/** A opacidade vai no canal vermelho da cor da instância (a cor da pintura não é tingida). */
function opacityMaterial(texture: Texture): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ map: texture, side: DoubleSide, alphaToCoverage: true, fog: true });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      "#if defined( USE_INSTANCING_COLOR )\n  diffuseColor.a *= vColor.r;\n#endif",
    );
  };
  material.customProgramCacheKey = () => "painted-bank";
  return material;
}

export class PaintedBanks {
  readonly group = new Group();
  private readonly geometry = new PlaneGeometry(1, 1);
  private readonly pieces = new Map<string, Piece>();
  private readonly pending = new Map<string, Promise<void>>();
  private readonly failed = new Set<string>();
  private readonly stages: PaintedPlacement[][] = [[], [], []];
  private readonly opacity = new Color();
  private readonly blend: [number, number, number] = [0, 0, 0];
  /** Nomes das peças e da orla por bioma, montados uma vez. */
  private readonly names = new Map<string, { pieces: string[]; shore: string }>();
  private disposed = false;

  constructor(
    private readonly anisotropy: number = 1,
    private readonly baseUrl: string = `${import.meta.env.BASE_URL}art/voo/`,
    private readonly loader: (url: string) => Promise<Texture> = loadDecodedTexture,
  ) {}

  /** Carrega as 12 peças do bioma; nunca rejeita. */
  ensure(biome: string): Promise<void> {
    const jobs = Array.from({ length: PIECES }, (_, i) => this.one(bankPieceName(biome, i)));
    jobs.push(this.one(`margem_${biome}_orla`, true));
    return Promise.all(jobs).then(() => undefined);
  }

  ready(biome: string): boolean {
    for (const name of this.namesFor(biome).pieces) if (!this.pieces.has(name)) return false;
    return true;
  }

  private one(name: string, shore = false): Promise<void> {
    if (this.pieces.has(name) || this.failed.has(name)) return Promise.resolve();
    const running = this.pending.get(name);
    if (running !== undefined) return running;
    const job = this.loader(`${this.baseUrl}${name}.webp`)
      .then((texture) => {
        if (this.disposed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = SRGBColorSpace;
        texture.anisotropy = this.anisotropy;
        texture.minFilter = LinearMipmapLinearFilter;
        texture.magFilter = LinearFilter;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;
        const image = texture.image as { width: number; height: number };
        const material = shore ? shoreMaterial(texture) : opacityMaterial(texture);
        const pool = new InstancePool(this.geometry, material, POOL_SIZE);
        if (shore) pool.mesh.renderOrder = -9;
        this.pieces.set(name, { pool, material, aspect: image.width / Math.max(1, image.height) });
        this.group.add(pool.mesh);
      })
      .catch((error: unknown) => {
        this.failed.add(name);
        console.warn(`Margem ${name} não carregou.`, error);
      })
      .finally(() => this.pending.delete(name));
    this.pending.set(name, job);
    return job;
  }

  private namesFor(biome: string): { pieces: string[]; shore: string } {
    let names = this.names.get(biome);
    if (names === undefined) {
      names = {
        pieces: Array.from({ length: PIECES }, (_, i) => bankPieceName(biome, i)),
        shore: `margem_${biome}_orla`,
      };
      this.names.set(biome, names);
    }
    return names;
  }

  /** Posiciona as peças do quadro; `half` é a meia largura da pista (ou do rio) nesta versão. */
  update(biome: string, distance: number, visual: number, half: number, reduced: boolean): void {
    for (const piece of this.pieces.values()) piece.pool.begin();
    const stages = this.stages;
    for (let s = 0; s < 3; s++) paintedPlacements(distance, s, reduced, biome, stages[s] as PaintedPlacement[]);
    const base = stages[0] as PaintedPlacement[];
    const names = this.namesFor(biome);
    const shore = reduced ? undefined : this.pieces.get(names.shore);
    const blend = this.blend;
    for (let slot = 0; slot < base.length; slot++) {
      const z = (base[slot] as PaintedPlacement).z;
      paintedStageBlendInto(visual, z, blend);
      const a = blend[0];
      const b = blend[1];
      const mix = blend[2];
      const old = (stages[a] as PaintedPlacement[])[slot];
      const next = (stages[b] as PaintedPlacement[])[slot];
      if (old === undefined || next === undefined) continue;
      if (shore !== undefined && Math.abs(old.x) < 1030) {
        placeShore(shore.pool, old, half, biome === "amazonia", (a + mix) / 2, this.opacity);
      }
      if (a === b || old.index === next.index) {
        this.place(names.pieces, old, half, 1);
      } else {
        this.place(names.pieces, old, half, 1 - mix);
        this.place(names.pieces, next, half, mix);
      }
    }
    for (const piece of this.pieces.values()) piece.pool.end();
  }

  private place(names: readonly string[], item: PaintedPlacement, half: number, opacity: number): void {
    const alpha = opacity * nearFade(item.z);
    if (alpha <= 0.01) return;
    const name = names[item.index];
    const piece = name === undefined ? undefined : this.pieces.get(name);
    if (piece === undefined) return;
    const height = PAINTED_HEIGHTS[item.index] ?? 200;
    const width = height * piece.aspect;
    this.opacity.setRGB(alpha, 1, 1);
    // do lado direito a peça é espelhada (meia-volta: o material é de dois lados), como no Python
    piece.pool.add(
      bankX(item.x, half),
      height / 2,
      -item.z,
      width,
      height,
      1,
      this.opacity,
      item.side > 0 ? Math.PI : 0,
    );
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  dispose(): void {
    this.disposed = true;
    for (const piece of this.pieces.values()) {
      piece.pool.dispose();
      piece.material.map?.dispose();
      piece.material.dispose();
    }
    this.pieces.clear();
    this.geometry.dispose();
  }
}
