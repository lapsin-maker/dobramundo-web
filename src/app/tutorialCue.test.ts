import { describe, expect, it } from "vitest";
import { LINK_MIN_DISTANCE, arrowPolygon, cueArrows, linkArrow, pointsAttr } from "./tutorialCue";
import type { ScreenPoint } from "./tutorialCue";

const plane = (over: Partial<ScreenPoint> = {}): ScreenPoint => ({ x: 500, y: 400, scale: 1, ui: 1, ...over });

describe("setas de cada passo", () => {
  it("mover: quatro setas em volta do avião, cada uma apontando para fora", () => {
    const arrows = cueArrows("move", plane(), null);
    expect(arrows.map((a) => [a.ux, a.uy])).toEqual([
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ]);
    expect(arrows[0]).toMatchObject({ cx: 500, cy: 300, size: 32 });
    expect(arrows[3]).toMatchObject({ cx: 650, cy: 400 });
  });

  it("por cima aponta para cima e por baixo para baixo, ao lado do avião", () => {
    const up = cueArrows("up", plane(), null);
    const down = cueArrows("down", plane(), null);
    expect(up).toHaveLength(1);
    expect(up[0]).toMatchObject({ ux: 0, uy: -1, cx: 680, cy: 430, size: 38 });
    expect(down[0]).toMatchObject({ ux: 0, uy: 1 });
  });

  it("para o lado: uma seta de cada lado", () => {
    const arrows = cueArrows("side", plane(), null);
    expect(arrows.map((a) => a.ux)).toEqual([-1, 1]);
    expect(arrows.map((a) => a.cx)).toEqual([330, 670]);
  });

  it("as distâncias seguem a escala da tela", () => {
    const [first] = cueArrows("move", plane({ ui: 2 }), null);
    expect(first).toMatchObject({ cy: 200, size: 64 });
  });

  it("coletar: seta de ligação até o papel; sem papel ou colado ao avião, nenhuma", () => {
    expect(cueArrows("collect", plane(), null)).toEqual([]);
    expect(cueArrows("collect", plane(), { x: 520, y: 410 })).toEqual([]);
    const [link] = cueArrows("collect", plane(), { x: 800, y: 400 });
    expect(link).toMatchObject({ ux: 1, uy: 0 });
    expect(link?.cx).toBeCloseTo((500 + 48 + 800 - 34) / 2);
  });
});

describe("seta de ligação", () => {
  it("só existe a partir da distância mínima", () => {
    expect(linkArrow(plane(), { x: 500 + LINK_MIN_DISTANCE - 1, y: 400 }, 1)).toBeNull();
    expect(linkArrow(plane(), { x: 500 + LINK_MIN_DISTANCE, y: 400 }, 1)).not.toBeNull();
  });

  it("tem tamanho limitado a 42 e a um terço da distância", () => {
    expect(linkArrow(plane(), { x: 1000, y: 400 }, 1)?.size).toBe(42);
    expect(linkArrow(plane(), { x: 600, y: 400 }, 1)?.size).toBeCloseTo(100 / 3);
  });
});

describe("polígono da seta", () => {
  const arrow = { cx: 100, cy: 100, ux: 1, uy: 0, size: 10 };

  it("tem sete vértices e a ponta fica à frente, na direção da seta", () => {
    const poly = arrowPolygon(arrow);
    expect(poly).toHaveLength(7);
    expect(poly[0]).toEqual([110, 100]);
    expect(poly[3]?.[0]).toBe(90);
  });

  it("girar a direção para cima leva a ponta para cima", () => {
    const [tip] = arrowPolygon({ ...arrow, ux: 0, uy: -1 });
    expect(tip?.[0]).toBeCloseTo(100);
    expect(tip?.[1]).toBeCloseTo(90);
  });

  it("formata os vértices para o atributo points", () => {
    expect(
      pointsAttr([
        [1, 2.04],
        [3, 4],
      ]),
    ).toBe("1.0,2.0 3.0,4.0");
  });
});
