import { describe, expect, it } from "vitest";
import { BIOMES } from "../content";
import type { Biome, ObstacleSpec } from "../content";
import { cutoutAspect, cutoutsForBiome, obstacleCutouts } from "./cutouts";
import { isObstacleCutout, obstacleCutoutBox } from "./obstacleCutouts";
import { isKnownModel } from "./sceneryPlan";

function biomeOf(key: string): Biome {
  const biome = BIOMES[key];
  if (biome === undefined) throw new Error(key);
  return biome;
}

const amazonia = biomeOf("amazonia");
const caatinga = biomeOf("caatinga");

const solarSpecs = (biome: Biome): ObstacleSpec[] => Object.values(biome.solarObstacles).flat();

describe("obstáculos da era final como recortes", () => {
  it("os dez desenhos finais dos dois biomas são recortes, e nenhum tem modelo 3D", () => {
    const wanted = [
      "EF_LotusSolar",
      "EF_Compostor",
      "EF_PassarelaFauna",
      "EF_ArcoTrepadeira",
      "EF_TorreEolica",
      "EF_FotoBiorreator",
      "EF_CanteiroBiorretencao",
      "EF_PergolaPraca",
      "EF_ViadutoPomar",
      "EF_TorreWarka",
    ];
    const found = new Set<string>();
    for (const biome of [amazonia, caatinga]) {
      for (const spec of solarSpecs(biome).filter(isObstacleCutout)) {
        found.add(spec.sprite);
        expect(isKnownModel(spec.sprite)).toBe(false);
      }
    }
    expect([...found].sort()).toEqual([...wanted].sort());
  });

  it("obstáculo com modelo 3D (AM_/CA_) ou industrial sem desenho não vira recorte", () => {
    for (const biome of [amazonia, caatinga]) {
      const all = [...Object.values(biome.industrialObstacles).flat(), ...solarSpecs(biome)];
      for (const spec of all) {
        expect(isObstacleCutout(spec)).toBe(spec.sprite.startsWith("EF_"));
        if (isKnownModel(spec.sprite)) expect(isObstacleCutout(spec)).toBe(false);
      }
    }
  });

  it("a placa tem a base no chão, a altura do obstáculo e a largura pela proporção do desenho", () => {
    for (const biome of [amazonia, caatinga]) {
      for (const spec of solarSpecs(biome).filter(isObstacleCutout)) {
        const box = obstacleCutoutBox(spec, 123);
        expect(box.x).toBe(123);
        expect(box.height).toBe(spec.visualHeight);
        expect(box.y).toBeCloseTo(spec.visualHeight / 2, 9);
        expect(box.width).toBeCloseTo(spec.visualHeight * cutoutAspect(spec.sprite), 9);
      }
    }
  });

  it("o portão se lê como passável: o arco passa do vão livre e é mais largo que alto", () => {
    for (const biome of [amazonia, caatinga]) {
      for (const spec of solarSpecs(biome).filter((s) => isObstacleCutout(s) && s.kind === "gate")) {
        const box = obstacleCutoutBox(spec, 0);
        expect(box.height).toBeGreaterThan(spec.yMin);
        expect(box.width).toBeGreaterThan(box.height);
      }
    }
  });

  it("os desenhos dos obstáculos entram na carga do bioma, também na qualidade baixa", () => {
    for (const biome of [amazonia, caatinga]) {
      const names = obstacleCutouts(biome);
      expect(names.length).toBeGreaterThan(0);
      for (const name of names) expect(cutoutsForBiome(biome)).toContain(name);
    }
    expect(obstacleCutouts(caatinga)).toContain("EF_TorreWarka");
    expect(obstacleCutouts(amazonia)).not.toContain("EF_TorreWarka");
  });
});
