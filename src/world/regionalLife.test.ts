import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  FAUNA_FRAMES,
  FAUNA_SIZES,
  RegionalLife,
  faunaFlipped,
  faunaFramesFor,
  faunaWorldHeight,
  quietShare,
} from "./regionalLife";
import type { FaunaWorld } from "./regionalLife";

function world(distance: number, visual: number, key = "amazonia", extra: Partial<FaunaWorld> = {}): FaunaWorld {
  return { distance, visual, biome: { key }, challengeTheme: null, entities: [], ...extra };
}

describe("desenhos da fauna", () => {
  it("a tabela de tamanhos é igual ao manifesto e os arquivos existem", () => {
    const manifest = JSON.parse(readFileSync("public/art/fauna/manifesto.json", "utf8")) as {
      desenhos: { nome: string; largura: number; altura: number }[];
    };
    expect(manifest.desenhos.map((d) => d.nome)).toEqual([...FAUNA_FRAMES]);
    expect(manifest.desenhos.map((d) => [d.largura, d.altura])).toEqual(FAUNA_SIZES);
    for (const name of FAUNA_FRAMES) expect(() => readFileSync(`public/art/fauna/${name}.webp`)).not.toThrow();
  });

  it("cada bioma pede só os quadros que usa", () => {
    expect(faunaFramesFor(true)).toEqual(["fauna_0", "fauna_1", "fauna_2", "fauna_5"]);
    expect(faunaFramesFor(false)).toEqual(["fauna_3", "fauna_4"]);
  });
});

describe("quietShare (como regional_life.py)", () => {
  it("só obstáculos calam a fauna, suavemente antes e depois do avião", () => {
    expect(quietShare([{ kind: "waste", z: 190 }])).toBe(1);
    expect(quietShare([{ kind: "low", z: 190 }])).toBe(0);
    expect(quietShare([{ kind: "low", z: 500 }])).toBeCloseTo(0.14829, 4);
    expect(quietShare([{ kind: "gate", z: 1200 }])).toBe(1);
    expect(quietShare([{ kind: "tower", z: 155 }])).toBeCloseTo(0.5, 6);
    expect(
      quietShare([
        { kind: "low", z: 500 },
        { kind: "tower", z: 190 },
      ]),
    ).toBe(0);
  });
});

describe("RegionalLife.encounter", () => {
  it("o boto pula na terceira volta, à direita, com as poses 2 e 5", () => {
    const e = new RegionalLife().encounter(world(8050, 60), false);
    expect(e).not.toBeNull();
    expect(e?.dolphin).toBe(true);
    expect([e?.x, e?.z, e?.side]).toEqual([330, 1000, 1]);
    expect(e?.pair).toEqual([2, 5]);
    expect(e?.y).toBeCloseTo(32.92324, 4);
    expect(e?.mix).toBeCloseTo(0.90451, 4);
    expect(e?.opacity).toBe(1);
  });

  it("movimento reduzido congela a mistura e o pulo", () => {
    const e = new RegionalLife().encounter(world(8050, 60), true);
    expect([e?.y, e?.mix]).toEqual([12, 0]);
  });

  it("rio alterna de lado; sertão usa as poses 3 e 4", () => {
    const first = new RegionalLife().encounter(world(1000, 60), false);
    expect([first?.x, first?.y, first?.z, first?.pair, first?.side]).toEqual([500, 36, 850, [0, 1], 1]);
    const odd = new RegionalLife().encounter(world(3600 * 3 + 850, 60), false);
    expect([odd?.x, odd?.side, odd?.pair]).toEqual([-500, -1, [0, 1]]);
    const dry = new RegionalLife().encounter(world(3600 + 950, 60, "caatinga"), false);
    expect([dry?.x, dry?.z, dry?.pair, dry?.side]).toEqual([-500, 900, [3, 4], -1]);
    expect(dry?.mix).toBeCloseTo(0.90451, 4);
  });

  it("só aparece entre z 260 e 1500 e depois de 25 de transformação", () => {
    const life = new RegionalLife();
    expect(life.encounter(world(3000, 60), false)).toBeNull();
    expect(life.encounter(world(350, 60), false)).toBeNull(); // z = 1500 exato
    expect(life.encounter(world(1000, 24.9), false)).toBeNull();
  });

  it("some aos poucos com pouca transformação e nas pontas do trecho", () => {
    expect(new RegionalLife().encounter(world(1000, 30), false)?.opacity).toBeCloseTo(0.5, 6);
    const near = new RegionalLife().encounter(world(1850 - 280, 60), false); // z = 280
    expect(near?.opacity).toBeLessThan(0.1);
    expect(near?.opacity).toBeGreaterThan(0);
  });

  it("o desafio com fauna reforça 1,15 (limitado a 1)", () => {
    const themed = { challengeTheme: { decorations: ["fauna"] } };
    expect(new RegionalLife().encounter(world(1000, 30, "amazonia", themed), false)?.opacity).toBeCloseTo(0.575, 6);
    expect(new RegionalLife().encounter(world(1000, 60, "amazonia", themed), false)?.opacity).toBe(1);
  });

  it("obstáculo perto cala o bicho; depois ele volta devagar (220 unidades de distância)", () => {
    const life = new RegionalLife();
    const busy = world(1000, 60, "amazonia", { entities: [{ kind: "low", z: 500 }] });
    expect(life.encounter(busy, false)?.opacity).toBeCloseTo(0.14829, 4);
    // o obstáculo some (colisão) e o mundo anda 55: volta só um quarto do caminho
    busy.entities = [];
    busy.distance = 1055;
    expect(life.encounter(busy, false)?.opacity).toBeCloseTo(0.14829 + 55 / 220, 4);
    // parado, não avança
    expect(life.encounter(busy, false)?.opacity).toBeCloseTo(0.14829 + 55 / 220, 4);
    // outro mundo recomeça do alvo
    expect(new RegionalLife().encounter(world(1000, 60), false)?.opacity).toBe(1);
  });
});

describe("tamanho e espelhamento", () => {
  it("110 px de referência, limitados a 10..70 px na tela", () => {
    expect(faunaWorldHeight(600)).toBeCloseTo(110, 6); // 66 px, dentro do limite
    expect(faunaWorldHeight(1000)).toBeCloseTo(40 / 0.36, 6); // 39,6 -> 40 px
    expect(faunaWorldHeight(260)).toBeCloseTo(70 / (360 / 260), 6); // perto: limitado a 70 px
  });

  it("à esquerda espelha; a 2ª pose do boto olha ao contrário", () => {
    expect(faunaFlipped(1, 0)).toBe(false);
    expect(faunaFlipped(-1, 0)).toBe(true);
    expect(faunaFlipped(1, 5)).toBe(true);
    expect(faunaFlipped(-1, 5)).toBe(false);
  });
});
