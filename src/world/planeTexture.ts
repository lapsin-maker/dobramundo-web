/**
 * Padrões do papel do avião em canvas 256x256: primeiro um desenho aproximado e, quando chega, a imagem
 * da estampa (art/estampas, a mesma da versão Python) multiplicada pela cor. O material do avião fica branco.
 */

import { CanvasTexture, ClampToEdgeWrapping, LinearFilter, SRGBColorSpace } from "three";
import { PLANE_PATTERN_KEYS, colorValue } from "../content";
import { createRng } from "../rules/rng";

const SIZE = 256;
export const DEFAULT_PAPER = "#f7f1e3";

/** Cor CSS do papel: a escolhida, ou o branco-papel do estúdio quando "original". */
export function paperCss(colorKey: string): string {
  const c = colorValue(colorKey);
  return c === null ? DEFAULT_PAPER : `rgb(${c.join(",")})`;
}

type Ctx = CanvasRenderingContext2D;

function fill(g: Ctx, color: string): void {
  g.fillStyle = color;
  g.fillRect(0, 0, SIZE, SIZE);
}

function stripes(g: Ctx, angle: number, a: string, b: string, wa: number, wb: number): void {
  g.save();
  g.translate(SIZE / 2, SIZE / 2);
  g.rotate(angle);
  const total = wa + wb;
  for (let x = -SIZE; x < SIZE; x += total) {
    g.fillStyle = a;
    g.fillRect(x, -SIZE, wa, SIZE * 2);
    g.fillStyle = b;
    g.fillRect(x + wa, -SIZE, wb, SIZE * 2);
  }
  g.restore();
}

function dots(g: Ctx, color: string, step: number, radius: number): void {
  g.fillStyle = color;
  for (let y = step / 2; y < SIZE; y += step) {
    for (let x = step / 2; x < SIZE; x += step) {
      g.beginPath();
      g.arc(x, y, radius, 0, Math.PI * 2);
      g.fill();
    }
  }
}

function lines(g: Ctx, color: string, step: number, width: number, vertical: boolean): void {
  g.fillStyle = color;
  for (let p = 0; p < SIZE; p += step) {
    if (vertical) g.fillRect(p, 0, width, SIZE);
    else g.fillRect(0, p, SIZE, width);
  }
}

function blobs(g: Ctx, colors: readonly string[], seed: number, count: number): void {
  const rng = createRng(seed);
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[i % colors.length] as string;
    g.beginPath();
    g.ellipse(
      rng.random() * SIZE,
      rng.random() * SIZE,
      rng.uniform(14, 38),
      rng.uniform(9, 24),
      rng.uniform(0, 3),
      0,
      Math.PI * 2,
    );
    g.fill();
  }
}

function linear(g: Ctx, angle: number, stops: readonly string[]): void {
  const dx = Math.cos(angle) * SIZE;
  const dy = Math.sin(angle) * SIZE;
  const grad = g.createLinearGradient(SIZE / 2 - dx / 2, SIZE / 2 - dy / 2, SIZE / 2 + dx / 2, SIZE / 2 + dy / 2);
  stops.forEach((c, i) => grad.addColorStop(i / Math.max(1, stops.length - 1), c));
  g.fillStyle = grad;
  g.fillRect(0, 0, SIZE, SIZE);
}

function radial(g: Ctx, x: number, y: number, color: string, radius: number): void {
  const grad = g.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, SIZE, SIZE);
}

function rays(g: Ctx, a: string, b: string): void {
  const cx = SIZE / 2;
  const cy = SIZE * 0.6;
  const n = 24;
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 === 0 ? a : b;
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, SIZE * 1.2, (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2);
    g.fill();
  }
}

function waves(g: Ctx, bg: string, ink: string): void {
  fill(g, bg);
  g.strokeStyle = ink;
  g.lineWidth = 2;
  for (let y = 10; y < SIZE + 20; y += 12) {
    for (let x = 0; x < SIZE + 20; x += 20) {
      for (const r of [10, 7, 4]) {
        g.beginPath();
        g.arc(x + (Math.round(y / 12) % 2) * 10, y, r, Math.PI, 0);
        g.stroke();
      }
    }
  }
}

/** Desenha o padrão sobre o papel `paper` (CSS). "liso" é só a cor. */
export function drawPlanePattern(g: Ctx, pattern: string, paper: string): void {
  fill(g, paper);
  switch (pattern) {
    case "jornal":
      fill(g, "#e2dccb");
      lines(g, "rgba(77,74,68,0.55)", 5, 1, false);
      break;
    case "papel_reciclado":
      fill(g, "#d8cfb6");
      dots(g, "#b7ab8e", 7, 1.2);
      break;
    case "kraft":
      fill(g, "#c4a06e");
      stripes(g, Math.PI / 4, "rgba(0,0,0,0.07)", "rgba(0,0,0,0)", 3, 5);
      break;
    case "caderno_pautado":
      fill(g, "#fffdf5");
      lines(g, "#8fb8e8", 16, 1.5, false);
      g.fillStyle = "#e57373";
      g.fillRect(SIZE * 0.2, 0, 2, SIZE);
      break;
    case "eco_folhas":
      fill(g, "#d9ecd2");
      g.fillStyle = "#3f8f4a";
      for (let y = 8; y < SIZE; y += 18) {
        for (let x = 8; x < SIZE; x += 20) {
          g.beginPath();
          g.ellipse(x + (y % 36 === 8 ? 0 : 10), y, 7, 3.2, -0.5, 0, Math.PI * 2);
          g.fill();
        }
      }
      break;
    case "bolinhas":
      fill(g, "#fffaf0");
      dots(g, "#e53935", 32, 8);
      break;
    case "listras_papel":
      stripes(g, 0, "#f3d9a4", "#fffaf0", 16, 16);
      break;
    case "origami_seigaiha":
      waves(g, "#dfeaf5", "#2e5b8a");
      break;
    case "blueprint":
      fill(g, "#1d4e89");
      lines(g, "rgba(255,255,255,0.4)", 20, 1, false);
      lines(g, "rgba(255,255,255,0.4)", 20, 1, true);
      break;
    case "aquarela":
      linear(g, 2.1, ["#8ecae6", "#ffb4a2", "#cdb4db", "#b7e4c7"]);
      break;
    case "camuflado":
      fill(g, "#8aa05a");
      blobs(g, ["#3b5d2e", "#6b8f3f", "#55703a"], 3, 30);
      break;
    case "deserto":
      fill(g, "#d9bf8c");
      blobs(g, ["#b08850", "#8d6b3b", "#c3a06a"], 4, 30);
      break;
    case "artico":
      fill(g, "#f2f6fa");
      blobs(g, ["#aebccc", "#dde6ef", "#c5d2e0"], 5, 30);
      break;
    case "listras":
      g.fillStyle = "#e53935";
      g.fillRect(SIZE * 0.38, 0, SIZE * 0.08, SIZE);
      g.fillRect(SIZE * 0.54, 0, SIZE * 0.08, SIZE);
      g.fillStyle = "#ffffff";
      g.fillRect(SIZE * 0.46, 0, SIZE * 0.08, SIZE);
      break;
    case "xadrez":
      for (let y = 0; y < SIZE; y += 32) {
        for (let x = 0; x < SIZE; x += 32) {
          g.fillStyle = (x + y) % 64 === 0 ? "#222" : "#fff";
          g.fillRect(x, y, 32, 32);
        }
      }
      break;
    case "hexagonal":
      fill(g, "#2a2d34");
      stripes(g, Math.PI / 3, "rgba(255,255,255,0.18)", "rgba(0,0,0,0)", 2, 12);
      stripes(g, -Math.PI / 3, "rgba(255,255,255,0.18)", "rgba(0,0,0,0)", 2, 12);
      break;
    case "tigre":
      stripes(g, 1.2, "#1a1a1a", "#f28c28", 10, 22);
      break;
    case "chamas":
      linear(g, Math.PI / 2, ["#fff3c4", "#ffd54f", "#f57c00", "#c62828"]);
      break;
    case "raios":
      rays(g, "#ffd54f", "#fff3c4");
      break;
    case "pop_art":
      fill(g, "#ffeb3b");
      dots(g, "#e91e63", 14, 4);
      break;
    case "prisma":
      for (let i = 0; i < 6; i++) {
        g.fillStyle = ["#e53935", "#fb8c00", "#fdd835", "#43a047", "#1e88e5", "#8e24aa"][i] as string;
        g.beginPath();
        g.moveTo(SIZE / 2, SIZE * 0.6);
        g.arc(SIZE / 2, SIZE * 0.6, SIZE * 1.2, (i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2);
        g.fill();
      }
      break;
    case "brasil":
      fill(g, "#009c3b");
      g.fillStyle = "#ffdf00";
      g.beginPath();
      g.moveTo(SIZE / 2, SIZE * 0.1);
      g.lineTo(SIZE * 0.92, SIZE / 2);
      g.lineTo(SIZE / 2, SIZE * 0.9);
      g.lineTo(SIZE * 0.08, SIZE / 2);
      g.fill();
      g.fillStyle = "#002776";
      g.beginPath();
      g.arc(SIZE / 2, SIZE / 2, SIZE * 0.18, 0, Math.PI * 2);
      g.fill();
      break;
    case "cyberpunk":
      linear(g, 0.8, ["#12002b", "#ff2bd6", "#00e5ff"]);
      break;
    case "plasma":
      fill(g, "#4a148c");
      radial(g, SIZE * 0.3, SIZE * 0.3, "#ff80ab", SIZE * 0.7);
      radial(g, SIZE * 0.7, SIZE * 0.7, "#40c4ff", SIZE * 0.7);
      break;
    case "galaxia": {
      fill(g, "#0b0f2e");
      radial(g, SIZE * 0.6, SIZE * 0.6, "#7e57c2", SIZE * 0.8);
      const rng = createRng(11);
      g.fillStyle = "#fff";
      for (let i = 0; i < 70; i++) g.fillRect(rng.random() * SIZE, rng.random() * SIZE, 1.5, 1.5);
      break;
    }
    default:
      break; // liso: só a cor do papel
  }
}

/** Textura do papel (ou null para "liso", que é só a cor do material). */
export function planeTexture(pattern: string, colorKey: string): CanvasTexture | null {
  if (!PLANE_PATTERN_KEYS.includes(pattern) || pattern === "liso") return null;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const g = canvas.getContext("2d");
  if (g === null) return null;
  const paper = paperCss(colorKey);
  drawPlanePattern(g, pattern, paper);
  const texture = new CanvasTexture(canvas);
  // a imagem da estampa (a mesma do Python) substitui o desenho aproximado quando chega,
  // multiplicada pela cor do papel como no avião pintado
  if (typeof Image !== "undefined") {
    const image = new Image();
    image.onload = () => {
      g.globalCompositeOperation = "source-over";
      g.fillStyle = paper;
      g.fillRect(0, 0, SIZE, SIZE);
      g.globalCompositeOperation = "multiply";
      g.drawImage(image, 0, 0, SIZE, SIZE);
      g.globalCompositeOperation = "source-over";
      texture.needsUpdate = true;
    };
    image.src = `${import.meta.env.BASE_URL}art/estampas/${pattern}.webp`;
  }
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  return texture;
}
