import { SRGBColorSpace } from "three";
import { describe, expect, it } from "vitest";
import { AMAZONIA } from "../content";
import { computePalette, createPalette } from "./palette";

const [s0, s1, s2] = AMAZONIA.stages;

function srgb(c: { getRGB: (t: { r: number; g: number; b: number }, cs: string) => unknown }) {
  const t = { r: 0, g: 0, b: 0 };
  c.getRGB(t, SRGBColorSpace);
  return [Math.round(t.r * 255), Math.round(t.g * 255), Math.round(t.b * 255)];
}

describe("computePalette", () => {
  it("no começo do estágio usa as cores do estágio de origem (céu alto com pouca fumaça)", () => {
    const p = computePalette(createPalette(), s1, s2, 0, 50, AMAZONIA.pollutedHaze);
    expect(srgb(p.skyTop)).toEqual([...s1.skyTop]);
    expect(srgb(p.skyHorizon)).toEqual([...s1.skyHorizon]);
    expect(p.clarity).toBeCloseTo(1);
  });

  it("mistura o céu entre dois estágios", () => {
    const p = computePalette(createPalette(), s1, s2, 0.5, 50, AMAZONIA.pollutedHaze);
    const t = srgb(p.skyTop);
    for (let i = 0; i < 3; i++) {
      const lo = Math.min(s1.skyTop[i] as number, s2.skyTop[i] as number);
      const hi = Math.max(s1.skyTop[i] as number, s2.skyTop[i] as number);
      expect(t[i]).toBeGreaterThanOrEqual(lo - 1);
      expect(t[i]).toBeLessThanOrEqual(hi + 1);
    }
  });

  it("o ar fica mais claro com a transformação e a neblina acompanha o horizonte", () => {
    const sujo = computePalette(createPalette(), s0, s1, 0.1, 5, AMAZONIA.pollutedHaze);
    const limpo = computePalette(createPalette(), s2, s2, 1, 95, AMAZONIA.pollutedHaze);
    expect(sujo.clarity).toBe(0);
    expect(limpo.clarity).toBe(1);
    expect(limpo.skyHorizon.getHex()).not.toBe(sujo.skyHorizon.getHex());
    expect(sujo.fog.getHex()).toBe(sujo.skyHorizon.getHex());
  });
});
