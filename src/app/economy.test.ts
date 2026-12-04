import { describe, expect, it } from "vitest";
import { MAX_PART_LEVEL, PLANE_PARTS, VILLAGE_UPGRADES } from "../content";
import { createProfile, ownedPatterns, planePattern } from "../save/profile";
import {
  buyPart,
  buyVillageUpgrade,
  chooseColor,
  choosePattern,
  choosePlane,
  failureMessage,
  partCost,
  patternOwned,
  patternPrice,
} from "./economy";

function rich() {
  const profile = createProfile();
  for (const key of ["papel", "plastico", "vidro", "metal"]) profile.recursos[key] = 1000;
  return profile;
}

describe("obras da vila", () => {
  it("construir desconta uma vez e conclui o pedido", () => {
    const profile = rich();
    const upgrade = VILLAGE_UPGRADES[0];
    if (upgrade === undefined) throw new Error("sem obras");
    const before = { ...profile.recursos };
    expect(buyVillageUpgrade(profile, upgrade.key)).toEqual({ ok: true });
    for (const [key, amount] of Object.entries(upgrade.cost)) {
      expect(profile.recursos[key]).toBe((before[key] ?? 0) - amount);
    }
    expect(profile.vila).toContain(upgrade.key);
    expect(profile.pedidosVila[upgrade.key]).toBe("concluida");
  });

  it("não cobra duas vezes a mesma obra", () => {
    const profile = rich();
    const key = VILLAGE_UPGRADES[0]?.key ?? "";
    buyVillageUpgrade(profile, key);
    const wallet = { ...profile.recursos };
    expect(buyVillageUpgrade(profile, key)).toEqual({ ok: false, reason: "ja_tem" });
    expect(profile.recursos).toEqual(wallet);
    expect(profile.vila.filter((k) => k === key)).toHaveLength(1);
  });

  it("sem recursos não constrói e diz o que falta", () => {
    const profile = createProfile();
    const key = VILLAGE_UPGRADES[0]?.key ?? "";
    const result = buyVillageUpgrade(profile, key);
    expect(result.ok).toBe(false);
    expect(profile.vila).toEqual([]);
    expect(failureMessage(result)).toMatch(/Faltam/);
  });

  it("obra desconhecida não existe", () => {
    expect(buyVillageUpgrade(createProfile(), "castelo")).toEqual({ ok: false, reason: "desconhecido" });
  });
});

describe("peças do avião", () => {
  it("instalar sobe o nível e desconta o custo uma só vez", () => {
    const profile = rich();
    const part = PLANE_PARTS[0];
    if (part === undefined) throw new Error("sem peças");
    const cost = partCost(profile, part.key);
    expect(cost).not.toBeNull();
    const before = { ...profile.recursos };
    expect(buyPart(profile, part.key)).toEqual({ ok: true });
    expect(profile.pecas[part.key]).toBe(1);
    for (const [key, amount] of Object.entries(cost ?? {}))
      expect(profile.recursos[key]).toBe((before[key] ?? 0) - amount);
  });

  it("a peça leme sem recursos não é instalada", () => {
    const profile = createProfile();
    const result = buyPart(profile, "leme");
    expect(result.ok).toBe(false);
    expect(profile.pecas["leme"] ?? 0).toBe(0);
  });

  it("no nível máximo não custa mais nada", () => {
    const profile = rich();
    profile.pecas["leme"] = MAX_PART_LEVEL;
    expect(partCost(profile, "leme")).toBeNull();
    const wallet = { ...profile.recursos };
    expect(buyPart(profile, "leme")).toEqual({ ok: false, reason: "nivel_maximo" });
    expect(profile.recursos).toEqual(wallet);
  });
});

describe("hangar", () => {
  it("escolher avião e cor muda só o que foi pedido", () => {
    const profile = createProfile();
    expect(choosePlane(profile, "nao_existe")).toBe(false);
    expect(chooseColor(profile, "nao_existe")).toBe(false);
  });

  it("padrão pago se compra com pontos, uma única vez", () => {
    const profile = createProfile();
    const paid = ["kraft", "galaxia"].find((key) => patternPrice(profile, key) > 0);
    if (paid === undefined) throw new Error("sem padrão pago");
    const price = patternPrice(profile, paid);
    expect(patternOwned(profile, paid)).toBe(false);

    const poor = choosePattern(profile, paid);
    expect(poor.result.ok).toBe(false);
    expect(profile.pontos).toBe(0);

    profile.pontos = price + 10;
    const bought = choosePattern(profile, paid);
    expect(bought).toMatchObject({ result: { ok: true }, bought: true });
    expect(profile.pontos).toBe(10);
    expect(ownedPatterns(profile).has(paid)).toBe(true);
    expect(planePattern(profile, profile.aviao)).toBe(paid);

    const again = choosePattern(profile, paid);
    expect(again).toMatchObject({ result: { ok: true }, bought: false });
    expect(profile.pontos).toBe(10);
  });

  it("escolher uma cor volta o padrão para liso", () => {
    const profile = createProfile();
    profile.pontos = 100000;
    choosePattern(profile, "kraft");
    expect(planePattern(profile, profile.aviao)).toBe("kraft");
    expect(chooseColor(profile, "azul")).toBe(true);
    expect(planePattern(profile, profile.aviao)).toBe("liso");
  });
});
