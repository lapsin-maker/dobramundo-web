import { describe, expect, it } from "vitest";
import {
  PAINTED_HEIGHTS,
  PAINTED_SPACING,
  backdropBandAlpha,
  paintedPlacements,
  paintedSceneryIndex,
  paintedStageBlend,
  paintedStageMix,
} from "./paintedRoute";
import type { PaintedPlacement } from "./paintedRoute";

/* Valores esperados gerados pela versão Python (engine/painted_route.py e engine/watercolor.py). */

/** Quadros por setor (sequência -3..10) para cada estágio e lado. */
const SCENERY: readonly { stage: number; side: number; indices: readonly number[] }[] = [
  { stage: 0, side: -1, indices: [1, 2, 1, 0, 2, 0, 1, 0, 1, 2, 1, 0, 2, 0] },
  { stage: 0, side: 1, indices: [0, 2, 0, 1, 0, 1, 2, 1, 0, 2, 0, 1, 0, 1] },
  { stage: 1, side: -1, indices: [5, 2, 3, 4, 6, 4, 2, 4, 5, 2, 3, 4, 6, 4] },
  { stage: 1, side: 1, indices: [4, 6, 4, 2, 4, 5, 2, 3, 4, 6, 4, 2, 4, 5] },
  { stage: 2, side: -1, indices: [9, 2, 3, 8, 6, 10, 2, 8, 9, 2, 3, 8, 6, 10] },
  { stage: 2, side: 1, indices: [8, 6, 10, 2, 8, 9, 2, 3, 8, 6, 10, 2, 8, 9] },
];

/** Placements de distância, estágio, modo reduzido e bioma; z arredondado a 6 casas no Python. */
const PLACEMENTS_0_S0 = [
  { z: 2420, x: -658, index: 1, side: -1 },
  { z: 2380, x: 1030, index: 0, side: 1 },
  { z: 2295, x: -1030, index: 0, side: -1 },
  { z: 2285, x: 594, index: 1, side: 1 },
  { z: 2200, x: -594, index: 0, side: -1 },
  { z: 2065, x: 530, index: 0, side: 1 },
  { z: 1980, x: -530, index: 2, side: -1 },
  { z: 1940, x: 1030, index: 1, side: 1 },
  { z: 1855, x: -1030, index: 1, side: -1 },
  { z: 1845, x: 658, index: 1, side: 1 },
  { z: 1760, x: -658, index: 0, side: -1 },
  { z: 1625, x: 594, index: 0, side: 1 },
  { z: 1540, x: -594, index: 1, side: -1 },
  { z: 1500, x: 1030, index: 0, side: 1 },
  { z: 1415, x: -1030, index: 0, side: -1 },
  { z: 1405, x: 530, index: 2, side: 1 },
  { z: 1320, x: -530, index: 2, side: -1 },
  { z: 1185, x: 658, index: 0, side: 1 },
  { z: 1100, x: -658, index: 1, side: -1 },
  { z: 1060, x: 1030, index: 1, side: 1 },
  { z: 975, x: -1030, index: 1, side: -1 },
  { z: 965, x: 594, index: 1, side: 1 },
  { z: 880, x: -594, index: 0, side: -1 },
  { z: 745, x: 530, index: 2, side: 1 },
  { z: 660, x: -530, index: 1, side: -1 },
  { z: 620, x: 1030, index: 0, side: 1 },
  { z: 535, x: -1030, index: 0, side: -1 },
  { z: 525, x: 658, index: 1, side: 1 },
  { z: 440, x: -658, index: 0, side: -1 },
  { z: 305, x: 594, index: 0, side: 1 },
  { z: 220, x: -594, index: 2, side: -1 },
  { z: 180, x: 1030, index: 1, side: 1 },
  { z: 95, x: -1030, index: 1, side: -1 },
  { z: 85, x: 530, index: 1, side: 1 },
];

const PLACEMENTS_1234_S0 = [
  { z: 2380.5, x: -1030, index: 1, side: -1 },
  { z: 2370.5, x: 594, index: 1, side: 1 },
  { z: 2285.5, x: -594, index: 0, side: -1 },
  { z: 2150.5, x: 530, index: 0, side: 1 },
  { z: 2065.5, x: -530, index: 1, side: -1 },
  { z: 2025.5, x: 1030, index: 0, side: 1 },
  { z: 1940.5, x: -1030, index: 0, side: -1 },
  { z: 1930.5, x: 658, index: 2, side: 1 },
  { z: 1845.5, x: -658, index: 2, side: -1 },
  { z: 1710.5, x: 594, index: 0, side: 1 },
  { z: 1625.5, x: -594, index: 1, side: -1 },
  { z: 1585.5, x: 1030, index: 1, side: 1 },
  { z: 1500.5, x: -1030, index: 1, side: -1 },
  { z: 1490.5, x: 530, index: 1, side: 1 },
  { z: 1405.5, x: -530, index: 0, side: -1 },
  { z: 1270.5, x: 658, index: 2, side: 1 },
  { z: 1185.5, x: -658, index: 1, side: -1 },
  { z: 1145.5, x: 1030, index: 0, side: 1 },
  { z: 1060.5, x: -1030, index: 0, side: -1 },
  { z: 1050.5, x: 594, index: 1, side: 1 },
  { z: 965.5, x: -594, index: 0, side: -1 },
  { z: 830.5, x: 530, index: 0, side: 1 },
  { z: 745.5, x: -530, index: 2, side: -1 },
  { z: 705.5, x: 1030, index: 1, side: 1 },
  { z: 620.5, x: -1030, index: 1, side: -1 },
  { z: 610.5, x: 658, index: 1, side: 1 },
  { z: 525.5, x: -658, index: 0, side: -1 },
  { z: 390.5, x: 594, index: 0, side: 1 },
  { z: 305.5, x: -594, index: 1, side: -1 },
  { z: 265.5, x: 1030, index: 0, side: 1 },
  { z: 180.5, x: -1030, index: 0, side: -1 },
  { z: 170.5, x: 530, index: 2, side: 1 },
  { z: 85.5, x: -530, index: 2, side: -1 },
];

const PLACEMENTS_1234_S2_REDUZIDO_CAATINGA = [
  { z: 2285.5, x: -594, index: 8, side: -1 },
  { z: 2150.5, x: 530, index: 10, side: 1 },
  { z: 1845.5, x: -658, index: 2, side: -1 },
  { z: 1710.5, x: 594, index: 8, side: 1 },
  { z: 1405.5, x: -530, index: 8, side: -1 },
  { z: 1270.5, x: 658, index: 2, side: 1 },
  { z: 965.5, x: -594, index: 10, side: -1 },
  { z: 830.5, x: 530, index: 8, side: 1 },
  { z: 525.5, x: -658, index: 8, side: -1 },
  { z: 390.5, x: 594, index: 10, side: 1 },
  { z: 85.5, x: -530, index: 2, side: -1 },
];

const PLACEMENTS_5000_S2_CAATINGA = [
  { z: 2345, x: 530, index: 8, side: 1 },
  { z: 2260, x: -530, index: 6, side: -1 },
  { z: 2220, x: 1030, index: 7, side: 1 },
  { z: 2135, x: -1030, index: 7, side: -1 },
  { z: 2125, x: 658, index: 2, side: 1 },
  { z: 2040, x: -658, index: 8, side: -1 },
  { z: 1905, x: 594, index: 10, side: 1 },
  { z: 1820, x: -594, index: 3, side: -1 },
  { z: 1780, x: 1030, index: 2, side: 1 },
  { z: 1695, x: -1030, index: 2, side: -1 },
  { z: 1685, x: 530, index: 6, side: 1 },
  { z: 1600, x: -530, index: 2, side: -1 },
  { z: 1465, x: 658, index: 8, side: 1 },
  { z: 1380, x: -658, index: 9, side: -1 },
  { z: 1340, x: 1030, index: 7, side: 1 },
  { z: 1255, x: -1030, index: 7, side: -1 },
  { z: 1245, x: 594, index: 3, side: 1 },
  { z: 1160, x: -594, index: 8, side: -1 },
  { z: 1025, x: 530, index: 2, side: 1 },
  { z: 940, x: -530, index: 2, side: -1 },
  { z: 900, x: 1030, index: 2, side: 1 },
  { z: 815, x: -1030, index: 2, side: -1 },
  { z: 805, x: 658, index: 9, side: 1 },
  { z: 720, x: -658, index: 10, side: -1 },
  { z: 585, x: 594, index: 8, side: 1 },
  { z: 500, x: -594, index: 6, side: -1 },
  { z: 460, x: 1030, index: 7, side: 1 },
  { z: 375, x: -1030, index: 7, side: -1 },
  { z: 365, x: 530, index: 2, side: 1 },
  { z: 280, x: -530, index: 8, side: -1 },
  { z: 145, x: 658, index: 10, side: 1 },
  { z: 60, x: -658, index: 3, side: -1 },
];

/** [visual, z, estágio antigo, estágio novo, mistura] do Python. */
const BLEND: readonly (readonly [number, number, number, number, number])[] = [
  [0, 60, 0, 0, 0],
  [0, 500, 0, 0, 0],
  [0, 1500, 0, 0, 0],
  [0, 2450, 0, 0, 0],
  [4, 60, 0, 0, 0],
  [4, 500, 0, 0, 0],
  [4, 1500, 0, 0, 0],
  [4, 2450, 0, 0, 0],
  [10, 60, 0, 1, 0.004389],
  [10, 500, 0, 1, 0.011802],
  [10, 1500, 0, 1, 0.040846],
  [10, 2450, 0, 1, 0.082434],
  [20, 60, 0, 1, 0.34008],
  [20, 500, 0, 1, 0.376712],
  [20, 1500, 0, 1, 0.462037],
  [20, 2450, 0, 1, 0.544067],
  [33.4, 60, 0, 1, 0.949989],
  [33.4, 500, 0, 1, 0.966355],
  [33.4, 1500, 0, 1, 0.992054],
  [33.4, 2450, 1, 2, 0.000012],
  [50, 60, 1, 2, 0.327616],
  [50, 500, 1, 2, 0.358477],
  [50, 1500, 1, 2, 0.430406],
  [50, 2450, 1, 2, 0.5],
  [66.7, 60, 1, 2, 0.962716],
  [66.7, 500, 1, 2, 0.974892],
  [66.7, 1500, 1, 2, 0.99397],
  [66.7, 2450, 2, 2, 0],
  [80, 60, 2, 2, 0],
  [80, 500, 2, 2, 0],
  [80, 1500, 2, 2, 0],
  [80, 2450, 2, 2, 0],
  [100, 60, 2, 2, 0],
  [100, 500, 2, 2, 0],
  [100, 1500, 2, 2, 0],
  [100, 2450, 2, 2, 0],
];

/** [visual, estágio a, estágio b, passo de 0..32 do Python]. */
const MIX: readonly (readonly [number, number, number, number])[] = [
  [0, 0, 0, 0],
  [4, 0, 0, 0],
  [5, 0, 1, 0],
  [10, 0, 1, 3],
  [20, 0, 1, 17],
  [50, 1, 2, 16],
  [80, 2, 2, 0],
  [100, 2, 2, 0],
  [4.99, 0, 0, 0],
  [33.4, 1, 2, 0],
  [66.7, 2, 2, 0],
];

/** [progresso, espacial, alfa do Python]. */
const ALPHA: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [0, 0.2, 0],
  [0, 0.5, 0],
  [0, 1, 0],
  [0.25, 0, 0.375],
  [0.25, 0.2, 0.275],
  [0.25, 0.5, 0.125],
  [0.25, 1, 0],
  [0.5, 0, 0.75],
  [0.5, 0.2, 0.65],
  [0.5, 0.5, 0.5],
  [0.5, 1, 0.25],
  [1, 0, 1],
  [1, 0.2, 1],
  [1, 0.5, 1],
  [1, 1, 1],
];

function place(distance: number, stage: number, reduced: boolean, biome: string): PaintedPlacement[] {
  return paintedPlacements(distance, stage, reduced, biome, []);
}

describe("constantes da cenografia", () => {
  it("espaçamento e alturas dos 12 bancos iguais ao Python", () => {
    expect(PAINTED_SPACING).toBe(220);
    expect(PAINTED_HEIGHTS).toEqual([170, 230, 235, 270, 170, 180, 230, 285, 190, 140, 180, 200]);
  });
});

describe("paintedSceneryIndex", () => {
  it("segue a tabela do Python para sequência -3..10, lados e estágios", () => {
    for (const row of SCENERY) {
      row.indices.forEach((expected, i) => {
        expect(
          paintedSceneryIndex(-3 + i, row.side, row.stage),
          `seq ${-3 + i} lado ${row.side} estágio ${row.stage}`,
        ).toBe(expected);
      });
    }
  });

  it("usa módulo com sinal para sequências negativas", () => {
    expect(paintedSceneryIndex(-1, -1, 0)).toBe(1);
    expect(paintedSceneryIndex(-3, 1, 0)).toBe(0);
  });
});

describe("paintedPlacements", () => {
  it("posições completas em distância 0, estágio 0, modo normal (Amazônia)", () => {
    expect(place(0, 0, false, "amazonia")).toEqual(PLACEMENTS_0_S0);
  });

  it("posições completas em distância 1234.5, estágio 0 (Amazônia)", () => {
    expect(place(1234.5, 0, false, "amazonia")).toEqual(PLACEMENTS_1234_S0);
  });

  it("posições completas em distância 1234.5, estágio 2, modo reduzido (Caatinga)", () => {
    expect(place(1234.5, 2, true, "caatinga")).toEqual(PLACEMENTS_1234_S2_REDUZIDO_CAATINGA);
  });

  it("posições completas em distância 5000, estágio 2 (Caatinga)", () => {
    expect(place(5000, 2, false, "caatinga")).toEqual(PLACEMENTS_5000_S2_CAATINGA);
  });

  it("ordena de longe para perto e reaproveita o vetor de saída", () => {
    const out: PaintedPlacement[] = [{ z: 0, x: 0, index: 0, side: 0 }];
    const result = paintedPlacements(1234.5, 0, false, "amazonia", out);
    expect(result).toBe(out);
    expect(result).toEqual(PLACEMENTS_1234_S0);
    const zs = result.map((p) => p.z);
    expect(zs).toEqual([...zs].sort((a, b) => b - a));
  });

  it("modo reduzido tem só metade dos setores de cada lado e nenhum detalhe", () => {
    const reduced = place(5000, 0, true, "amazonia");
    expect(reduced.length).toBe(11);
    expect(reduced.every((p) => p.x !== 1030 && p.x !== -1030)).toBe(true);
  });

  it("na Amazônia o marco 3 vira o porto (1); na Caatinga ele aparece", () => {
    expect(place(0, 2, false, "amazonia").some((p) => p.index === 3)).toBe(false);
    expect(place(0, 2, false, "caatinga").some((p) => p.index === 3)).toBe(true);
  });
});

describe("paintedStageBlend", () => {
  it.each(BLEND)("visual %s, z %s -> [%s, %s, %s]", (visual, z, a, b, mix) => {
    const [ga, gb, gm] = paintedStageBlend(visual, z);
    expect(ga).toBe(a);
    expect(gb).toBe(b);
    expect(gm).toBeCloseTo(mix, 5);
  });
});

describe("paintedStageMix", () => {
  it.each(MIX)("visual %s -> estágios %s e %s, passo %s", (visual, a, b, step) => {
    const [ga, gb, progress] = paintedStageMix(visual);
    expect(ga).toBe(a);
    expect(gb).toBe(b);
    expect(Math.round(progress * 32)).toBe(step);
  });

  it("fica industrial até 5% e termina em solarpunk puro", () => {
    expect(paintedStageMix(4.99)).toEqual([0, 0, 0]);
    expect(paintedStageMix(100)).toEqual([2, 2, 0]);
  });
});

describe("backdropBandAlpha", () => {
  it.each(ALPHA)("progresso %s, espacial %s -> %s", (progress, spatial, alpha) => {
    expect(backdropBandAlpha(progress, spatial)).toBeCloseTo(alpha, 6);
  });
});
