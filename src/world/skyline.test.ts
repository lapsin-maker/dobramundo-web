import { describe, expect, it } from "vitest";
import { BIOMES } from "../content";
import type { Biome } from "../content";
import { FAR_BACK_RATIO, FAR_DRIFT_PX, FAR_SHIFT_PX, FAR_TILE, WIDTH } from "../rules/config";
import { cutoutAspect, isCutout, skylineCutouts } from "./cutouts";
import { isKnownModel } from "./sceneryPlan";
import {
  SKYLINE_ROWS,
  layoutSkyline,
  skylineNames,
  skylineOffset,
  skylineOpacities,
  skylineScreenLeft,
  skylineStages,
} from "./skyline";

function biomeOf(key: string): Biome {
  const biome = BIOMES[key];
  if (biome === undefined) throw new Error(key);
  return biome;
}

const amazonia = biomeOf("amazonia");
const caatinga = biomeOf("caatinga");
const square = (): number => 1;

describe("estágios das silhuetas", () => {
  it("a cidade solarpunk e a indústria ficam na fileira de trás; a flora na da frente", () => {
    const stages = skylineStages(caatinga);
    expect(stages.map((s) => [s.stage, s.row])).toEqual([
      ["industrial", "back"],
      ["green", "front"],
      ["solar", "back"],
    ]);
    expect(stages[0]?.haze).toBeCloseTo(0.72, 9);
    expect(stages[1]?.haze).toBeCloseTo(0.45, 9);
    expect(stages[2]?.haze).toBeCloseTo(0.72 * 0.8, 9);
  });

  it("todo nome de silhueta é desenho EF_ ou modelo low-poly", () => {
    for (const biome of [amazonia, caatinga]) {
      const names = skylineNames(biome);
      expect(names.length).toBeGreaterThan(0);
      expect(names.every((n) => isCutout(n) || isKnownModel(n))).toBe(true);
    }
  });

  it("o horizonte solarpunk usa recortes EF_ e modelos do bioma", () => {
    const solar = skylineStages(caatinga)[2]?.layout.map(([n]) => n) ?? [];
    expect(solar.some((n) => n.startsWith("EF_"))).toBe(true);
    expect(solar.some((n) => n.startsWith("CA_"))).toBe(true);
    expect(skylineCutouts(caatinga)).toContain("EF_ResidencialTerracos");
    expect(skylineCutouts(caatinga)).toContain("EF_EscolaTaipa");
    expect(skylineCutouts(amazonia)).toContain("EF_TorreEolica");
    expect(skylineCutouts(amazonia)).toEqual([...skylineCutouts(amazonia)].sort());
  });
});

describe("opacidade por estágio", () => {
  it("começa só indústria, passa à flora e a cidade solarpunk vem com a parcela solar", () => {
    expect(skylineOpacities(0, 0)).toEqual({ industrial: 1, green: 0, solar: 0 });
    const mid = skylineOpacities(0.4, 0);
    expect(mid.industrial + mid.green).toBeCloseTo(1, 9);
    expect(mid.industrial).toBeGreaterThan(0);
    expect(mid.green).toBeGreaterThan(0);
    expect(skylineOpacities(1, 0.5)).toEqual({ industrial: 0, green: 1, solar: 0.5 });
    expect(skylineOpacities(1, 1).solar).toBe(1);
  });
});

describe("posição na faixa", () => {
  it("segue o passo do Python: largura pela proporção e 0,78·largura + 14 + (i·37 mod 45)", () => {
    const layout = [
      ["EF_ResidencialTerracos", 104],
      ["EF_TorreEolica", 118],
    ] as const;
    const items = layoutSkyline(layout, (n) => cutoutAspect(n));
    expect(items[0]?.left).toBe(0);
    const w0 = Math.trunc(cutoutAspect("EF_ResidencialTerracos") * 104);
    expect(items[0]?.width).toBe(w0);
    expect(items[1]?.left).toBe(Math.trunc(w0 * 0.78 + 14));
    const w1 = Math.trunc(cutoutAspect("EF_TorreEolica") * 118);
    expect(items[2]?.left).toBe(Math.trunc(w0 * 0.78 + 14 + w1 * 0.78 + 14 + 37));
    expect(items[2]?.name).toBe("EF_ResidencialTerracos"); // a lista se repete
    const last = items[items.length - 1];
    expect(last?.left).toBeLessThan(FAR_TILE);
    expect(items.every((it, i) => i === 0 || it.left > (items[i - 1]?.left ?? 0))).toBe(true);
  });

  it("pula o desenho que não existe e devolve vazio sem nenhum", () => {
    const layout = [
      ["A", 50],
      ["B", 60],
    ] as const;
    const onlyB = layoutSkyline(layout, (n) => (n === "B" ? 1 : null));
    expect(onlyB.length).toBeGreaterThan(0);
    expect(onlyB.every((i) => i.name === "B")).toBe(true);
    expect(layoutSkyline(layout, () => null)).toEqual([]);
  });

  it("espaçamento extra afasta as peças (indústria regional no lugar das genéricas)", () => {
    const layout = [["A", 80]] as const;
    expect(layoutSkyline(layout, square, 2).length).toBeLessThan(layoutSkyline(layout, square, 0).length);
  });

  it("os três estágios dos dois biomas enchem a faixa com peças dentro do limite", () => {
    for (const biome of [amazonia, caatinga]) {
      for (const spec of skylineStages(biome)) {
        const items = layoutSkyline(spec.layout, (n) => (isCutout(n) ? cutoutAspect(n) : 1), spec.sparse);
        expect(items.length).toBeGreaterThan(2);
        expect(items.every((i) => i.left >= 0 && i.left < FAR_TILE && i.height <= 160)).toBe(true);
      }
    }
  });

  it("o deslocamento junta câmera e distância, mais lento atrás, com a folga fixa da fileira", () => {
    expect(skylineOffset("front", 100, 1000)).toBeCloseTo(100 * FAR_SHIFT_PX + 1000 * FAR_DRIFT_PX, 9);
    expect(skylineOffset("back", 100, 1000)).toBeCloseTo(
      (100 * FAR_SHIFT_PX + 1000 * FAR_DRIFT_PX) * FAR_BACK_RATIO + 700,
      9,
    );
    expect(SKYLINE_ROWS.back.z).toBeGreaterThan(SKYLINE_ROWS.front.z);
  });

  it("a cópia visível da peça aparece na tela, inclusive a que cruza a emenda da faixa", () => {
    expect(skylineScreenLeft(300, 100, 0)).toBe(300);
    expect(skylineScreenLeft(300, 100, 250)).toBe(50);
    expect(skylineScreenLeft(300, 100, 700)).toBeNull();
    expect(skylineScreenLeft(FAR_TILE - 40, 120, 0)).toBe(-40);
    expect(skylineScreenLeft(300, 100, FAR_TILE + 250)).toBe(50);
    const x = skylineScreenLeft(500, 80, 123);
    expect(x === null || (x < WIDTH && x + 80 > 0)).toBe(true);
  });
});
