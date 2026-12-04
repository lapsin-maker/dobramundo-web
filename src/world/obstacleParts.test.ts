import { describe, expect, it } from "vitest";
import { gate, low, tower } from "../content";
import { obstacleParts } from "./obstacleParts";

describe("obstacleParts", () => {
  it("low: o topo visível coincide com a colisão (yMax)", () => {
    const spec = low("x", 90, 180, 70);
    const top = Math.max(...obstacleParts(spec).map((p) => p.y1));
    expect(top).toBe(70);
  });

  it("gate: o vão livre abaixo termina em yMin e os pilares chegam ao chão", () => {
    const spec = gate("x", 200, 200, 80);
    const parts = obstacleParts(spec);
    const slab = parts.find((p) => p.tone === "body");
    expect(slab?.y0).toBe(80);
    const posts = parts.filter((p) => p.tone === "dark");
    expect(posts).toHaveLength(2);
    expect(posts.every((p) => p.y0 === 0 && p.y1 === 80)).toBe(true);
    // nada ocupa o vão entre os pilares abaixo da laje
    expect(parts.filter((p) => p.y0 < 80 && Math.abs(p.cx) < 50)).toHaveLength(0);
  });

  it("tower: largura da caixa não passa da largura de colisão e a altura é limitada", () => {
    const spec = tower("x", 900, 120);
    for (const p of obstacleParts(spec)) {
      expect(p.w).toBeLessThanOrEqual(120);
      expect(p.y1).toBeLessThanOrEqual(440);
    }
  });
});
