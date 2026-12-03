// Resíduos coletáveis, power-ups e especificação dos obstáculos.

/** Cor RGB (0-255), como as tuplas do Python. */
export type Color = readonly [number, number, number];

/** "#1b3a8a" -> [27, 58, 138]. */
export function rgb(hex: string): Color {
  const h = hex.replace(/^#/, "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Resíduo que vira recurso na vila. Cores da coleta seletiva (CONAMA nº 275/2001). */
export interface WasteType {
  readonly key: string;
  readonly name: string;
  readonly color: Color; // cor da lixeira, usada no HUD e no alto contraste
  readonly sprite: string; // assets/waste_sprites/<sprite>.png
}

export const WASTE_TYPES: readonly WasteType[] = [
  { key: "papel", name: "Papel", color: rgb("1e6fd9"), sprite: "papel" },
  { key: "plastico", name: "Plástico", color: rgb("e53935"), sprite: "plastico" },
  { key: "metal", name: "Metal", color: rgb("fbc02d"), sprite: "metal" },
  { key: "vidro", name: "Vidro", color: rgb("2e9e44"), sprite: "vidro" },
];
export const WASTE_KEYS: readonly string[] = WASTE_TYPES.map((w) => w.key);
export const WASTE_BY_KEY: Readonly<Record<string, WasteType>> = Object.fromEntries(WASTE_TYPES.map((w) => [w.key, w]));

export const POWERUP_KINDS = ["shield", "magnet", "repair"] as const;
export type PowerupKind = (typeof POWERUP_KINDS)[number];
export const POWERUP_NAMES: Readonly<Record<PowerupKind, string>> = {
  shield: "Escudo",
  magnet: "Ímã",
  repair: "Reparo",
};
export const POWERUP_COLORS: Readonly<Record<PowerupKind, Color>> = {
  shield: rgb("40c4ff"),
  magnet: rgb("e040fb"),
  repair: rgb("69f0ae"),
};

export const OBSTACLE_KINDS = ["low", "gate", "tower"] as const;
export type ObstacleKind = (typeof OBSTACLE_KINDS)[number];

/**
 * Obstáculo: cada tipo pede uma manobra.
 *
 * low -> passe POR CIMA; gate -> passe POR BAIXO; tower -> desvie PARA O LADO.
 * A colisão foi medida nos próprios sprites (alfa): low usa ~90% do topo visível,
 * gate usa o vão livre medido no centro, tower usa a largura na metade da altura.
 */
export interface ObstacleSpec {
  readonly kind: ObstacleKind;
  readonly sprite: string;
  readonly visualHeight: number; // altura do sprite no mundo
  readonly width: number; // largura da colisão no mundo
  readonly yMin: number; // faixa de altura que colide
  readonly yMax: number;
}

export type ObstacleTable = Readonly<Record<ObstacleKind, readonly ObstacleSpec[]>>;

/** Agrupa as especificações por tipo, mantendo a ordem de entrada. */
export function obstacleTable(...specs: ObstacleSpec[]): ObstacleTable {
  const table: Record<ObstacleKind, ObstacleSpec[]> = { low: [], gate: [], tower: [] };
  for (const spec of specs) table[spec.kind].push(spec);
  return table;
}

export function low(sprite: string, visual: number, width: number, top: number): ObstacleSpec {
  return { kind: "low", sprite, visualHeight: visual, width, yMin: 0, yMax: top };
}

export function gate(sprite: string, visual: number, width: number, clearance: number): ObstacleSpec {
  return { kind: "gate", sprite, visualHeight: visual, width, yMin: clearance, yMax: 400 };
}

export function tower(sprite: string, visual: number, width: number): ObstacleSpec {
  return { kind: "tower", sprite, visualHeight: visual, width, yMin: 0, yMax: 400 };
}
