/**
 * Conversão mundo -> cena e câmera equivalente à do Python.
 *
 * Mundo do jogo: x lateral, y altura, z profundidade À FRENTE da câmera (o avião fica em PLAYER_Z).
 * Cena three.js: x igual, y igual, z = -z (a câmera olha para -z).
 * Projeção do Python (sprites.py): scale = FOV / z; tela_x = WIDTH/2 + (x - cam) * scale;
 * tela_y = HORIZON_Y + (CAMERA_HEIGHT - y) * scale.
 */

import type { PerspectiveCamera } from "three";
import { CAMERA_HEIGHT, FOV, HEIGHT, HORIZON_Y, WIDTH } from "../rules/config";

export const CAMERA_NEAR = 20;
export const CAMERA_FAR = 3600;

export interface CameraSetup {
  /** Largura e altura do desenho em pixels CSS. */
  width: number;
  height: number;
  /** Fator de escala em relação à tela de referência 1100x650. */
  scale: number;
  /** Distância focal em pixels (FOV * scale). */
  focalPx: number;
  /** Pixel y do horizonte (a linha do olho da câmera). */
  horizonPx: number;
}

/**
 * Largura manda: a escala é largura/1100; se a janela for baixa demais para a mesma
 * proporção, a altura limita (o avião nunca sai do quadro). O horizonte fica na mesma
 * fração da altura que na tela de referência (215/650).
 */
export function cameraSetup(width: number, height: number): CameraSetup {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const scale = Math.min(w / WIDTH, h / HEIGHT);
  return { width: w, height: h, scale, focalPx: FOV * scale, horizonPx: (h * HORIZON_Y) / HEIGHT };
}

/** Ponto do mundo -> pixel, pela fórmula do Python generalizada para qualquer tamanho. */
export function projectWorld(
  setup: CameraSetup,
  camX: number,
  x: number,
  y: number,
  z: number,
  out: { x: number; y: number } = { x: 0, y: 0 },
): { x: number; y: number } {
  const k = setup.focalPx / z;
  out.x = setup.width / 2 + (x - camX) * k;
  out.y = setup.horizonPx + (CAMERA_HEIGHT - y) * k;
  return out;
}

/** Pixel -> ponto do mundo no plano de profundidade z (inverso de projectWorld). */
export function unprojectToPlane(
  setup: CameraSetup,
  camX: number,
  px: number,
  py: number,
  z: number,
  out: { x: number; y: number } = { x: 0, y: 0 },
): { x: number; y: number } {
  const k = z / setup.focalPx;
  out.x = camX + (px - setup.width / 2) * k;
  out.y = CAMERA_HEIGHT - (py - setup.horizonPx) * k;
  return out;
}

/**
 * Monta a câmera: posição (camX, CAMERA_HEIGHT, 0), olhando para -z, com matriz de projeção
 * de centro deslocado (horizonte em horizonPx). Não chame updateProjectionMatrix depois.
 */
export function applyCamera(camera: PerspectiveCamera, setup: CameraSetup, camX: number): void {
  applyProjection(camera, setup);
  placeCamera(camera, camX);
}

/** Só a matriz de projeção: muda com o tamanho da tela, não com o quadro. */
export function applyProjection(camera: PerspectiveCamera, setup: CameraSetup): void {
  camera.near = CAMERA_NEAR;
  camera.far = CAMERA_FAR;
  const fx = (2 * setup.focalPx) / setup.width;
  const fy = (2 * setup.focalPx) / setup.height;
  const shift = (2 * setup.horizonPx) / setup.height - 1; // centro óptico acima do meio da tela
  const n = CAMERA_NEAR;
  const f = CAMERA_FAR;
  camera.projectionMatrix.set(
    fx,
    0,
    0,
    0,
    0,
    fy,
    shift,
    0,
    0,
    0,
    -(f + n) / (f - n),
    (-2 * f * n) / (f - n),
    0,
    0,
    -1,
    0,
  );
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

/** Só a posição da câmera (camX); a projeção já montada por applyProjection fica. */
export function placeCamera(camera: PerspectiveCamera, camX: number): void {
  camera.position.set(camX, CAMERA_HEIGHT, 0);
  camera.rotation.set(0, 0, 0);
  camera.updateMatrixWorld(true);
}
