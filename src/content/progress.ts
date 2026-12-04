// Progressão: melhorias da vila-base, peças do avião e regra das estrelas.
//
// Ciclo do GDD (seção 4): a criança decola da vila-base, coleta resíduos e
// conquista até três estrelas por fase; de volta à base, converte os recursos em
// melhorias da vila e em peças reaproveitadas do avião, que completam a coleção e
// podem ser necessárias à terceira estrela. O conforto de controle é comum desde
// o primeiro voo e não é comprado.

/** Três estágios do mesmo tamanho (33,3% e 66,7%), como em config.py. */
export const ERA_SPAN = 100 / 3;

/** Tipo de resíduo -> quantidade. */
export type Cost = Readonly<Record<string, number>>;
export const COST_SCALE = 12; // escala dos custos posteriores; primeiras obras têm preço de entrada próprio.

function scaled(cost: Cost): Cost {
  return Object.fromEntries(Object.entries(cost).map(([key, amount]) => [key, amount * COST_SCALE]));
}

// Recursos por resíduo coletado. No Normal cada coleta é 4x mais rara e rende 4x mais.
export const RESOURCES_PER_WASTE: Readonly<Record<string, number>> = { normal: 4, dificil: 1 };

export interface VillageUpgrade {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly cost: Cost;
  readonly sprite: string; // sprite de cenário (VL_ em assets/biome_sprites)
  readonly slot: readonly [number, number, number]; // posição na cena da vila: x (px), base y (px), altura (px)
}

export const VILLAGE_UPGRADES: readonly VillageUpgrade[] = [
  {
    key: "ponto_troca",
    name: "Ponto de troca",
    description: "Separa os resíduos e os transforma em recursos.",
    cost: { papel: 8, plastico: 8 },
    sprite: "VL_PontoTroca",
    slot: [150, 470, 120],
  },
  {
    key: "horta",
    name: "Horta urbana",
    description: "Alimento fresco plantado no meio da vila.",
    cost: { papel: 24, vidro: 16 },
    sprite: "VL_Horta",
    slot: [330, 520, 70],
  },
  {
    key: "paineis",
    name: "Painéis solares",
    description: "Microgeração de energia limpa nos telhados.",
    cost: scaled({ metal: 12, vidro: 10 }),
    sprite: "VL_PaineisSolares",
    slot: [560, 455, 110],
  },
  {
    key: "compostor",
    name: "Compostor",
    description: "Restos orgânicos viram adubo para a horta.",
    cost: scaled({ plastico: 8, metal: 6 }),
    sprite: "EF_Compostor",
    slot: [440, 500, 80],
  },
  {
    key: "cisterna",
    name: "Cisterna",
    description: "Guarda a água da chuva para regar e beber.",
    cost: scaled({ plastico: 10, metal: 8 }),
    sprite: "CA_CisternaPlacas",
    slot: [760, 480, 105],
  },
  {
    key: "bicicletario",
    name: "Bicicletário",
    description: "Bicicletas no lugar dos carros a diesel.",
    cost: scaled({ metal: 10, plastico: 6 }),
    sprite: "EF_Bicicletario",
    slot: [660, 535, 60],
  },
  {
    key: "telhado_verde",
    name: "Telhado verde",
    description: "Plantas no telhado refrescam as casas.",
    cost: scaled({ papel: 12, vidro: 8 }),
    sprite: "VL_TelhadoVerde",
    slot: [250, 430, 170],
  },
  {
    key: "turbina",
    name: "Turbina eólica",
    description: "O vento também gera energia para a vila.",
    cost: scaled({ metal: 16, vidro: 10, papel: 6 }),
    sprite: "EF_TorreEolica",
    slot: [930, 470, 260],
  },
];
export const VILLAGE_KEYS: readonly string[] = VILLAGE_UPGRADES.map((u) => u.key);
export const VILLAGE_BY_KEY: Readonly<Record<string, VillageUpgrade>> = Object.fromEntries(
  VILLAGE_UPGRADES.map((u) => [u.key, u]),
);

export interface PlanePart {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly levelCosts: readonly Cost[]; // custo de cada nível (1, 2)
}

export const PLANE_PARTS: readonly PlanePart[] = [
  {
    key: "estabilizador",
    name: "Estabilizador",
    description: "Asa de papelão reforçada para a coleção de peças da expedição.",
    levelCosts: [scaled({ papel: 10, plastico: 6 }), scaled({ papel: 18, plastico: 12, metal: 6 })],
  },
  {
    key: "leme",
    name: "Leme reaproveitado",
    description: "Tampa reaproveitada, recortada para completar o conjunto do avião.",
    levelCosts: [scaled({ plastico: 10, metal: 6 }), scaled({ plastico: 16, metal: 12, vidro: 6 })],
  },
  {
    key: "quilha",
    name: "Quilha de lata",
    description: "Lata dobrada em uma peça de coleção para a próxima expedição.",
    levelCosts: [scaled({ metal: 10, vidro: 6 }), scaled({ metal: 16, vidro: 12, papel: 6 })],
  },
];
export const PART_KEYS: readonly string[] = PLANE_PARTS.map((p) => p.key);
export const PART_BY_KEY: Readonly<Record<string, PlanePart>> = Object.fromEntries(PLANE_PARTS.map((p) => [p.key, p]));
export const MAX_PART_LEVEL = 2;

/** Conforto de voo comum; peças não alteram controle nem colisão. */
export interface PlaneStats {
  readonly response: number;
  readonly maxSpeed: number;
  readonly hitbox: number; // tolerância base, igual antes/depois de construir peças
  readonly roll: number;
  readonly deadZone: number;
}

/**
 * Retorna a linha de base confortável, independente das peças instaladas.
 *
 * As peças continuam sendo construções colecionáveis e podem ser requisito de
 * expedição/estrela, mas não compram velocidade, sensibilidade ou tolerância.
 */
export function planeStats(parts: Readonly<Record<string, number>>): PlaneStats {
  void parts; // a assinatura continua estável para os saves e chamadas existentes
  return { response: 1.0, maxSpeed: 1.0, hitbox: 0.88, roll: 1.0, deadZone: 1.0 };
}

// -------------------------------------------------------------------- estrelas
// despertar, solarpunk, cidade completa
export const STAR_THRESHOLDS: readonly [number, number, number] = [ERA_SPAN, 2 * ERA_SPAN, 100.0];

export function partsOk(
  required: Readonly<Record<string, number>>,
  installed: Readonly<Record<string, number>>,
): boolean {
  return Object.entries(required).every(([key, level]) => (installed[key] ?? 0) >= level);
}

/**
 * Estrelas de um voo: 1 ao despertar (33,3%), 2 no solarpunk (66,7%), 3 com a
 * cidade completa (100%) e as peças exigidas pela fase instaladas no avião.
 */
export function starsFor(
  restoration: number,
  required: Readonly<Record<string, number>>,
  installed: Readonly<Record<string, number>>,
): number {
  let stars = STAR_THRESHOLDS.slice(0, 2).filter((limit) => restoration >= limit - 1e-6).length;
  if (restoration >= STAR_THRESHOLDS[2] - 1e-6) stars = partsOk(required, installed) ? 3 : 2;
  return stars;
}

export function canAfford(wallet: Cost, cost: Cost): boolean {
  return Object.entries(cost).every(([key, amount]) => (wallet[key] ?? 0) >= amount);
}

/** O que falta na carteira para pagar o custo (só os tipos em falta). */
export function missing(wallet: Cost, cost: Cost): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, amount] of Object.entries(cost)) {
    const have = wallet[key] ?? 0;
    if (have < amount) out[key] = amount - have;
  }
  return out;
}
