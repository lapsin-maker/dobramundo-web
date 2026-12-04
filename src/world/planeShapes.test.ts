import { describe, expect, it } from "vitest";
import { PLANE_MODELS } from "../content";
import { paperPlaneModelGeometry } from "./paperPlane";
import { PLANE_OUTLINE_KEYS, planeOutline, rightHalf } from "./planeShapes";

describe("planeShapes", () => {
  it("todo avião do hangar tem silhueta", () => {
    for (const [key] of PLANE_MODELS) expect(PLANE_OUTLINE_KEYS).toContain(key);
  });

  it("a metade direita fica em x >= 0.5", () => {
    for (const key of PLANE_OUTLINE_KEYS) {
      const half = rightHalf(planeOutline(key));
      expect(half.length).toBeGreaterThanOrEqual(3);
      expect(half.every(([x]) => x >= 0.5 - 1e-6)).toBe(true);
    }
  });

  it("a geometria de cada modelo é simétrica e tem triângulos", () => {
    for (const [key] of PLANE_MODELS) {
      const geometry = paperPlaneModelGeometry(key, 2, 3);
      expect(geometry.getAttribute("position").count).toBeGreaterThan(9);
      expect(geometry.getAttribute("uv")).toBeDefined();
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      if (box === null) throw new Error("sem caixa");
      expect(box.min.x).toBeCloseTo(-box.max.x, 4);
    }
  });
});
