/**
 * Texturas de aquarela geradas por código (sem arquivos): manchas suaves e pinceladas
 * que repetem sem emenda. O layout é puro (testável); o desenho usa canvas 2D.
 */

import {
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from "three";
import { createRng } from "../rules/rng";

export interface Blob {
  /** Centro e raios em fração do tamanho da textura (0..1). */
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** Valor 0..1 (0 escuro, 1 claro) e opacidade. */
  tone: number;
  alpha: number;
}

export interface BlobOptions {
  blobs: number;
  /** Raio médio das manchas, fração do tamanho. */
  radius: number;
  /** Alongamento horizontal das pinceladas (1 = círculo). */
  stretch: number;
  seed: number;
}

/** Sorteia manchas com sementes fixas: mesma entrada, mesmo desenho. */
export function blobLayout(opts: BlobOptions): Blob[] {
  const rng = createRng(opts.seed);
  const list: Blob[] = [];
  for (let i = 0; i < opts.blobs; i++) {
    const r = opts.radius * rng.uniform(0.5, 1.5);
    list.push({
      x: rng.random(),
      y: rng.random(),
      rx: r * opts.stretch,
      ry: r,
      tone: rng.random(),
      alpha: rng.uniform(0.12, 0.34),
    });
  }
  return list;
}

/** Posições da mancha repetidas nas 9 vizinhanças, para a textura fechar sem emenda. */
export function wrapOffsets(blob: Blob): [number, number][] {
  const out: [number, number][] = [];
  for (const dx of [-1, 0, 1]) {
    for (const dy of [-1, 0, 1]) {
      const x = blob.x + dx;
      const y = blob.y + dy;
      if (x + blob.rx >= 0 && x - blob.rx <= 1 && y + blob.ry >= 0 && y - blob.ry <= 1) out.push([x, y]);
    }
  }
  return out;
}

export interface WatercolorOptions extends BlobOptions {
  size: number;
  /** Tom médio (0..255) e amplitude das manchas. */
  base: number;
  contrast: number;
  /** Linhas pontilhadas de faixa (pista): posições em fração da largura. */
  laneLines?: readonly number[];
  /** Rachaduras do leito seco: quantidade de fissuras (0 ou ausente = nenhuma). */
  cracks?: number;
  /** Marcas de roda de terra: posições em fração da largura. */
  ruts?: readonly number[];
  /** Pedrinhas espalhadas. */
  pebbles?: number;
}

/** Fissuras em passeio aleatório, repetidas nas vizinhanças para a textura fechar sem emenda. */
export function crackPaths(count: number, seed: number): [number, number][][] {
  const rng = createRng(seed);
  const paths: [number, number][][] = [];
  for (let i = 0; i < count; i++) {
    let x = rng.random();
    let y = rng.random();
    let angle = rng.uniform(0, Math.PI * 2);
    const path: [number, number][] = [[x, y]];
    const steps = rng.randint(4, 8);
    for (let k = 0; k < steps; k++) {
      angle += rng.uniform(-0.9, 0.9);
      const length = rng.uniform(0.02, 0.06);
      x += Math.cos(angle) * length;
      y += Math.sin(angle) * length;
      path.push([x, y]);
    }
    paths.push(path);
  }
  return paths;
}

function makeCanvas(size: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

/** Desenha a aquarela num canvas (tons de cinza, para o material tingir com a cor do estágio). */
export function drawWatercolor(opts: WatercolorOptions): HTMLCanvasElement {
  const { size } = opts;
  const canvas = makeCanvas(size);
  const g = canvas.getContext("2d");
  if (g === null) return canvas;
  g.fillStyle = `rgb(${opts.base},${opts.base},${opts.base})`;
  g.fillRect(0, 0, size, size);
  for (const blob of blobLayout(opts)) {
    const v = Math.round(opts.base + (blob.tone - 0.5) * 2 * opts.contrast);
    for (const [bx, by] of wrapOffsets(blob)) {
      g.save();
      g.translate(bx * size, by * size);
      g.scale(blob.rx * size, blob.ry * size);
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      grad.addColorStop(0, `rgba(${v},${v},${v},${blob.alpha})`);
      grad.addColorStop(0.7, `rgba(${v},${v},${v},${blob.alpha * 0.55})`);
      grad.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, 1, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }
  if (opts.laneLines) {
    g.fillStyle = "rgba(255,255,255,0.85)";
    for (const lx of opts.laneLines) {
      for (let k = 0; k < 4; k++) g.fillRect(lx * size - 3, (k / 4) * size + size * 0.03, 6, size * 0.12);
    }
  }
  drawDryBed(g, opts);
  return canvas;
}

/** Rachaduras, marcas de roda e pedrinhas (só desenha o que as opções pedem). */
function drawDryBed(g: CanvasRenderingContext2D, opts: WatercolorOptions): void {
  const { size } = opts;
  if (opts.ruts) {
    g.fillStyle = "rgba(60,48,36,0.22)";
    for (const rx of opts.ruts) g.fillRect(rx * size - size * 0.012, 0, size * 0.024, size);
  }
  if (opts.cracks) {
    g.strokeStyle = "rgba(40,28,20,0.55)";
    g.lineWidth = Math.max(1, size / 400);
    g.lineCap = "round";
    for (const path of crackPaths(opts.cracks, opts.seed + 101)) {
      for (const dx of [-1, 0, 1]) {
        for (const dy of [-1, 0, 1]) {
          g.beginPath();
          path.forEach(([px, py], i) => {
            const x = (px + dx) * size;
            const y = (py + dy) * size;
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          });
          g.stroke();
        }
      }
    }
  }
  if (opts.pebbles) {
    const rng = createRng(opts.seed + 202);
    for (let i = 0; i < opts.pebbles; i++) {
      const v = Math.round(opts.base + rng.uniform(-1, 1) * opts.contrast);
      g.fillStyle = `rgba(${v},${v},${v},0.7)`;
      g.beginPath();
      g.ellipse(rng.random() * size, rng.random() * size, rng.uniform(1, 3), rng.uniform(1, 2), 0, 0, Math.PI * 2);
      g.fill();
    }
  }
}

export function toRepeatTexture(canvas: HTMLCanvasElement, anisotropy: number): CanvasTexture {
  const t = new CanvasTexture(canvas);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = anisotropy;
  return t;
}

/** Disco de luz suave (sol e nuvens): branco com borda transparente, tingido pelo material. */
export function softDiscTexture(size = 128): CanvasTexture {
  const canvas = makeCanvas(size);
  const g = canvas.getContext("2d");
  if (g !== null) {
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.45, "rgba(255,255,255,0.75)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  const t = new CanvasTexture(canvas);
  t.wrapS = ClampToEdgeWrapping;
  t.wrapT = ClampToEdgeWrapping;
  t.colorSpace = SRGBColorSpace;
  return t;
}
