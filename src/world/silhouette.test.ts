import { describe, expect, it } from "vitest";
import { buildSilhouetteGeometry, silhouetteProfile } from "./silhouette";
import type { SilhouetteKind } from "./silhouette";

describe("silhuetas", () => {
  const kinds: SilhouetteKind[] = ["forest", "city", "solar"];

  it.each(kinds)("perfil %s: n colunas, alturas em 0..1 e determinístico", (kind) => {
    const a = silhouetteProfile(kind, 200, 3);
    expect(a).toHaveLength(200);
    for (const v of a) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(silhouetteProfile(kind, 200, 3)).toEqual(a);
    expect(silhouetteProfile(kind, 200, 4)).not.toEqual(a);
  });

  it("a floresta não deixa buracos no horizonte", () => {
    expect(Math.min(...silhouetteProfile("forest", 300, 9))).toBeGreaterThan(0.05);
  });

  it("a geometria cobre a largura pedida", () => {
    const g = buildSilhouetteGeometry(silhouetteProfile("city", 50, 1), 1000, 100, true);
    g.computeBoundingBox();
    expect(g.boundingBox?.min.x).toBeCloseTo(-500);
    expect(g.boundingBox?.max.x).toBeCloseTo(500);
    expect(g.boundingBox?.max.y).toBeLessThanOrEqual(100);
    expect(g.getAttribute("position").count).toBe(50 * 6);
  });
});
