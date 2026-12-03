// Portado de tests/test_progress.py (só os casos sem persistência nem cenas).
import { describe, expect, it } from "vitest";
import { PLANE_PARTS, VILLAGE_UPGRADES, canAfford, missing, planeStats, starsFor } from "./progress";

describe("progress", () => {
  it.each([
    [10, 0],
    [33.4, 1],
    [70, 2],
    [100, 2],
  ])("estrelas sem peças: %s -> %s", (value, stars) => {
    expect(starsFor(value, { leme: 1 }, {})).toBe(stars);
  });

  it("terceira estrela com peças", () => {
    expect(starsFor(100.0, { leme: 1, quilha: 1 }, { leme: 2, quilha: 1 })).toBe(3);
  });

  it("custos", () => {
    expect(canAfford({ papel: 5 }, { papel: 5 })).toBe(true);
    expect(canAfford({ papel: 4 }, { papel: 5 })).toBe(false);
    expect(missing({ papel: 1 }, { papel: 5, vidro: 2 })).toEqual({ papel: 4, vidro: 2 });
  });

  it("peças não compram conforto de controle", () => {
    const stats = planeStats({ estabilizador: 2, leme: 2, quilha: 2 });
    expect(stats).toEqual(planeStats({}));
  });

  it("catálogo de melhorias coerente", () => {
    expect(VILLAGE_UPGRADES).toHaveLength(8);
    expect(new Set(VILLAGE_UPGRADES.map((u) => u.key)).size).toBe(8);
    expect(PLANE_PARTS.every((p) => p.levelCosts.length === 2)).toBe(true);
  });

  it("primeiras obras têm custos de entrada e compra nunca deixa saldo negativo", () => {
    const costs = Object.fromEntries(VILLAGE_UPGRADES.map((u) => [u.key, u.cost]));
    expect(costs["ponto_troca"]).toEqual({ papel: 8, plastico: 8 });
    expect(costs["horta"]).toEqual({ papel: 24, vidro: 16 });
    const wallet: Record<string, number> = { papel: 8, plastico: 8, vidro: 16 };
    for (const key of ["ponto_troca", "horta"]) {
      const cost = costs[key];
      if (cost && canAfford(wallet, cost)) {
        for (const [resource, amount] of Object.entries(cost)) wallet[resource] = (wallet[resource] ?? 0) - amount;
      }
      expect(Object.values(wallet).every((amount) => amount >= 0)).toBe(true);
    }
  });
});
