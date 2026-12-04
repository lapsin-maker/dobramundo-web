import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BIOMES } from "../content";
import type { Biome } from "../content";
import { DECOR_CYCLE, FOV, WIDTH } from "../rules/config";
import {
  CUTOUT_SIZES,
  SKY_CUTOUT_Z,
  cutoutAspect,
  cutoutExtent,
  cutoutNamesOf,
  cutoutsForBiome,
  isCutout,
  obstacleCutouts,
  sceneryCutouts,
  skylineCutouts,
  skyCenterPx,
  skyCutouts,
  skyDecorStart,
  skyWorldPoint,
  horizonVehicleAmount,
  horizonModelExtent,
} from "./cutouts";
import { isKnownModel, segmentPlacements } from "./sceneryPlan";
import type { Placement } from "./sceneryPlan";

function biomeOf(key: string): Biome {
  const biome = BIOMES[key];
  if (biome === undefined) throw new Error(key);
  return biome;
}

const amazonia = biomeOf("amazonia");
const caatinga = biomeOf("caatinga");

describe("tabela de tamanhos", () => {
  it("é igual ao manifesto dos desenhos da era final", () => {
    const manifest = JSON.parse(readFileSync("public/art/era_final/manifesto.json", "utf8")) as {
      desenhos: { nome: string; largura: number; altura: number }[];
    };
    const expected = Object.fromEntries(manifest.desenhos.map((d) => [d.nome, [d.largura, d.altura]]));
    expect(CUTOUT_SIZES).toEqual(expected);
  });

  it("todo desenho do manifesto existe como arquivo WebP", () => {
    for (const name of Object.keys(CUTOUT_SIZES)) {
      expect(() => readFileSync(`public/art/era_final/${name}.webp`)).not.toThrow();
    }
  });
});

describe("isCutout e tamanho", () => {
  it("só os desenhos EF_ do manifesto são recortes; modelos 3D não", () => {
    expect(isCutout("EF_PosteSolar")).toBe(true);
    expect(isCutout("EF_NaoExiste")).toBe(false);
    expect(isCutout("AM_Samauma")).toBe(false);
    expect(isCutout("toString")).toBe(false);
    expect(Object.keys(CUTOUT_SIZES).every((n) => n.startsWith("EF_") && !isKnownModel(n))).toBe(true);
  });

  it("a largura segue a proporção do arquivo na altura que o bioma manda", () => {
    const [w, h] = CUTOUT_SIZES["EF_ResidencialTerracos"] as readonly [number, number];
    const extent = cutoutExtent("EF_ResidencialTerracos", 385);
    expect(extent.height).toBe(385);
    expect(extent.width).toBeCloseTo((385 * w) / h, 9);
    expect(cutoutAspect("EF_ResidencialTerracos")).toBeCloseTo(w / h, 9);
    expect(cutoutAspect("desconhecido")).toBe(1);
    expect(cutoutExtent("EF_PosteSolar", 0).width).toBe(0);
  });
});

describe("quais nomes viram recorte", () => {
  it("todo EF_ citado por um bioma tem desenho", () => {
    for (const biome of [amazonia, caatinga]) {
      expect(cutoutNamesOf(biome).length).toBeGreaterThan(0);
      expect(cutoutNamesOf(biome).every(isCutout)).toBe(true);
    }
  });

  it("o cenário solarpunk usa os desenhos da lista de cada bioma e nada mais", () => {
    const amazon = sceneryCutouts(amazonia);
    expect(amazon).toContain("EF_ResidencialTerracos");
    expect(amazon).toContain("EF_PosteSolar");
    expect(amazon).toContain("EF_ArvoreArtNouveau");
    expect(amazon).not.toContain("EF_MercadoBambu"); // só no horizonte da Amazônia
    expect(sceneryCutouts(caatinga)).toContain("EF_MercadoBambu");
    expect(amazon).toEqual([...amazon].sort());
    expect(new Set(amazon).size).toBe(amazon.length);
  });

  it("o céu traz o veículo do horizonte (bonde) e os adornos; o barco da Amazônia é modelo 3D", () => {
    expect(skyCutouts(caatinga)).toEqual(["EF_BalaoSolar", "EF_BondeVLT", "EF_Dirigivel"]);
    expect(skyCutouts(amazonia)).toEqual(["EF_BalaoSolar", "EF_Dirigivel"]);
  });

  it("cutoutsForBiome é a união ordenada, sem repetição", () => {
    for (const biome of [amazonia, caatinga]) {
      const all = cutoutsForBiome(biome);
      const parts = [
        ...sceneryCutouts(biome),
        ...skyCutouts(biome),
        ...obstacleCutouts(biome),
        ...skylineCutouts(biome),
      ];
      expect(all).toEqual([...new Set(parts)].sort());
    }
  });
});

describe("recortes no plano das margens", () => {
  const known = (name: string): boolean => isKnownModel(name) || isCutout(name);
  const run = (biome: Biome, solar: number): Placement[] => {
    const out: Placement[] = [];
    for (let seg = 0; seg < 80; seg++) segmentPlacements(biome, seg, seg * 160, 1, solar, known, out);
    return out;
  };

  it("com o estágio solar os recortes aparecem nas duas fileiras e dos dois lados", () => {
    for (const biome of [amazonia, caatinga]) {
      const cut = run(biome, 1).filter((p) => isCutout(p.model));
      expect(cut.length).toBeGreaterThan(0);
      expect(new Set(cut.map((p) => p.row))).toEqual(new Set(["mid", "margin"]));
      expect(new Set(cut.map((p) => p.side))).toEqual(new Set([-1, 1]));
      expect(cut.every((p) => p.era === "solar")).toBe(true);
    }
  });

  it("recorte cresce com o estágio solar, como o resto do cenário", () => {
    const cut = run(caatinga, 0.5).filter((p) => isCutout(p.model) && p.era === "solar");
    expect(cut.length).toBeGreaterThan(0);
    expect(cut.every((p) => Math.abs(p.grow - 0.5) < 1e-9)).toBe(true);
  });

  it("sem estágio solar não há recorte; e sem textura carregada a peça é pulada", () => {
    expect(run(caatinga, 0).some((p) => isCutout(p.model))).toBe(false);
    const noCutouts: Placement[] = [];
    for (let seg = 0; seg < 80; seg++) segmentPlacements(caatinga, seg, seg * 160, 1, 1, isKnownModel, noCutouts);
    expect(noCutouts.some((p) => isCutout(p.model))).toBe(false);
    expect(noCutouts.length).toBeGreaterThan(0);
  });

  it("as alturas dos recortes são as do bioma", () => {
    const heights = new Map<string, number>();
    for (const [name, h] of [...caatinga.solarMid, ...caatinga.solarMargin]) heights.set(name, h);
    for (const p of run(caatinga, 1).filter((q) => isCutout(q.model))) expect(p.height).toBe(heights.get(p.model));
  });
});

describe("céu", () => {
  it("o ponto do mundo volta ao mesmo pixel de referência da câmera do Python", () => {
    const p = skyWorldPoint(0, WIDTH / 2, 215, SKY_CUTOUT_Z);
    expect(p.x).toBeCloseTo(0, 9);
    expect(p.y).toBeCloseTo(155, 9); // altura da câmera = linha do horizonte
    const q = skyWorldPoint(40, WIDTH / 2 + FOV, 215 + FOV, SKY_CUTOUT_Z);
    expect(q.x).toBeCloseTo(40 + SKY_CUTOUT_Z, 6);
    expect(q.y).toBeCloseTo(155 - SKY_CUTOUT_Z, 6);
  });

  it("o item anda com a velocidade, dá a volta no ciclo e a paralaxe o desloca com a câmera", () => {
    const start = skyCenterPx(100, 10, 0, 0, 0.1, 40);
    expect(start).toBeCloseTo(100 - 350 + 20, 9);
    expect(skyCenterPx(100, 10, 5, 0, 0.1, 40)).toBeCloseTo(start + 50, 9);
    expect(skyCenterPx(100, 10, DECOR_CYCLE / 10, 0, 0.1, 40)).toBeCloseTo(start, 6);
    expect(skyCenterPx(100, 10, 0, 100, 0.1, 40)).toBeCloseTo(start - 10, 9);
    expect(skyCenterPx(100, -46, 1e6, 0, 0.25, 40)).toBeGreaterThanOrEqual(-350);
    expect(skyCenterPx(100, -46, 1e6, 0, 0.25, 40)).toBeLessThan(DECOR_CYCLE);
  });

  it("os adornos começam espalhados pelo ciclo", () => {
    expect(skyDecorStart(0, 3)).toBe(0);
    expect(skyDecorStart(1, 3)).toBeCloseTo(DECOR_CYCLE / 3 + 120, 9);
    expect(skyDecorStart(2, 3)).toBeGreaterThan(skyDecorStart(1, 3));
  });
});

describe("veículo do horizonte no desafio", () => {
  it("barco em Manaus e bonde em Petrolina aparecem 15% mais, até 1", () => {
    expect(horizonVehicleAmount("EF_BondeVLT", 0.5, ["tram"])).toBeCloseTo(0.575);
    expect(horizonVehicleAmount("AM_BarcoRegional", 0.95, ["boat"])).toBe(1);
    expect(horizonVehicleAmount("EF_BondeVLT", 0.5, ["boat"])).toBe(0.5);
    expect(horizonVehicleAmount("EF_BondeVLT", 0.5, [])).toBe(0.5);
  });
});

describe("barco do horizonte (modelo 3D)", () => {
  it("a placa do barco tem a proporção do casco (6,01 m por 2,4 m) na altura de referência", () => {
    const extent = horizonModelExtent(6.01 / 2.4, 22);
    expect(extent.height).toBe(22);
    expect(extent.width).toBeCloseTo(55.09, 2);
  });

  it("o barco não é um recorte e anda para a esquerda com a mesma conta do bonde", () => {
    expect(isCutout("AM_BarcoRegional")).toBe(false);
    expect(amazonia.horizonVehicle[0]).toBe("AM_BarcoRegional");
    const width = horizonModelExtent(6.01 / 2.4, amazonia.horizonVehicle[1]).width;
    const a = skyCenterPx(500, -amazonia.horizonVehicle[2], 0, 0, amazonia.horizonVehicle[3], width);
    const b = skyCenterPx(500, -amazonia.horizonVehicle[2], 0.1, 0, amazonia.horizonVehicle[3], width);
    expect(b).toBeLessThan(a);
  });
});
