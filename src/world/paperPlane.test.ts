import { describe, expect, it } from "vitest";
import { paperPlaneGeometry } from "./paperPlane";

describe("paperPlaneGeometry", () => {
  it("tem quatro faces de papel", () => {
    const geometry = paperPlaneGeometry();
    expect(geometry.getAttribute("position").count).toBe(12);
  });

  it("é simétrico em relação ao eixo central", () => {
    const geometry = paperPlaneGeometry(2, 3);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    expect(box).not.toBeNull();
    expect(box?.min.x).toBeCloseTo(-1);
    expect(box?.max.x).toBeCloseTo(1);
    expect(box?.min.z).toBeCloseTo(-1.5);
    expect(box?.max.z).toBeCloseTo(1.5);
  });
});
