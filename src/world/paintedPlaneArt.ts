/**
 * Avião em aquarela com o piloto montado, como `PaintedPlanes.painted` + `mount_pilot` do Python:
 * a ilustração do avião recebe a cor e a estampa só no papel cru (máscara `_papel`), e o piloto
 * de costas (pele e roupa recoloridas, cabelo tingido, aparelho auditivo) entra recortado nos 66%
 * de cima, centrado perto do cockpit. O resultado é um canvas para `PlaneActor.setPaintedSprite`.
 * Nos menus, o avião visto do hangar leva o piloto de frente, inteiro (`menuPilotRecipe`).
 */

import { PLANE_PATTERN_KEYS, UNSELECTED, colorValue } from "../content";
import { pyRound } from "../rules/util";
import type { Color as Rgb } from "../rules/util";
import { blitOver, grayscale, paintPlane, recolorWatercolor, tintHair } from "./paintedPixels";
import { drawPlanePattern } from "./planeTexture";
import type { PlaneLook } from "./sceneConfig";

type Look = Readonly<Record<string, string>>;
type Table = Readonly<Record<string, Rgb | null>>;
type Sides = Readonly<Record<string, { tras: string | null; frente: string | null }>>;

/** Camada do piloto: arquivo, deslocamento no quadro com folga e tom do cabelo (null = como está). */
export interface PilotLayer {
  file: string;
  x: number;
  tint: Rgb | null;
}

/** O que importa de `piloto.json` (gerado por tools/exportar_piloto_voo.py). */
export interface PilotManifest {
  largura: number;
  altura: number;
  altura_corte: number;
  skin_key: Rgb;
  shirt_key: Rgb;
  cabelo: Sides;
  pecas_separadas: Sides;
  fallbacks: { pele_sem_escolha: Rgb; roupa_sem_escolha_ou_desconhecida: Rgb; cor_cabelo_sem_escolha: Rgb };
  tabelas: Readonly<Record<"pele" | "roupa" | "cor_cabelo", Table>>;
  mobilidade?: Readonly<
    Record<string, { padding: number; camada: string; ordem: "atras" | "frente"; deslocamento?: number }>
  >;
}

/** Uma pose do piloto de frente em `piloto_menu.json` (tools/exportar_piloto_menu.py). */
interface MenuPose {
  base: string;
  mascaras: string;
  skin_key: Rgb;
  shirt_key: Rgb;
  cabelo: Sides;
  olhos: Sides;
  oculos: Sides;
  aparelho: Sides;
  acessorios: Sides;
  mobilidade: Readonly<Record<string, { padding: number; camada: string; ordem: "atras" | "frente" }>>;
  deslocamento_x: Readonly<Record<string, number>>;
}

export interface MenuPilotManifest {
  poses: Readonly<Record<"front_standing" | "front_seated", MenuPose>>;
  cores: Readonly<Record<"pele" | "roupa" | "cor_cabelo", Table>>;
  fallbacks: { pele_sem_escolha: Rgb; roupa_desconhecida: Rgb; cor_cabelo_sem_escolha: Rgb };
}

/** Arquivos, cores e camadas do piloto para a escolha `look` (a mesma regra de `PaintedPilot.compose`). */
export interface PilotRecipe {
  /** Base e máscaras (R pele, G roupa), com o caminho a partir de art/. */
  base: string;
  masks: string;
  skinKey: Rgb;
  shirtKey: Rgb;
  skin: Rgb;
  shirt: Rgb;
  hair: Rgb;
  /** Folga de cada lado (cadeira ou andador) e deslocamento da base dentro do quadro. */
  padding: number;
  shift: number;
  back: PilotLayer[];
  front: PilotLayer[];
  /** Linhas da base que ficam (o voo mostra só os 66% de cima); null = todas. */
  cut: number | null;
  /** Sob o boné ou capacete, os penteados presos saem pelos lados em vez de passar sob a aba. */
  hatFit?: { drop: number } | { brim: number; center: number };
}

function pick(table: Table, key: string | undefined): Rgb | null {
  return key === undefined ? null : (table[key] ?? null);
}

function colors(
  tables: Readonly<Record<"pele" | "roupa" | "cor_cabelo", Table>>,
  look: Look,
  fallback: { skin: Rgb; shirt: Rgb; hair: Rgb },
): { skin: Rgb; shirt: Rgb; hair: Rgb } {
  const skinKey = look.pele ?? UNSELECTED;
  const hairKey = look.cor_cabelo ?? UNSELECTED;
  return {
    skin: skinKey === UNSELECTED ? fallback.skin : (pick(tables.pele, skinKey) ?? fallback.skin),
    shirt: pick(tables.roupa, look.roupa ?? "papel") ?? fallback.shirt,
    hair: hairKey === UNSELECTED ? fallback.hair : (pick(tables.cor_cabelo, hairKey) ?? fallback.hair),
  };
}

/** Piloto de costas, sentado no avião durante o voo. */
export function pilotRecipe(manifest: PilotManifest, look: Look): PilotRecipe {
  const f = manifest.fallbacks;
  const tint = colors(manifest.tabelas, look, {
    skin: f.pele_sem_escolha,
    shirt: f.roupa_sem_escolha_ou_desconhecida,
    hair: f.cor_cabelo_sem_escolha,
  });
  const device = look.cadeira === "sim" ? "cadeira" : look.andador === "sim" ? "andador" : null;
  const mobility = device === null ? undefined : manifest.mobilidade?.[device];
  const padding = mobility?.padding ?? 0;
  const shift = mobility?.deslocamento ?? padding;
  const dir = "voo/piloto/";
  const back: PilotLayer[] = [];
  const front: PilotLayer[] = [];
  if (mobility !== undefined && mobility.ordem === "atras")
    back.push({ file: dir + mobility.camada, x: 0, tint: null });
  const style = manifest.cabelo[look.cabelo ?? UNSELECTED];
  if (style?.tras) back.push({ file: dir + style.tras, x: shift, tint: tint.hair });
  if (style?.frente) front.push({ file: dir + style.frente, x: shift, tint: tint.hair });
  const aid = manifest.pecas_separadas.aparelho;
  if (look.aparelho === "sim" && aid?.frente) front.push({ file: dir + aid.frente, x: shift, tint: null });
  if (mobility !== undefined && mobility.ordem === "frente") {
    front.push({ file: dir + mobility.camada, x: 0, tint: null });
  }
  return {
    base: `${dir}piloto_base.webp`,
    masks: `${dir}piloto_mascaras.webp`,
    skinKey: manifest.skin_key,
    shirtKey: manifest.shirt_key,
    ...tint,
    padding,
    shift,
    back,
    front,
    cut: manifest.altura_corte,
  };
}

/** Piloto de frente nos menus: em pé, ou sentado quando usa cadeira de rodas (o andador fica com a pose em pé). */
export function menuPilotRecipe(manifest: MenuPilotManifest, look: Look): PilotRecipe {
  const seated = look.cadeira === "sim";
  const pose = manifest.poses[seated ? "front_seated" : "front_standing"];
  const f = manifest.fallbacks;
  const tint = colors(manifest.cores, look, {
    skin: f.pele_sem_escolha,
    shirt: f.roupa_desconhecida,
    hair: f.cor_cabelo_sem_escolha,
  });
  const device = seated ? "cadeira" : look.andador === "sim" ? "andador" : null;
  const mobility = device === null ? undefined : pose.mobilidade[device];
  const padding = mobility?.padding ?? 0;
  const shift = device !== null && mobility !== undefined ? (pose.deslocamento_x[device] ?? padding) : 0;
  const dir = "menu/piloto/";
  const back: PilotLayer[] = [];
  const front: PilotLayer[] = [];
  const style = pose.cabelo[look.cabelo ?? UNSELECTED];
  const hat = look.acessorio === "bone" || look.acessorio === "capacete";
  const drop = look.cabelo === "puffs" ? 17 : look.cabelo === "chiquinhas" ? 7 : 0;
  if (style?.tras) back.push({ file: dir + style.tras, x: shift, tint: tint.hair });
  if (mobility !== undefined) {
    (mobility.ordem === "atras" ? back : front).push({ file: dir + mobility.camada, x: 0, tint: null });
  }
  if (style?.frente) front.push({ file: dir + style.frente, x: shift, tint: tint.hair });
  const pieces: [Sides, string | undefined][] = [
    [pose.olhos, look.olhos],
    [pose.oculos, look.oculos],
    [pose.aparelho, look.aparelho],
    [pose.acessorios, look.acessorio],
  ];
  for (const [table, key] of pieces) {
    const file = key === undefined ? null : table[key]?.frente;
    if (file) front.push({ file: dir + file, x: shift, tint: null });
  }
  return {
    base: dir + pose.base,
    masks: dir + pose.mascaras,
    skinKey: pose.skin_key,
    shirtKey: pose.shirt_key,
    ...tint,
    padding,
    shift,
    back,
    front,
    cut: null,
    ...(hat ? { hatFit: drop ? { drop } : seated ? { brim: 35, center: 98 } : { brim: 37, center: 120 } } : {}),
  };
}

/** Avião de voo (de cima, piloto de costas) ou do hangar (de frente, piloto de frente). */
export type PlaneView = "flight" | "menu";

/** Onde o piloto entra no avião: retângulo em pixels da ilustração (`mount_pilot` do Python). */
export function pilotMount(
  plane: string,
  view: PlaneView,
  planeWidth: number,
  planeHeight: number,
  pilotWidth: number,
  pilotHeight: number,
): { x: number; y: number; width: number; height: number } {
  const share = view === "menu" ? 0.3 : plane === "bis14" ? 0.32 : 0.36;
  const height = Math.max(12, pyRound(planeHeight * share));
  const width = Math.max(8, pyRound((pilotWidth * height) / Math.max(1, pilotHeight)));
  const x = pyRound(planeWidth * 0.5) - Math.floor(width / 2);
  const top = view === "menu" ? 0.2 : plane === "crane" ? 0.24 : 0.12;
  const y = pyRound(planeHeight * top);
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

interface PilotStrip {
  x: number;
  y: number;
  width: number;
  data: Uint8ClampedArray;
  /** Primeiro e último pixel (exclusivo) visíveis em cada linha. */
  spans: Uint16Array;
}

/** As camadas vêm na ordem da receita (atrás, depois à frente). A base já está recolorida. */
export function composePilot(recipe: PilotRecipe, base: Pixels, layers: readonly Pixels[]): Pixels {
  const strips: PilotStrip[] = [];
  const center = recipe.padding + base.width / 2;
  const cut = recipe.cut ?? base.height;
  let top = cut;
  let bottom = 0;
  let radius = 0;

  const add = (art: Pixels, shift: number, tint: Rgb | null): void => {
    // Só as peças da cabeça têm sobra no alto e nas laterais. A mobilidade já inclui a própria folga.
    const fit = tint === null ? undefined : recipe.hatFit;
    const y = base.height - art.height + (fit && "drop" in fit ? fit.drop : 0);
    const x = shift - (art.height > base.height ? (art.width - base.width) / 2 : 0);
    const hat = fit && "brim" in fit ? fit : null;
    const spans = new Uint16Array((cut - y) * 2);
    let first = cut;
    let last = y;
    for (let row = hat?.brim ?? y; row < cut; row++) {
      const offset = (row - y) * art.width;
      let left = 0;
      let right = art.width;
      if (hat) {
        const half = 65 + Math.round((row - hat.brim) * 0.65);
        left = Math.max(0, shift + hat.center - x - half);
        right = Math.min(right, shift + hat.center - x + half);
      }
      while (left < right && !art.data[(offset + left) * 4 + 3]) left++;
      if (left === right) continue;
      while (!art.data[(offset + right - 1) * 4 + 3]) right--;
      const i = (row - y) * 2;
      spans[i] = left;
      spans[i + 1] = right;
      first = Math.min(first, row);
      last = row + 1;
      radius = Math.max(radius, center - (x + left), x + right - center);
    }
    if (first >= last) return;
    top = Math.min(top, first);
    bottom = Math.max(bottom, last);
    const start = first - y;
    const end = last - y;
    const data = art.data.subarray(start * art.width * 4, end * art.width * 4);
    strips.push({
      x,
      y: first,
      width: art.width,
      data: tint === null ? data : tintHair(data, tint),
      spans: spans.subarray(start * 2, end * 2),
    });
  };

  const draw = (layer: PilotLayer, art: Pixels | undefined): void => {
    if (art) add(art, layer.x, layer.tint);
  };
  recipe.back.forEach((layer, i) => draw(layer, layers[i]));
  add(base, recipe.shift, null);
  recipe.front.forEach((layer, i) => draw(layer, layers[recipe.back.length + i]));

  // A simetria mantém o corpo no mesmo eixo mesmo com um acessório de um lado só.
  const margin = 4;
  const width = (radius + margin) * 2;
  top -= margin;
  const height = (recipe.cut ?? bottom + margin) - top;
  const data = new Uint8ClampedArray(width * height * 4);
  for (const strip of strips) {
    const x = strip.x + width / 2 - center;
    for (let i = 0; i < strip.spans.length; i += 2) {
      const left = strip.spans[i] ?? 0;
      const right = strip.spans[i + 1] ?? 0;
      if (left === right) continue;
      const row = i / 2;
      const src = (row * strip.width + left) * 4;
      const dst = ((strip.y - top + row) * width + x + left) * 4;
      const length = (right - left) * 4;
      blitOver(data.subarray(dst, dst + length), strip.data.subarray(src, src + length));
    }
  }
  return { width, height, data };
}

export class PaintedPlaneArt {
  private readonly manifests = new Map<string, Promise<unknown>>();
  private readonly images = new Map<string, Promise<Pixels | null>>();

  constructor(private readonly baseUrl: string = `${import.meta.env.BASE_URL}art/`) {}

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

  private json<T>(path: string): Promise<T | null> {
    let job = this.manifests.get(path);
    if (job === undefined) {
      job = fetch(`${this.baseUrl}${path}`)
        .then((r) => (r.ok ? (r.json() as Promise<unknown>) : null))
        .catch(() => null);
      this.manifests.set(path, job);
    }
    return job as Promise<T | null>;
  }

  /** Piloto de costas do voo, recortado nos 66% de cima; null se faltar alguma camada. */
  private async pilot(look: Look): Promise<Pixels | null> {
    const manifest = await this.json<PilotManifest>("voo/piloto/piloto.json");
    return manifest === null ? null : this.layered(pilotRecipe(manifest, look));
  }

  /** Piloto de frente dos menus; null se faltar alguma camada. */
  private async menuPilot(look: Look): Promise<Pixels | null> {
    const manifest = await this.json<MenuPilotManifest>("menu/piloto/piloto_menu.json");
    return manifest === null ? null : this.layered(menuPilotRecipe(manifest, look));
  }

  /** O piloto de frente pronto para a tela (editor do piloto); null se faltar algum desenho. */
  async menuPilotCanvas(look: Look): Promise<HTMLCanvasElement | null> {
    const pilot = await this.menuPilot(look);
    return pilot === null ? null : toCanvas(pilot);
  }

  /** Base recolorida entre as camadas de trás e as da frente, como `PaintedPilot.compose`. */
  private async layered(recipe: PilotRecipe): Promise<Pixels | null> {
    const files = [recipe.base, recipe.masks, ...recipe.back.map((l) => l.file), ...recipe.front.map((l) => l.file)];
    const loaded = await Promise.all(files.map((file) => this.pixels(file)));
    if (loaded.some((l) => l === null)) return null;
    const [base, masks, ...layers] = loaded as Pixels[];
    if (base === undefined || masks === undefined) return null;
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
      recipe.skinKey,
      recipe.shirtKey,
    );
    return composePilot(recipe, { width: base.width, height: base.height, data: body }, layers);
  }

  /**
   * Avião pintado com a cor, a estampa e o piloto (sem piloto quando `look` é null); null se faltar
   * algum desenho (o voo fica no 3D e o hangar na prévia desenhada).
   */
  async compose(plane: PlaneLook, look: Look | null, view: PlaneView = "flight"): Promise<HTMLCanvasElement | null> {
    const folder = view === "menu" ? "menu" : "voo";
    const [base, paper, pilot] = await Promise.all([
      this.pixels(`${folder}/aviao_${plane.model}.webp`),
      this.pixels(`${folder}/aviao_${plane.model}_papel.webp`),
      look === null ? null : view === "menu" ? this.menuPilot(look) : this.pilot(look),
    ]);
    if (base === null || paper === null || (look !== null && pilot === null)) return null;
    const color = colorValue(plane.color);
    const pattern = planePattern(plane.pattern);
    let fill: Uint8ClampedArray | null = null;
    if (pattern !== null) {
      // a imagem da estampa (a mesma do Python) esticada sobre o avião e multiplicada no papel;
      // se ela não chegar, vale o desenho aproximado feito no código
      const image = await this.pixels(`estampas/${pattern}.webp`);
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
    if (pilot !== null) {
      const spot = pilotMount(plane.model, view, base.width, base.height, pilot.width, pilot.height);
      g.imageSmoothingQuality = "high";
      g.drawImage(toCanvas(pilot), spot.x, spot.y, spot.width, spot.height);
    }
    return canvas;
  }
}
