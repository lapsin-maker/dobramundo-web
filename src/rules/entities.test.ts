import { describe, expect, it } from "vitest";
import type { ObstacleSpec } from "../content";
import { Entity, Hitbox, entityHitbox } from "./entities";

describe("entidades", () => {
  it("o método hitbox() coincide com o auxiliar de física", () => {
    const entity = new Entity(500.0, -1, "waste", 36.0, "papel");
    expect(entity.hitbox()).toEqual(entityHitbox(entity));
  });

  it("resíduo usa raio 30; power-up, 28", () => {
    const waste = new Entity(300, 1, "waste", 50, "papel").hitbox();
    expect([waste.xMin, waste.xMax, waste.yMin, waste.yMax, waste.zMin, waste.zMax]).toEqual([
      190, 250, 20, 80, 282, 318,
    ]);
    const shield = new Entity(300, 0, "shield", 50).hitbox();
    expect([shield.xMin, shield.xMax]).toEqual([-28, 28]);
  });

  it("obstáculo usa as medidas do spec", () => {
    const spec: ObstacleSpec = { kind: "low", sprite: "x", visualHeight: 90, width: 100, yMin: 0, yMax: 70 };
    const box = new Entity(400, 1, "low", 0, "x", spec).hitbox();
    expect([box.xMin, box.xMax, box.yMin, box.yMax, box.zMin, box.zMax]).toEqual([170, 270, 0, 70, 384, 416]);
  });

  it("x vem da faixa e intersects é inclusivo nas bordas", () => {
    expect(new Entity(0, -2, "waste").x).toBe(-440);
    const a = new Hitbox(0, 1, 0, 1, 0, 1);
    expect(a.intersects(new Hitbox(1, 2, 1, 2, 1, 2))).toBe(true);
    expect(a.intersects(new Hitbox(1.1, 2, 0, 1, 0, 1))).toBe(false);
  });
});
