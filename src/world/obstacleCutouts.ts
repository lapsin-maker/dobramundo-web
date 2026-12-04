/**
 * Obstáculos da era final (EF_*) como recortes de papel de frente para a câmera (puro, testável). Na versão
 * Python o obstáculo é o sprite com a base no chão, na altura `visual_height` do próprio obstáculo e com a
 * largura que a proporção do arquivo der, sem espelhar (`EntityLayer.draw_obstacle_entity`). A colisão não
 * muda: continua nas regras (`ObstacleSpec.width`, `yMin`, `yMax`); aqui só se decide o desenho.
 */

import type { ObstacleSpec } from "../content";
import { cutoutExtent, isCutout } from "./cutouts";

/** O obstáculo é desenhado como recorte (nome de desenho da era final, sem modelo 3D). */
export function isObstacleCutout(spec: ObstacleSpec): boolean {
  return isCutout(spec.sprite);
}

export interface ObstacleCutoutBox {
  /** Centro da placa no mundo: x do obstáculo e metade da altura (a base fica no chão). */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Caixa da placa do obstáculo em x (mundo): base em y = 0, altura `visualHeight`, largura pela proporção do arquivo. */
export function obstacleCutoutBox(spec: ObstacleSpec, x: number): ObstacleCutoutBox {
  const extent = cutoutExtent(spec.sprite, spec.visualHeight);
  return { x, y: extent.height / 2, width: extent.width, height: extent.height };
}
