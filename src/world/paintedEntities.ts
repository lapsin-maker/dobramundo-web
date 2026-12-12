/**
 * Objetos do voo em aquarela, como na versão Python: resíduos e power-ups são os desenhos de
 * `items_refined` em pé (do tamanho da área de coleta), e os obstáculos são os desenhos de
 * `obstacles_refined` esticados sobre a própria caixa de colisão (o que se vê é o que bate).
 * O material não recebe luz e entra na neblina; no alto contraste, uma placa escura atrás de
 * cada desenho marca a borda.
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
  TextureLoader,
} from "three";
import type { Texture } from "three";
import type { ObstacleKind, ObstacleSpec } from "../content";
import type { Color as Rgb } from "../rules/util";
import { InstancePool } from "./instancePool";

/** Altura do topo dos portões e torres pintados (OBSTACLE_HEIGHT de paper_items.py). */
export const PAINTED_OBSTACLE_HEIGHT = 200;
const POOL_SIZE = 48;
const OUTLINE_SCALE = 1.08;

export type PaintedItem = "papel" | "plastico" | "metal" | "vidro" | "shield" | "magnet" | "repair";
export const PAINTED_ITEMS: readonly PaintedItem[] = [
  "papel",
  "plastico",
  "metal",
  "vidro",
  "shield",
  "magnet",
  "repair",
];
const OBSTACLE_KINDS: readonly ObstacleKind[] = ["low", "gate", "tower"];

export function obstacleArtName(kind: ObstacleKind, solar: boolean): string {
  return `obstaculo_${kind}_${solar ? "solar" : "industrial"}`;
}

export function itemArtName(item: PaintedItem): string {
  return `item_${item}`;
}

/** Faixa de altura que o desenho do obstáculo cobre (a mesma regra do Python). */
export function paintedObstacleSpan(spec: ObstacleSpec): { y0: number; y1: number } {
  if (spec.kind === "low") return { y0: 0, y1: Math.max(1, Math.min(PAINTED_OBSTACLE_HEIGHT, spec.yMax)) };
  if (spec.kind === "gate") {
    return { y0: Math.max(0, Math.min(PAINTED_OBSTACLE_HEIGHT - 1, spec.yMin)), y1: PAINTED_OBSTACLE_HEIGHT };
  }
  return { y0: 0, y1: PAINTED_OBSTACLE_HEIGHT };
}

/** Largura e altura (mundo) de um item cuja maior medida é `size`. */
export function itemExtent(aspect: number, size: number): { width: number; height: number } {
  return aspect >= 1 ? { width: size, height: size / aspect } : { width: size * aspect, height: size };
}

interface Art {
  pool: InstancePool;
  material: MeshBasicMaterial;
  outline: MeshBasicMaterial;
  width: number;
  height: number;
}

/** Decodifica o WebP fora do quadro: sem isso, a decodificação cai no primeiro render que usa a textura. */
function decoded(texture: Texture): Promise<Texture> {
  const image: unknown = texture.image;
  if (typeof HTMLImageElement === "undefined" || !(image instanceof HTMLImageElement)) return Promise.resolve(texture);
  // falha no decode só adia a decodificação para o envio, como antes
  return image.decode().then(
    () => texture,
    () => texture,
  );
}

export class PaintedEntities {
  readonly group = new Group();
  private readonly geometry = new PlaneGeometry(1, 1);
  private readonly arts = new Map<string, Art>();
  private readonly names = this.artNames();
  private disposed = false;
  private readonly outlineColor = new Color(0x1d2a4a);
  private readonly white = new Color(1, 1, 1);
  private loading: Promise<void> | null = null;
  private outlines = false;

  constructor(
    private readonly anisotropy: number = 1,
    private readonly baseUrl: string = `${import.meta.env.BASE_URL}art/voo/`,
    private readonly loader: (url: string) => Promise<Texture> = (url) => new TextureLoader().loadAsync(url),
  ) {}

  /** Carrega os 13 desenhos (7 itens e 6 obstáculos); nunca rejeita. */
  ensure(): Promise<void> {
    this.loading ??= Promise.all(this.names.map((name) => this.one(name))).then(() => undefined);
    return this.loading;
  }

  /** Todos os desenhos chegaram (sem algum, os objetos ficam nos modelos 3D). */
  ready(): boolean {
    return this.arts.size === this.names.length;
  }

  private artNames(): string[] {
    const names = PAINTED_ITEMS.map(itemArtName);
    for (const kind of OBSTACLE_KINDS) for (const solar of [false, true]) names.push(obstacleArtName(kind, solar));
    return names;
  }

  private one(name: string): Promise<void> {
    return this.loader(`${this.baseUrl}${name}.webp`)
      .then(decoded)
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
        const material = new MeshBasicMaterial({
          map: texture,
          side: DoubleSide,
          alphaToCoverage: true,
          alphaTest: 0.2,
          fog: true,
        });
        const outline = new MeshBasicMaterial({
          map: texture,
          color: this.outlineColor,
          side: DoubleSide,
          alphaTest: 0.3,
          fog: false,
          polygonOffset: true,
          polygonOffsetFactor: 2,
          polygonOffsetUnits: 2,
        });
        const pool = new InstancePool(this.geometry, material, POOL_SIZE, outline, OUTLINE_SCALE);
        const extent = itemExtent(image.width / Math.max(1, image.height), 1);
        this.arts.set(name, { pool, material, outline, ...extent });
        this.group.add(pool.mesh);
        if (pool.outline !== null) this.group.add(pool.outline);
      })
      .catch((error: unknown) => console.warn(`Desenho ${name} não carregou; o objeto fica em 3D.`, error));
  }

  /** Alto contraste: placa escura (cor `edge`, sRGB 0..255) atrás de cada desenho. */
  setOutline(visible: boolean, edge: Rgb): void {
    this.outlines = visible;
    this.outlineColor.setRGB(edge[0] / 255, edge[1] / 255, edge[2] / 255, SRGBColorSpace);
    for (const art of this.arts.values()) art.outline.color.copy(this.outlineColor);
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  begin(): void {
    for (const art of this.arts.values()) art.pool.begin();
  }

  /** Item de pé com centro em (x, y, z da cena); `size` é a maior medida no mundo. */
  addItem(item: PaintedItem, x: number, y: number, z: number, size: number, roll = 0): void {
    const art = this.arts.get(itemArtName(item));
    if (art === undefined) return;
    art.pool.add(x, y, z, art.width * size, art.height * size, 1, this.white, 0, 0, roll);
  }

  /** Obstáculo esticado sobre a caixa de colisão (largura da regra, altura de `paintedObstacleSpan`). */
  addObstacle(spec: ObstacleSpec, solar: boolean, x: number, z: number, tint: Color | undefined): void {
    const art = this.arts.get(obstacleArtName(spec.kind, solar));
    if (art === undefined) return;
    const { y0, y1 } = paintedObstacleSpan(spec);
    art.pool.add(x, (y0 + y1) / 2, z, spec.width, y1 - y0, 1, tint ?? this.white);
  }

  end(): void {
    for (const art of this.arts.values()) {
      art.pool.end();
      art.pool.setOutlineVisible(this.outlines && art.pool.count > 0);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.group.clear();
    for (const art of this.arts.values()) {
      art.pool.dispose();
      art.material.map?.dispose();
      art.material.dispose();
      art.outline.dispose();
    }
    this.arts.clear();
    this.geometry.dispose();
  }
}
