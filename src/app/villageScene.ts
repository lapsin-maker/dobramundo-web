/**
 * Obras e moradores desenhados sobre a aquarela da vila (lógica pura, sem DOM).
 * Porte de scenes/village.py (draw_village, _draw_village_neighbors) da versão Python: as posições vêm do quadro de
 * 1100x650 e viram porcentagens, para as camadas acompanharem a pintura em qualquer tamanho de tela.
 */

import { VILLAGE_UPGRADES } from "../content";
import { VILLAGE_REQUESTS, VILLAGE_SLOTS } from "./village";

/** Quadro lógico da vila na versão Python (largura x altura, em pixels). */
export const VILLAGE_FRAME = { width: 1100, height: 650 } as const;

/** Moradores com pedido na cena: no máximo três (village.py, _draw_village_neighbors). */
export const MAX_NEIGHBORS = 3;
/** Onde cada morador pisa (centro x, base y), na ordem em que aparecem (VILLAGE_NEIGHBOR_POSITIONS). */
export const NEIGHBOR_POSITIONS: readonly (readonly [number, number])[] = [
  [280, 516],
  [835, 516],
  [960, 516],
];
/** Caixa do morador (largura, altura) e do balão de pedido, em pixels do quadro lógico. */
export const RESIDENT_SIZE = { width: 68, height: 90 } as const;
export const BUBBLE_SIZE = { width: 48, height: 42, above: 132 } as const;

/** Retângulo em porcentagem do quadro: serve direto para left/top/width/height em CSS. */
export interface PercentBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Caixa em pixels do quadro lógico (canto superior esquerdo + tamanho). */
export interface FrameBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function toPercent(box: FrameBox): PercentBox {
  return {
    left: (box.x / VILLAGE_FRAME.width) * 100,
    top: (box.y / VILLAGE_FRAME.height) * 100,
    width: (box.width / VILLAGE_FRAME.width) * 100,
    height: (box.height / VILLAGE_FRAME.height) * 100,
  };
}

/** Posição da obra: o slot da tabela da vila, ou o da definição da melhoria. [x, base y, altura]. */
export function slotOf(key: string): readonly [number, number, number] | null {
  return VILLAGE_SLOTS[key] ?? VILLAGE_UPGRADES.find((u) => u.key === key)?.slot ?? null;
}

/**
 * Caixa da obra no quadro, com a base centrada em (x, base y). Mesma conta do Python: altura mínima de 112 px,
 * largura até 1,5 vez a altura, sem passar da borda da tela.
 */
export function propBox(slot: readonly [number, number, number]): FrameBox {
  const [x, baseY, height] = slot;
  const propHeight = Math.max(112, Math.trunc(height * 1.55));
  const propWidth = Math.min(Math.trunc(propHeight * 1.5), Math.max(120, 2 * Math.min(x, VILLAGE_FRAME.width - x) - 8));
  return { x: x - propWidth / 2, y: baseY - propHeight, width: propWidth, height: propHeight };
}

export type SceneItemKind = "obra" | "fantasma";

export interface SceneItem {
  key: string;
  kind: SceneItemKind;
  name: string;
  /** Base y no quadro: de trás para a frente, como no Python. */
  baseY: number;
  box: PercentBox;
  /** Texto para leitor de tela. */
  label: string;
}

/**
 * Obras que aparecem na cena: as prontas e, se houver, a obra em destaque ainda não construída (fantasma "?").
 * Ordenadas pela base, do fundo para a frente.
 */
export function sceneItems(vila: readonly string[], highlight: string | null = null): SceneItem[] {
  const owned = new Set(vila);
  const items: SceneItem[] = [];
  for (const upgrade of VILLAGE_UPGRADES) {
    const slot = slotOf(upgrade.key);
    if (slot === null) continue;
    const isOwned = owned.has(upgrade.key);
    if (!isOwned && upgrade.key !== highlight) continue;
    items.push({
      key: upgrade.key,
      kind: isOwned ? "obra" : "fantasma",
      name: upgrade.name,
      baseY: slot[1],
      box: toPercent(propBox(slot)),
      label: isOwned ? `${upgrade.name}, pronta na vila` : `${upgrade.name}, ainda não construída`,
    });
  }
  return items.sort((a, b) => a.baseY - b.baseY);
}

export type NeighborState = "solicitada" | "concluida";

export interface Neighbor {
  /** Obra do pedido. */
  key: string;
  state: NeighborState;
  /** Qual dos dois moradores do atlas (0 ou 1) e a pose. */
  person: 0 | 1;
  pose: "pedido" | "feliz";
  resident: PercentBox;
  bubble: PercentBox;
  label: string;
}

/**
 * Até três moradores: primeiro os pedidos em aberto, depois, para completar, os já atendidos (felizes).
 * `requests` é profile.pedidosVila; obra sem registro conta como solicitada.
 */
export function neighbors(requests: Readonly<Record<string, string>>): Neighbor[] {
  const states = VILLAGE_UPGRADES.map((u) => ({
    upgrade: u,
    state: (requests[u.key] === "concluida" ? "concluida" : "solicitada") as NeighborState,
  }));
  const open = states.filter((s) => s.state === "solicitada").slice(0, MAX_NEIGHBORS);
  const done = states.filter((s) => s.state === "concluida").slice(0, MAX_NEIGHBORS - open.length);
  return [...open, ...done].map(({ upgrade, state }, index) => {
    const [px, py] = NEIGHBOR_POSITIONS[index] ?? [280, 516];
    const request = VILLAGE_REQUESTS[upgrade.key] ?? "A vila pede ajuda!";
    return {
      key: upgrade.key,
      state,
      person: (index % 2) as 0 | 1,
      pose: state === "solicitada" ? "pedido" : "feliz",
      resident: toPercent({
        x: px - RESIDENT_SIZE.width / 2,
        y: py - RESIDENT_SIZE.height,
        width: RESIDENT_SIZE.width,
        height: RESIDENT_SIZE.height,
      }),
      bubble: toPercent({
        x: px - BUBBLE_SIZE.width / 2,
        y: py - BUBBLE_SIZE.above,
        width: BUBBLE_SIZE.width,
        height: BUBBLE_SIZE.height,
      }),
      label:
        state === "solicitada"
          ? `Morador pede ${upgrade.name.toLowerCase()}: ${request}`
          : `Morador feliz com ${upgrade.name.toLowerCase()}`,
    };
  });
}
