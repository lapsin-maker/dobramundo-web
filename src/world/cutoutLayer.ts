/**
 * Recortes de papel do cenário: cada desenho da era final vira uma placa em pé (textura com
 * transparência, base no chão), desenhada em instâncias, uma malha por desenho e todos com a mesma
 * geometria. O material é toon, como o dos modelos; o contorno a lápis vem do passe de pós-
 * processamento (o recorte escreve profundidade) ou, sem ele e em alto contraste, de uma placa
 * maior e escura logo atrás.
 */

import { Color, DoubleSide, Group, MeshBasicMaterial, MeshToonMaterial, PlaneGeometry } from "three";
import type { DataTexture } from "three";
import { PENCIL_COLOR } from "./contrast";
import type { Color as Rgb } from "../rules/util";
import type { CutoutLibrary } from "./cutoutLibrary";
import { cutoutAspect } from "./cutouts";
import { InstancePool } from "./instancePool";

const POOL_SIZE = 48;
const OUTLINE_SCALE = 1.05;
/** Corte do canal alfa: a borda do desenho fica nítida e o recorte escreve profundidade. */
const ALPHA_CUT = 0.5;

interface Entry {
  pool: InstancePool;
  material: MeshToonMaterial;
  outline: MeshBasicMaterial;
}

export class CutoutLayer {
  readonly group = new Group();
  private readonly geometry = new PlaneGeometry(1, 1);
  private readonly entries = new Map<string, Entry>();
  private readonly outlineColor = new Color();
  private outlinesWanted = false;

  constructor(
    private readonly library: CutoutLibrary,
    private readonly gradient: DataTexture,
  ) {
    this.setOutline(false, PENCIL_COLOR);
  }

  has(name: string): boolean {
    return this.library.has(name);
  }

  /** Alto contraste e sem passe a lápis: liga o contorno de placa escura (cor `edge`, sRGB 0..255) atrás de cada recorte. */
  setOutline(visible: boolean, edge: Rgb): void {
    this.outlinesWanted = visible;
    this.outlineColor.setRGB(edge[0] / 255, edge[1] / 255, edge[2] / 255, "srgb");
    for (const entry of this.entries.values()) entry.outline.color.copy(this.outlineColor);
  }

  private entry(name: string): Entry | undefined {
    const existing = this.entries.get(name);
    if (existing !== undefined) return existing;
    const texture = this.library.get(name);
    if (texture === undefined) return undefined;
    const material = new MeshToonMaterial({
      map: texture,
      gradientMap: this.gradient,
      alphaTest: ALPHA_CUT,
      side: DoubleSide,
    });
    const outline = new MeshBasicMaterial({
      map: texture,
      alphaTest: ALPHA_CUT,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    });
    const pool = new InstancePool(this.geometry, material, POOL_SIZE, outline, OUTLINE_SCALE);
    const entry: Entry = { pool, material, outline };
    outline.color.copy(this.outlineColor);
    this.entries.set(name, entry);
    this.group.add(pool.mesh);
    if (pool.outline !== null) this.group.add(pool.outline);
    return entry;
  }

  begin(): void {
    for (const entry of this.entries.values()) entry.pool.begin();
  }

  /** Um recorte de `height` (já com o crescimento) em x, z (cena: z negativo), de frente ou espelhado. */
  add(name: string, x: number, z: number, height: number, color: Color, mirror: boolean): void {
    const entry = this.entry(name);
    if (entry === undefined) return;
    // mesma conta de `cutoutExtent`, sem criar objeto por instância
    // espelhar = virar meia-volta: o material é de dois lados e a normal volta para a câmera
    entry.pool.add(x, height / 2, z, height * cutoutAspect(name), height, 1, color, mirror ? Math.PI : 0);
  }

  end(): void {
    for (const entry of this.entries.values()) {
      entry.pool.end();
      if (entry.pool.outline !== null) entry.pool.outline.visible = this.outlinesWanted && entry.pool.count > 0;
    }
  }

  dispose(): void {
    for (const entry of this.entries.values()) {
      entry.pool.dispose(); // a textura é da biblioteca
      entry.material.dispose();
      entry.outline.dispose();
    }
    this.entries.clear();
    this.geometry.dispose();
  }
}
