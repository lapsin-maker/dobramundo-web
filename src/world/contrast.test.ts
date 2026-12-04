import { describe, expect, it } from "vitest";
import { PENCIL_COLOR, contrastLook, obstacleTint } from "./contrast";

describe("contrastLook", () => {
  it("desligado: contorno fino, sem mistura nos obstáculos", () => {
    const look = contrastLook(false, 1.6);
    expect(look.enabled).toBe(false);
    expect(look.edgeColor).toEqual(PENCIL_COLOR);
    expect(look.obstacleMix).toBe(0);
    expect(look.wasteBoost).toBe(1);
  });

  it("ligado: engrossa e escurece mais conforme a escala", () => {
    const low = contrastLook(true, 1);
    const high = contrastLook(true, 1.6);
    expect(low.edgeWidth).toBeGreaterThan(contrastLook(false, 1).edgeWidth);
    expect(high.edgeWidth).toBeGreaterThan(low.edgeWidth);
    expect(high.wasteBoost).toBeGreaterThan(low.wasteBoost);
    expect(high.obstacleMix).toBeGreaterThan(low.obstacleMix);
    expect(high.edgeColor).not.toEqual(PENCIL_COLOR);
  });

  it("limita escalas fora da faixa e valores inválidos", () => {
    expect(contrastLook(true, 9)).toEqual(contrastLook(true, 1.6));
    expect(contrastLook(true, 0)).toEqual(contrastLook(true, 1));
    expect(contrastLook(true, Number.NaN)).toEqual(contrastLook(true, 1));
  });
});

describe("obstacleTint", () => {
  it("branco fora do alto contraste ou para tipo desconhecido", () => {
    expect(obstacleTint(contrastLook(false, 1.6), "low")).toEqual([1, 1, 1]);
    expect(obstacleTint(contrastLook(true, 1.6), "outro")).toEqual([1, 1, 1]);
  });

  it("cada tipo vai para a sua cor", () => {
    const look = contrastLook(true, 1.6);
    const low = obstacleTint(look, "low");
    const gate = obstacleTint(look, "gate");
    const tower = obstacleTint(look, "tower");
    expect(low).not.toEqual(gate);
    expect(gate).not.toEqual(tower);
    expect(low[0]).toBeGreaterThan(low[2]);
  });
});
