import { describe, expect, it } from "vitest";
import { RIVER_ENCOUNTER, RIVER_NEGRO, encounterWeight, riverMeeting } from "./riverMeeting";

describe("encontro das águas (track_layer.py)", () => {
  it("só no estágio do despertar", () => {
    const expected: [number, number][] = [
      [20, 0],
      [26.7, 0.0025],
      [100 / 3, 0.5],
      [40, 1],
      [60, 1],
      [66.7, 0.598],
      [70, 0.4],
      [90, 0],
      [100, 0],
    ];
    for (const [visual, weight] of expected) expect(encounterWeight(visual)).toBeCloseTo(weight, 3);
  });

  it("fora da Amazônia não há encontro", () => {
    expect(riverMeeting(false, 50, ["river"])).toEqual({ right: 0, left: 0 });
  });

  it("o desafio com rio reforça 1,15 e o Negro à esquerda usa 0,95 do peso", () => {
    const weight = encounterWeight(100 / 3);
    expect(riverMeeting(true, 100 / 3, [])).toEqual({ right: weight, left: weight * 0.95 });
    expect(riverMeeting(true, 100 / 3, ["river"]).right).toBeCloseTo(Math.min(1, weight * 1.15), 6);
    expect(riverMeeting(true, 50, ["river"]).right).toBe(1);
  });

  it("as cores são as do Python", () => {
    expect(RIVER_ENCOUNTER).toEqual([176, 132, 82]);
    expect(RIVER_NEGRO).toEqual([42, 26, 16]);
  });
});
