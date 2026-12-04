import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Biome } from "../content";
import { BIOMES } from "../content";
import { LOWPOLY_MODELS } from "./modelNames";
import {
  WASTE_MODELS,
  dominantEra,
  isKnownModel,
  modelsForBiome,
  obstacleModels,
  pickPiece,
  segmentPlacements,
  stageLists,
  themeSpecs,
} from "./sceneryPlan";
import type { Placement } from "./sceneryPlan";

function biomeOf(key: string): Biome {
  const biome = BIOMES[key];
  if (biome === undefined) throw new Error(key);
  return biome;
}

const amazonia = biomeOf("amazonia");
const caatinga = biomeOf("caatinga");
const all = (): boolean => true;
const known = (name: string): boolean => isKnownModel(name);

describe("modelNames", () => {
  it("é igual ao manifesto dos GLB", () => {
    const manifest = JSON.parse(readFileSync("public/models/lowpoly/manifesto.json", "utf8")) as {
      modelos: { nome: string }[];
    };
    expect([...LOWPOLY_MODELS].sort()).toEqual(manifest.modelos.map((m) => m.nome).sort());
  });
});

describe("modelsForBiome", () => {
  it("só traz modelos do bioma, os extras solarpunk e os resíduos", () => {
    const names = modelsForBiome(caatinga);
    expect(names.some((n) => n.startsWith("CA_"))).toBe(true);
    expect(names.some((n) => n.startsWith("AM_"))).toBe(false);
    for (const waste of WASTE_MODELS) expect(names).toContain(waste);
    expect(names).toContain("VL_PaineisSolares");
    expect(names.every(isKnownModel)).toBe(true);
    expect(names).toEqual([...names].sort());
  });

  it("a Amazônia não carrega a Caatinga", () => {
    const names = modelsForBiome(amazonia);
    expect(names.some((n) => n.startsWith("AM_"))).toBe(true);
    expect(names.some((n) => n.startsWith("CA_"))).toBe(false);
  });

  it("obstáculos de cada bioma existem como GLB", () => {
    for (const biome of [amazonia, caatinga]) {
      const names = obstacleModels(biome);
      expect(names.length).toBeGreaterThan(0);
      expect(names.every(isKnownModel)).toBe(true);
    }
  });
});

describe("pickPiece", () => {
  const specs: [string, number][] = [
    ["a", 1],
    ["b", 2],
    ["c", 3],
    ["d", 4],
  ];
  it("anda pela lista e desloca o lado direito para a metade", () => {
    expect(pickPiece(specs, 0, -1, all)?.[0]).toBe("a");
    expect(pickPiece(specs, 1, -1, all)?.[0]).toBe("b");
    expect(pickPiece(specs, 0, 1, all)?.[0]).toBe("c");
    expect(pickPiece(specs, 5, -1, all)?.[0]).toBe("b");
  });
  it("pula o que não existe e devolve null se nada existe", () => {
    expect(pickPiece(specs, 0, -1, (n) => n !== "a")?.[0]).toBe("b");
    expect(pickPiece(specs, 0, -1, () => false)).toBeNull();
    expect(pickPiece([], 0, -1, all)).toBeNull();
  });
});

describe("dominantEra", () => {
  it("segue a parcela verde e solar", () => {
    expect(dominantEra(0, 0)).toBe("industrial");
    expect(dominantEra(0.8, 0.2)).toBe("green");
    expect(dominantEra(1, 0.9)).toBe("solar");
  });
});

describe("segmentPlacements", () => {
  const run = (biome: typeof caatinga, green: number, solar: number): Placement[] => {
    const out: Placement[] = [];
    for (let seg = 0; seg < 60; seg++) segmentPlacements(biome, seg, seg * 160, green, solar, known, out);
    return out;
  };

  it("no estágio industrial só há peças industriais, com modelos do bioma", () => {
    for (const biome of [amazonia, caatinga]) {
      const placed = run(biome, 0, 0);
      expect(placed.length).toBeGreaterThan(0);
      expect(placed.every((p) => p.era === "industrial" && p.grow === 1)).toBe(true);
      expect(placed.every((p) => isKnownModel(p.model))).toBe(true);
    }
  });

  it("no despertar misturam industrial e verde, e o que cresce vai de 0 a 1", () => {
    const placed = run(caatinga, 0.5, 0);
    expect(new Set(placed.map((p) => p.era))).toEqual(new Set(["industrial", "green"]));
    expect(placed.every((p) => p.grow > 0 && p.grow <= 1)).toBe(true);
  });

  it("no solarpunk só há peças solares e entram os extras da vila", () => {
    const placed = run(caatinga, 1, 1);
    expect(placed.every((p) => p.era === "solar")).toBe(true);
    const models = new Set(placed.map((p) => p.model));
    expect(models.has("VL_PaineisSolares") || models.has("VL_TelhadoVerde")).toBe(true);
  });

  it("solar parcial faz a peça solar crescer e a anterior afundar", () => {
    const placed = run(caatinga, 1, 0.5);
    const solar = placed.filter((p) => p.era === "solar");
    const green = placed.filter((p) => p.era === "green");
    expect(solar.length).toBeGreaterThan(0);
    expect(green.length).toBeGreaterThan(0);
    expect(solar.every((p) => Math.abs(p.grow - 0.5) < 1e-9)).toBe(true);
    expect(green.every((p) => Math.abs(p.grow - 0.5) < 1e-9)).toBe(true);
  });

  it("sem nenhum GLB carregado não há peças", () => {
    expect(segmentPlacements(caatinga, 0, 0, 0, 0, () => false)).toEqual([]);
  });
});

describe("cenário pelo tema do desafio (TrackLayer.theme_specs)", () => {
  const amazonia = biomeOf("amazonia");
  const caatinga = biomeOf("caatinga");
  const names = (specs: readonly (readonly [string, number])[]): string[] => specs.map((s) => s[0]);

  it("sem tema, as listas ficam como estão", () => {
    expect(themeSpecs(amazonia.greenMid, "green", [], amazonia)).toBe(amazonia.greenMid);
    expect(stageLists(amazonia).greenMid).toBe(amazonia.greenMid);
  });

  it("barco: porto e balsa repetem no industrial; palafitas e flutuantes no verde", () => {
    const industrial = themeSpecs(amazonia.industrialMid, "industrial", ["boat"], amazonia);
    const extra = names(industrial.slice(amazonia.industrialMid.length));
    expect(extra.length).toBeGreaterThan(0);
    for (const name of extra) expect(name.toLowerCase()).toMatch(/porto|balsa|container/);
    const green = themeSpecs(amazonia.greenMid, "green", ["boat"], amazonia);
    for (const name of names(green.slice(amazonia.greenMid.length)))
      expect(name.toLowerCase()).toMatch(/palafita|flutuante/);
  });

  it("pomares na Caatinga trazem as frutíferas da lista final, sem equipamento solar", () => {
    const green = themeSpecs(caatinga.greenMid, "green", ["fruit_trees"], caatinga);
    const extra = names(green.slice(caatinga.greenMid.length));
    expect(extra.length).toBeGreaterThan(0);
    for (const name of extra) expect(name.toLowerCase()).toMatch(/mangueira|videira|juazeiro/);
  });

  it("o estágio manda: o tema só repete peças do próprio estágio", () => {
    for (const tags of [["boat"], ["trees"], ["solar", "wind"]]) {
      const lists = stageLists(amazonia, tags);
      for (const name of names(lists.industrialMid)) expect(names(amazonia.industrialMid)).toContain(name);
    }
  });

  it("os trechos usam as listas inclinadas quando há tema", () => {
    const known = (): boolean => true;
    const plain: Placement[] = [];
    const themed: Placement[] = [];
    for (let seg = 0; seg < 120; seg++) {
      segmentPlacements(amazonia, seg, seg * 160, 0, 0, known, plain);
      segmentPlacements(amazonia, seg, seg * 160, 0, 0, known, themed, ["boat"]);
    }
    const port = (list: Placement[]): number => list.filter((p) => /porto|balsa|container/i.test(p.model)).length;
    expect(port(themed)).toBeGreaterThan(port(plain));
  });
});
