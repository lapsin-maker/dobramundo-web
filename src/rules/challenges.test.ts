import { describe, expect, it } from "vitest";
import { challengeThemeFor } from "./challenges";
import { COMMUNITY_CHALLENGE_SEEDS } from "./config";

describe("desafios comunitários", () => {
  it("semente publicada nomeia a região de cada bioma", () => {
    const seed = 20261025;
    const amazon = challengeThemeFor("amazonia", seed);
    expect(amazon?.key).toBe("encontro_das_aguas");
    expect(amazon?.decorations).toEqual(["river", "boat"]);
    expect(amazon?.preferredObstacle).toBe("gate");
    expect(challengeThemeFor("caatinga", seed)?.key).toBe("pomares_do_sao_francisco");
  });

  it("cada semente publicada escolhe o tema de mesmo índice", () => {
    const keys = COMMUNITY_CHALLENGE_SEEDS.map((s) => challengeThemeFor("amazonia", s)?.key);
    expect(new Set(keys).size).toBe(4);
  });

  it("semente aleatória, ausente ou bioma sem tema não ganham rótulo", () => {
    expect(challengeThemeFor("amazonia", 12345)).toBeNull();
    expect(challengeThemeFor("amazonia", null)).toBeNull();
    expect(challengeThemeFor("cerrado", 20261025)).toBeNull();
    expect(challengeThemeFor("toString", 20261025)).toBeNull();
  });
});
