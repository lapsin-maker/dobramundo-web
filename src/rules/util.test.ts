import { describe, expect, it } from "vitest";
import { clamp, hazeAt, lerp, lerpColor, pointsText, pyRound, smoothstep } from "./util";

describe("util", () => {
  it("clamp limita ao intervalo", () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });

  it("pyRound arredonda metade para par, como o round() do Python", () => {
    expect([0.5, 1.5, 2.5, 3.5, -1.5, 2.4, 2.6].map(pyRound)).toEqual([0, 2, 2, 4, -2, 2, 3]);
  });

  it("lerp e lerpColor limitam t a 0..1", () => {
    expect(lerp(0, 10, 0.25)).toBe(2.5);
    expect(lerp(0, 10, 2)).toBe(10);
    expect(lerpColor([0, 0, 0], [255, 100, 50], 0.5)).toEqual([128, 50, 25]);
  });

  it("smoothstep tem pontas suaves", () => {
    expect(smoothstep(0)).toBe(0);
    expect(smoothstep(1)).toBe(1);
    expect(smoothstep(0.5)).toBe(0.5);
    expect(smoothstep(-3)).toBe(0);
  });

  it("hazeAt vai de 0 a 1 na neblina", () => {
    expect(hazeAt(0)).toBe(0);
    expect(hazeAt(1e9)).toBe(1);
  });

  it("pointsText usa ponto de milhar", () => {
    expect(pointsText(1234567)).toBe("1.234.567");
    expect(pointsText(999)).toBe("999");
  });
});
