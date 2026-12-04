/** Pista: trechos, sorteio de objetos por estágio, transformação do horizonte para o avião. */

import { describe, expect, it } from "vitest";
import { BIOMES, WASTE_KEYS } from "../content";
import type { Biome } from "../content";
import * as C from "./config";
import { createRng } from "./rng";
import { advance, makeRun } from "./testHelpers";
import { World } from "./world";

function world(mode = "dificil", biome = "caatinga", seed = 5): World {
  return new World(BIOMES[biome] as Biome, mode, createRng(seed));
}

describe("pista", () => {
  it("começa cheia e recicla trechos", () => {
    const w = world();
    const count = w.segments.length;
    expect(w.segments[0]).toBe(C.SEGMENT_LENGTH);
    expect(w.segments[w.segments.length - 1]).toBe(C.TRACK_LENGTH);
    w.advance(1.0, 500.0);
    expect(w.segments).toHaveLength(count);
    expect(w.segmentBase).toBeGreaterThan(0);
    for (let i = 1; i < w.segments.length; i++) {
      expect((w.segments[i] as number) - (w.segments[i - 1] as number)).toBeCloseTo(C.SEGMENT_LENGTH, 6);
    }
  });

  // O sorteio é o do mulberry32, não o MT19937 do Python: a propriedade (1/4) vale em várias sementes.
  it.each([5, 6, 7])("o Normal mostra um quarto dos resíduos (semente %i)", (seed) => {
    const hard = world("dificil", "caatinga", seed);
    const normal = world("normal", "caatinga", seed);
    for (const w of [hard, normal]) {
      for (let i = 0; i < 400; i++) w.spawnPattern(3000.0 + i);
    }
    const count = (w: World): number => w.entities.filter((e) => e.kind === "waste").length;
    const ratio = count(normal) / (count(hard) / C.NORMAL_TRASH_EVERY);
    expect(ratio).toBeGreaterThan(0.9);
    expect(ratio).toBeLessThan(1.1);
  });

  it("os resíduos alternam os quatro tipos", () => {
    const w = world();
    w.wasteCounter = 0;
    const kinds = Array.from({ length: 8 }, () => w.nextWaste());
    expect(kinds).toEqual([...WASTE_KEYS, ...WASTE_KEYS]);
  });

  it.each([5, 6, 7])("os obstáculos seguem a tabela do bioma e do estágio (semente %i)", (seed) => {
    const w = world("dificil", "caatinga", seed);
    const sprites = (table: Biome["industrialObstacles"]): Set<string> =>
      new Set(Object.values(table).flatMap((specs) => specs.map((s) => s.sprite)));
    const industrial = sprites(w.biome.industrialObstacles);
    const solar = sprites(w.biome.solarObstacles);
    expect(w.entities.filter((e) => e.spec !== null).every((e) => industrial.has(e.sprite))).toBe(true);
    w.setRestoration(95.0);
    w.entities.length = 0;
    for (let i = 0; i < 200; i++) w.spawnPattern(C.TRACK_LENGTH + 100 + i);
    const spawned = w.entities.filter((e) => e.spec !== null);
    expect(spawned.length).toBeGreaterThan(0);
    expect(spawned.every((e) => solar.has(e.sprite) && e.solar)).toBe(true);
  });

  it("os obstáculos aparecem em ordem fixa", () => {
    const w = world();
    const n = w.biome.industrialObstacles.low.length * 2;
    const sprites = Array.from({ length: n }, () => w.nextObstacle("low", false).sprite);
    const first = sprites.slice(0, n / 2);
    expect(sprites).toEqual([...first, ...first]);
  });
});

describe("transformação", () => {
  it("chega do horizonte", () => {
    const w = world();
    w.setRestoration(C.GRASS_START_RESTORATION + 15.0);
    w.greenSince.clear();
    w.visual = w.restoration;
    w.advance(0.016, 1.0);
    expect(w.greenSince.size).toBeGreaterThan(0);
    const near = w.segments.flatMap((z, i) => (z < C.GREEN_CONVERT_Z ? [i] : []));
    expect(near.some((i) => w.greenSince.has(w.segmentBase + i))).toBe(false);
  });

  it("o visual alcança a transformação aos poucos", () => {
    const w = world();
    w.addRestoration(30.0);
    w.easeVisual(0.1);
    expect(w.visual).toBeGreaterThan(C.START_RESTORATION);
    expect(w.visual).toBeLessThan(w.restoration);
    for (let i = 0; i < 600; i++) w.easeVisual(0.1);
    expect(w.visual).toBe(w.restoration);
  });

  it("o estágio visual mistura paletas", () => {
    const w = world();
    w.setRestoration(C.ERA_SPAN * 1.5);
    const [a, b, t] = w.visualStagePair();
    expect(a).toBe(w.biome.stages[1]);
    expect(b).toBe(w.biome.stages[2]);
    expect(t).toBeCloseTo(0.5, 6);
  });

  it("o estágio da jogabilidade segue os limiares", () => {
    const w = world();
    expect(w.stage).toBe(0);
    w.setRestoration(C.ERA_SPAN);
    expect(w.stage).toBe(1);
    w.setRestoration(100);
    expect(w.stage).toBe(2);
  });
});

describe("voo e pista", () => {
  it("a velocidade no Normal é metade da do Difícil", () => {
    expect(makeRun("amazonia", "normal").speed).toBeCloseTo(
      makeRun("amazonia", "dificil").speed * C.NORMAL_SPEED_FACTOR,
      9,
    );
  });

  it("os objetos que passaram saem da pista", () => {
    const run = makeRun("amazonia", "dificil", { clear: false });
    advance(run, 3.0);
    expect(run.world.entities.every((e) => e.z > C.PLAYER_Z - 70.0)).toBe(true);
  });

  it("com o sorteio desligado a pista de fundo fica vazia", () => {
    const w = new World(BIOMES["amazonia"] as Biome, "normal", createRng(7), { intro: true, spawnEnabled: false });
    expect(w.entities).toHaveLength(0);
    w.advance(10.0, 1000.0);
    expect(w.entities).toHaveLength(0);
  });
});
