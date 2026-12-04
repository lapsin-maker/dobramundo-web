/**
 * Pixels da pintura aquarela e das cores dos aviões, reproduzindo byte a byte o pygame usado no jogo
 * (engine/painted_pilot.py e engine/painted_planes.py). Funções puras sobre RGBA (4 bytes por pixel, linha a linha),
 * sem DOM nem three.js.
 *
 * Fórmulas medidas no pygame 2.6.1 (SDL 2.28):
 * - grayscale: luma = floor(0,299 r + 0,587 g + 0,114 b), alpha preservado (verificado em todas as 16,7 milhões de cores).
 * - BLEND_RGBA_MULT e BLEND_RGB_MULT: (a * b + 255) >> 8 por canal. BLEND_RGB_MULT não altera o alpha, e
 *   multiplicar alpha por 255 mantém o valor.
 * - BLEND_RGBA_ADD: soma saturada em 255 por canal.
 * - blit com alpha por pixel sobre outro SRCALPHA: alpha = sa + da - floor(sa * da / 255);
 *   cor = (s * (sa + 1) + d * (256 - sa)) >> 8, exceto quando da = 0, caso em que copia a cor da origem.
 */

import { pyRound } from "../rules/util";
import type { Color as Rgb } from "../rules/util";

/** Produto de dois canais de 8 bits como o BLEND_*_MULT do pygame: (a * b + 255) >> 8. */
function mulChannel(a: number, b: number): number {
  return (a * b + 255) >> 8;
}

/** Lê um byte do array; fora do intervalo vira 0 (só acontece com entradas inválidas). */
function byteAt(arr: Uint8ClampedArray, i: number): number {
  return arr[i] ?? 0;
}

/** Garante que duas superfícies tenham o mesmo tamanho, como o pygame exige nos blits usados aqui. */
function requireSameLength(a: Uint8ClampedArray, b: Uint8ClampedArray): void {
  if (a.length !== b.length) {
    throw new RangeError(`tamanhos diferentes: ${a.length} e ${b.length} bytes`);
  }
}

/** Escala um canal para a faixa do pico: round(c * 255 / peak), como no Python. */
function scaleToPeak(channel: number, peak: number): number {
  return pyRound((channel * 255) / peak);
}

/** BLEND_RGB_MULT com uma cor sólida: multiplica r, g e b por `color`; o alpha fica intacto. */
function multiplyRgbColor(layer: Uint8ClampedArray, color: Rgb): void {
  for (let i = 0; i < layer.length; i += 4) {
    layer[i] = mulChannel(byteAt(layer, i), color[0]);
    layer[i + 1] = mulChannel(byteAt(layer, i + 1), color[1]);
    layer[i + 2] = mulChannel(byteAt(layer, i + 2), color[2]);
  }
}

/** BLEND_RGB_MULT com uma estampa de mesmo tamanho: multiplica r, g e b pixel a pixel; o alpha da camada fica intacto. */
function multiplyRgbPattern(layer: Uint8ClampedArray, pattern: Uint8ClampedArray): void {
  requireSameLength(layer, pattern);
  for (let i = 0; i < layer.length; i += 4) {
    layer[i] = mulChannel(byteAt(layer, i), byteAt(pattern, i));
    layer[i + 1] = mulChannel(byteAt(layer, i + 1), byteAt(pattern, i + 1));
    layer[i + 2] = mulChannel(byteAt(layer, i + 2), byteAt(pattern, i + 2));
  }
}

/** Escala de cinza do pygame.transform.grayscale: luma com floor, alpha preservado. */
export function grayscale(src: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const luma = Math.floor(byteAt(src, i) * 0.299 + byteAt(src, i + 1) * 0.587 + byteAt(src, i + 2) * 0.114);
    out[i] = luma;
    out[i + 1] = luma;
    out[i + 2] = luma;
    out[i + 3] = byteAt(src, i + 3);
  }
  return out;
}

/**
 * Luminância tingida (_tinted_luminance do Python): desloca ou escurece o cinza para o pico da cor
 * alvo e depois multiplica pelos canais normalizados. Lança erro se a cor alvo for preta, como o Python.
 */
export function tintedLuminance(gray: Uint8ClampedArray, base: Rgb, target: Rgb): Uint8ClampedArray {
  const peak = Math.max(...target);
  if (peak <= 0) {
    throw new RangeError("tintedLuminance: a cor alvo precisa de algum canal positivo");
  }
  const baseLuma = Math.max(1, pyRound(base[0] * 0.299 + base[1] * 0.587 + base[2] * 0.114));
  const tinted = gray.slice();
  if (peak >= baseLuma) {
    // BLEND_RGBA_ADD com o acréscimo, saturado em 255; o alpha recebe 0.
    const lift = Math.min(255, peak - baseLuma);
    for (let i = 0; i < tinted.length; i += 4) {
      tinted[i] = Math.min(255, byteAt(tinted, i) + lift);
      tinted[i + 1] = Math.min(255, byteAt(tinted, i + 1) + lift);
      tinted[i + 2] = Math.min(255, byteAt(tinted, i + 2) + lift);
    }
  } else {
    const multiplier = scaleToPeak(peak, baseLuma);
    multiplyRgbColor(tinted, [multiplier, multiplier, multiplier]);
  }
  multiplyRgbColor(tinted, [scaleToPeak(target[0], peak), scaleToPeak(target[1], peak), scaleToPeak(target[2], peak)]);
  return tinted;
}

/** BLEND_RGBA_MULT de `layer` por `mask` (mesmo tamanho), no lugar: é o `blit(mask, BLEND_RGBA_MULT)` do pygame. */
export function multiplyAlphaMask(layer: Uint8ClampedArray, mask: Uint8ClampedArray): void {
  requireSameLength(layer, mask);
  for (let i = 0; i < layer.length; i++) {
    layer[i] = mulChannel(byteAt(layer, i), byteAt(mask, i));
  }
}

/** Blit com alpha por pixel de `src` sobre `dst` (mesmo tamanho), no lugar, com as regras do pygame. */
export function blitOver(dst: Uint8ClampedArray, src: Uint8ClampedArray): void {
  requireSameLength(dst, src);
  for (let i = 0; i < dst.length; i += 4) {
    const sa = byteAt(src, i + 3);
    const da = byteAt(dst, i + 3);
    for (let c = 0; c < 3; c++) {
      const s = byteAt(src, i + c);
      const d = byteAt(dst, i + c);
      dst[i + c] = da === 0 ? s : (s * (sa + 1) + d * (256 - sa)) >> 8;
    }
    dst[i + 3] = sa + da - Math.floor((sa * da) / 255);
  }
}

/**
 * Pintura aquarela com tom de pele e camisa (_recolor_watercolor do Python). `skinMask` e `shirtMask` são as
 * máscaras de _palette_layers (255 onde a região vale, 0 fora). Retorna um novo array; `source` não é alterado.
 */
export function recolorWatercolor(
  source: Uint8ClampedArray,
  gray: Uint8ClampedArray,
  skinMask: Uint8ClampedArray,
  shirtMask: Uint8ClampedArray,
  skin: Rgb,
  shirt: Rgb,
  skinKey: Rgb,
  shirtKey: Rgb,
): Uint8ClampedArray {
  const result = source.slice();
  const skinLayer = tintedLuminance(gray, skinKey, skin);
  multiplyAlphaMask(skinLayer, skinMask);
  blitOver(result, skinLayer);
  const shirtLayer = tintedLuminance(gray, shirtKey, shirt);
  multiplyAlphaMask(shirtLayer, shirtMask);
  blitOver(result, shirtLayer);
  return result;
}

/** Cabelo pintado: escala de cinza com o tom da cor, mantendo valor e alpha (_tint_hair). Cor preta devolve cópia. */
export function tintHair(src: Uint8ClampedArray, color: Rgb): Uint8ClampedArray {
  const peak = Math.max(...color);
  if (peak <= 0) return src.slice();
  const out = grayscale(src);
  multiplyRgbColor(out, [scaleToPeak(color[0], peak), scaleToPeak(color[1], peak), scaleToPeak(color[2], peak)]);
  return out;
}

/** Máscara do papel cru (_paper_mask): branco opaco onde o pixel é claro e pouco saturado, 0 no resto. */
export function paperMask(base: Uint8ClampedArray): Uint8ClampedArray {
  const mask = new Uint8ClampedArray(base.length);
  for (let i = 0; i < base.length; i += 4) {
    const r = byteAt(base, i);
    const g = byteAt(base, i + 1);
    const b = byteAt(base, i + 2);
    const low = Math.min(r, g, b);
    const spread = Math.max(r, g, b) - low;
    if (byteAt(base, i + 3) >= 20 && low >= 138 && spread <= 90) {
      mask.fill(255, i, i + 4);
    }
  }
  return mask;
}

/**
 * Pinta um avião (trecho de PaintedPlanes.painted): multiplica a cor e/ou a estampa na camada, limita ao papel
 * pela máscara e sobrepõe ao original. Sem cor nem estampa devolve cópia de `base`.
 */
export function paintPlane(
  base: Uint8ClampedArray,
  mask: Uint8ClampedArray,
  color: Rgb | null,
  pattern: Uint8ClampedArray | null,
): Uint8ClampedArray {
  if (color === null && pattern === null) return base.slice();
  const layer = base.slice();
  if (color !== null) multiplyRgbColor(layer, color);
  if (pattern !== null) multiplyRgbPattern(layer, pattern);
  multiplyAlphaMask(layer, mask);
  const out = base.slice();
  blitOver(out, layer);
  return out;
}
