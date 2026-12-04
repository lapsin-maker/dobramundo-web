import { describe, expect, it } from "vitest";
import { createRng } from "./rng";

describe("createRng", () => {
  it("mesma semente, mesma sequência; sementes diferentes divergem", () => {
    const a = createRng(7);
    const b = createRng(7);
    const c = createRng(8);
    const seqA = Array.from({ length: 5 }, () => a.random());
    expect(Array.from({ length: 5 }, () => b.random())).toEqual(seqA);
    expect(Array.from({ length: 5 }, () => c.random())).not.toEqual(seqA);
  });

  it("semente em texto vira número por hash estável", () => {
    expect(createRng("dobramundo").random()).toBe(createRng("dobramundo").random());
    expect(createRng("a").random()).not.toBe(createRng("b").random());
  });

  it("random fica em [0, 1)", () => {
    const rng = createRng(1);
    for (let i = 0; i < 2000; i++) {
      const v = rng.random();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("randint é inclusivo nos dois lados e cobre o intervalo", () => {
    const rng = createRng(3);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(rng.randint(2, 5));
    expect([...seen].sort()).toEqual([2, 3, 4, 5]);
  });

  it("uniform respeita os limites", () => {
    const rng = createRng(4);
    for (let i = 0; i < 500; i++) {
      const v = rng.uniform(-2, 3);
      expect(v).toBeGreaterThanOrEqual(-2);
      expect(v).toBeLessThan(3);
    }
  });

  it("choice sorteia da lista e lança erro quando vazia", () => {
    const rng = createRng(5);
    for (let i = 0; i < 50; i++) expect(["a", "b", "c"]).toContain(rng.choice(["a", "b", "c"]));
    expect(() => rng.choice([])).toThrow();
  });

  it("shuffle é uma permutação no lugar", () => {
    const rng = createRng(6);
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const same = items;
    rng.shuffle(items);
    expect(same).toBe(items);
    expect([...items].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("getState/setState retomam a sequência", () => {
    const rng = createRng(9);
    rng.random();
    const state = rng.getState();
    const next = [rng.random(), rng.random()];
    rng.setState(state);
    expect([rng.random(), rng.random()]).toEqual(next);
  });
});
