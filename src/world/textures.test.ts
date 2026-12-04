import { describe, expect, it } from "vitest";
import { blobLayout, wrapOffsets } from "./textures";

describe("layout da aquarela", () => {
  const opts = { blobs: 40, radius: 0.12, stretch: 2, seed: 5 };

  it("é determinístico e respeita a quantidade", () => {
    const a = blobLayout(opts);
    expect(a).toHaveLength(40);
    expect(blobLayout(opts)).toEqual(a);
    expect(blobLayout({ ...opts, seed: 6 })).not.toEqual(a);
  });

  it("repete as manchas de borda do lado oposto (textura sem emenda)", () => {
    const edge = { x: 0.97, y: 0.5, rx: 0.1, ry: 0.05, tone: 0.5, alpha: 0.2 };
    const offsets = wrapOffsets(edge);
    expect(offsets.some(([x]) => x < 0)).toBe(true);
    expect(wrapOffsets({ ...edge, x: 0.5 })).toHaveLength(1);
  });
});
