/**
 * Avião em aquarela com o piloto montado, como `PaintedPlanes.painted` + `mount_pilot` do Python:
 * a ilustração do avião recebe a cor e a estampa só no papel cru (máscara `_papel`), e o piloto
 * de costas (pele e roupa recoloridas, cabelo tingido, aparelho auditivo) entra recortado nos 66%
 * de cima, centrado perto do cockpit. O resultado é um canvas para `PlaneActor.setPaintedSprite`.
 */

import { PLANE_PATTERN_KEYS, UNSELECTED, colorValue } from "../content";
import { pyRound } from "../rules/util";
import type { Color as Rgb } from "../rules/util";
import { blitOver, grayscale, paintPlane, recolorWatercolor, tintHair } from "./paintedPixels";
import { drawPlanePattern } from "./planeTexture";
import type { PlaneLook } from "./sceneConfig";

type Look = Readonly<Record<string, string>>;
type Layer = { file: string; x: number } | null;

/** O que importa de `piloto.json` (gerado por tools/exportar_piloto_voo.py). */
export interface PilotManifest {
  largura: number;
  altura: number;
  altura_corte: number;
  skin_key: Rgb;
  shirt_key: Rgb;
  cabelo: Readonly<Record<string, { tras: string | null; frente: string | null }>>;
  pecas_separadas: Readonly<Record<string, { tras: string | null; frente: string | null }>>;
  fallbacks: { pele_sem_escolha: Rgb; roupa_sem_escolha_ou_desconhecida: Rgb; cor_cabelo_sem_escolha: Rgb };
  tabelas: Readonly<Record<"pele" | "roupa" | "cor_cabelo", Readonly<Record<string, Rgb | null>>>>;
  mobilidade?: Readonly<
    Record<string, { padding: number; camada: string; ordem: "atras" | "frente"; deslocamento?: number }>
  >;
}

/** Cores e camadas do piloto em voo para a escolha `look` (a mesma regra de `PaintedPilot.compose`). */
export interface PilotRecipe {
  skin: Rgb;
  shirt: Rgb;
  hair: Rgb;
  padding: number;
  back: Layer[];
  front: { file: string; x: number; tint: Rgb | null }[];
}

function pick(table: Readonly<Record<string, Rgb | null>>, key: string | undefined): Rgb | null {
  return key === undefined ? null : (table[key] ?? null);
}

export function pilotRecipe(manifest: PilotManifest, look: Look): PilotRecipe {
  const t = manifest.tabelas;
  const f = manifest.fallbacks;
  const skinKey = look.pele ?? UNSELECTED;
  const skin = skinKey === UNSELECTED ? f.pele_sem_escolha : (pick(t.pele, skinKey) ?? f.pele_sem_escolha);
  const shirt = pick(t.roupa, look.roupa ?? "papel") ?? f.roupa_sem_escolha_ou_desconhecida;
  const hairColorKey = look.cor_cabelo ?? UNSELECTED;
  const hair =
    hairColorKey === UNSELECTED
      ? f.cor_cabelo_sem_escolha
      : (pick(t.cor_cabelo, hairColorKey) ?? f.cor_cabelo_sem_escolha);

  const device = look.cadeira === "sim" ? "cadeira" : look.andador === "sim" ? "andador" : null;
  const mobility = device === null ? undefined : manifest.mobilidade?.[device];
  const padding = mobility?.padding ?? 0;
  const shift = mobility?.deslocamento ?? padding;
  const back: Layer[] = [];
  const front: PilotRecipe["front"] = [];
  if (mobility !== undefined && mobility.ordem === "atras") back.push({ file: mobility.camada, x: 0 });

  const style = manifest.cabelo[look.cabelo ?? UNSELECTED];
  if (style?.tras) back.push({ file: style.tras, x: shift });
  if (style?.frente) front.push({ file: style.frente, x: shift, tint: hair });
  const aid = manifest.pecas_separadas.aparelho;
  if (look.aparelho === "sim" && aid?.frente) front.push({ file: aid.frente, x: shift, tint: null });
  if (mobility !== undefined && mobility.ordem === "frente") front.push({ file: mobility.camada, x: 0, tint: null });
  return { skin, shirt, hair, padding, back, front };
}

/** Onde o piloto (já recortado) entra no avião: retângulo em pixels da ilustração. */
export function pilotMount(
  plane: string,
  planeWidth: number,
  planeHeight: number,
  pilotWidth: number,
  pilotHeight: number,
): { x: number; y: number; width: number; height: number } {
  const share = plane === "bis14" ? 0.32 : 0.36;
  const height = Math.max(12, pyRound(planeHeight * share));
  const width = Math.max(8, pyRound((pilotWidth * height) / Math.max(1, pilotHeight)));
  const x = pyRound(planeWidth * 0.5) - Math.floor(width / 2);
  const y = pyRound(planeHeight * (plane === "crane" ? 0.24 : 0.12));
  return { x, y, width, height };
}

/** Estampa do papel, ou null para "liso" (ou desconhecida). */
export function planePattern(pattern: string): string | null {
  return pattern !== "liso" && PLANE_PATTERN_KEYS.includes(pattern) ? pattern : null;
}

interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (g === null) throw new Error("canvas 2D indisponível");
  return [canvas, g];
}

function toCanvas(p: Pixels): HTMLCanvasElement {
  const [canvas, g] = canvasOf(p.width, p.height);
  g.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
  return canvas;
}

/** Desloca uma camada para dentro de um quadro mais largo (o piloto com cadeira ou andador). */
export function placed(p: Pixels, width: number, x: number): Uint8ClampedArray {
  if (p.width === width && x === 0) return p.data;
  const out = new Uint8ClampedArray(width * p.height * 4);
  for (let y = 0; y < p.height; y++) {
    const row = p.data.subarray(y * p.width * 4, (y + 1) * p.width * 4);
    out.set(row.subarray(0, Math.max(0, Math.min(p.width, width - x)) * 4), (y * width + x) * 4);
  }
  return out;
}

export class PaintedPlaneArt {
  private manifest: Promise<PilotManifest | null> | null = null;
  private readonly images = new Map<string, Promise<Pixels | null>>();

  constructor(private readonly baseUrl: string = `${import.meta.env.BASE_URL}art/voo/`) {}

  private pixels(path: string): Promise<Pixels | null> {
    let job = this.images.get(path);
    if (job === undefined) {
      job = fetch(`${this.baseUrl}${path}`)
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`${r.status} ${path}`))))
        .then((blob) => createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" }))
        .then((bitmap) => {
          const [, g] = canvasOf(bitmap.width, bitmap.height);
          g.drawImage(bitmap, 0, 0);
          bitmap.close();
          return {
            width: g.canvas.width,
            height: g.canvas.height,
            data: g.getImageData(0, 0, g.canvas.width, g.canvas.height).data,
          };
        })
        .catch((error: unknown) => {
          console.warn(`Desenho ${path} não carregou.`, error);
          return null;
        });
      this.images.set(path, job);
    }
    return job;
  }

  private pilotManifest(): Promise<PilotManifest | null> {
    this.manifest ??= fetch(`${this.baseUrl}piloto/piloto.json`)
      .then((r) => (r.ok ? (r.json() as Promise<PilotManifest>) : null))
      .catch(() => null);
    return this.manifest;
  }

  /** Piloto de costas, recortado nos 66% de cima; null se faltar alguma camada. */
  private async pilot(look: Look): Promise<Pixels | null> {
    const manifest = await this.pilotManifest();
    if (manifest === null) return null;
    const recipe = pilotRecipe(manifest, look);
    const [base, masks] = await Promise.all([
      this.pixels("piloto/piloto_base.webp"),
      this.pixels("piloto/piloto_mascaras.webp"),
    ]);
    if (base === null || masks === null) return null;
    const layerFiles = [
      ...recipe.back.flatMap((l) => (l === null ? [] : [l.file])),
      ...recipe.front.map((l) => l.file),
    ];
    const layers = await Promise.all(layerFiles.map((file) => this.pixels(`piloto/${file}`)));
    if (layers.some((l) => l === null)) return null;

    const skinMask = new Uint8ClampedArray(base.data.length);
    const shirtMask = new Uint8ClampedArray(base.data.length);
    for (let i = 0; i < base.data.length; i += 4) {
      skinMask.fill(masks.data[i] ?? 0, i, i + 4);
      shirtMask.fill(masks.data[i + 1] ?? 0, i, i + 4);
    }
    const body = recolorWatercolor(
      base.data,
      grayscale(base.data),
      skinMask,
      shirtMask,
      recipe.skin,
      recipe.shirt,
      manifest.skin_key,
      manifest.shirt_key,
    );

    const width = base.width + 2 * recipe.padding;
    const height = base.height;
    const out = new Uint8ClampedArray(width * height * 4);
    let next = 0;
    for (const layer of recipe.back) {
      if (layer === null) continue;
      const art = layers[next++] as Pixels;
      blitOver(out, placed(art, width, layer.x));
    }
    blitOver(out, placed({ width: base.width, height, data: body }, width, recipe.padding));
    for (const layer of recipe.front) {
      const art = layers[next++] as Pixels;
      const data = layer.tint === null ? art.data : tintHair(art.data, layer.tint);
      blitOver(out, placed({ ...art, data }, width, layer.x));
    }
    const cut = Math.min(height, manifest.altura_corte);
    return { width, height: cut, data: out.subarray(0, width * cut * 4) };
  }

  /** Avião pintado com a cor, a estampa e o piloto; null se faltar algum desenho (fica o 3D). */
  async compose(plane: PlaneLook, look: Look): Promise<HTMLCanvasElement | null> {
    const [base, paper, pilot] = await Promise.all([
      this.pixels(`aviao_${plane.model}.webp`),
      this.pixels(`aviao_${plane.model}_papel.webp`),
      this.pilot(look),
    ]);
    if (base === null || paper === null || pilot === null) return null;
    const color = colorValue(plane.color);
    const pattern = planePattern(plane.pattern);
    let fill: Uint8ClampedArray | null = null;
    if (pattern !== null) {
      // a imagem da estampa (a mesma do Python) esticada sobre o avião e multiplicada no papel;
      // se ela não chegar, vale o desenho aproximado feito no código
      const image = await this.pixels(`../estampas/${pattern}.webp`);
      let tile: HTMLCanvasElement;
      if (image !== null) {
        tile = toCanvas(image);
      } else {
        const [drawn, g] = canvasOf(256, 256);
        drawPlanePattern(g, pattern, "#ffffff");
        tile = drawn;
      }
      const [, scaled] = canvasOf(base.width, base.height);
      scaled.imageSmoothingQuality = "high";
      scaled.drawImage(tile, 0, 0, base.width, base.height);
      fill = scaled.getImageData(0, 0, base.width, base.height).data;
    }
    const painted = paintPlane(base.data, paper.data, color === null ? null : [color[0], color[1], color[2]], fill);
    const [canvas, g] = canvasOf(base.width, base.height);
    g.putImageData(new ImageData(new Uint8ClampedArray(painted), base.width, base.height), 0, 0);
    const spot = pilotMount(plane.model, base.width, base.height, pilot.width, pilot.height);
    g.imageSmoothingQuality = "high";
    g.drawImage(toCanvas(pilot), spot.x, spot.y, spot.width, spot.height);
    return canvas;
  }
}
