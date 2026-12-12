import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLANE_PATTERN_KEYS } from "../content";
import type { ObstacleSpec } from "../content";
import { CAMERA_HEIGHT, PLAYER_Z } from "../rules/config";
import { patternBackground, patternImageUrl } from "../ui/menus/art";
import { PAINTED_OBSTACLE_HEIGHT, itemExtent, paintedObstacleSpan } from "./paintedEntities";
import { composePilot, pilotMount, pilotRecipe, planePattern } from "./paintedPlaneArt";
import type { PilotManifest } from "./paintedPlaneArt";
import { paintedPlaneSize, planeShadow } from "./planeActor";

const manifest = JSON.parse(
  readFileSync(new URL("../../public/art/voo/piloto/piloto.json", import.meta.url), "utf8"),
) as PilotManifest;

function spec(kind: ObstacleSpec["kind"], yMin: number, yMax: number): ObstacleSpec {
  return { kind, yMin, yMax, width: 120 } as ObstacleSpec;
}

describe("objetos pintados do voo", () => {
  it("o desenho do obstáculo cobre a mesma faixa de altura que no Python", () => {
    expect(paintedObstacleSpan(spec("low", 0, 90))).toEqual({ y0: 0, y1: 90 });
    expect(paintedObstacleSpan(spec("low", 0, 400))).toEqual({ y0: 0, y1: PAINTED_OBSTACLE_HEIGHT });
    expect(paintedObstacleSpan(spec("gate", 110, 999))).toEqual({ y0: 110, y1: PAINTED_OBSTACLE_HEIGHT });
    expect(paintedObstacleSpan(spec("gate", 260, 999))).toEqual({ y0: 199, y1: PAINTED_OBSTACLE_HEIGHT });
    expect(paintedObstacleSpan(spec("tower", 0, 999))).toEqual({ y0: 0, y1: PAINTED_OBSTACLE_HEIGHT });
  });

  it("itens mantêm a proporção do desenho com a maior medida fixa", () => {
    expect(itemExtent(2, 60)).toEqual({ width: 60, height: 30 });
    expect(itemExtent(0.5, 60)).toEqual({ width: 30, height: 60 });
  });

  it("o avião pintado tem a envergadura da colisão e altura limitada", () => {
    expect(paintedPlaneSize(0.5)).toEqual({ width: 130, height: 65 });
    const tall = paintedPlaneSize(2);
    expect(tall.height).toBe(120);
    expect(tall.width).toBeCloseTo(60, 9);
  });
});

describe("avião em aquarela com piloto", () => {
  it("o piloto entra centrado perto do cockpit (bis14 menor, tsuru mais baixo)", () => {
    expect(pilotMount("dart", "flight", 640, 400, 210, 314)).toEqual({ x: 320 - 48, y: 48, width: 96, height: 144 });
    expect(pilotMount("bis14", "flight", 640, 400, 210, 314).height).toBe(128);
    expect(pilotMount("crane", "flight", 640, 400, 210, 314).y).toBe(96);
  });

  it("sem escolhas, o piloto usa as cores neutras e não tem cabelo", () => {
    const recipe = pilotRecipe(manifest, {});
    expect(recipe.skin).toEqual(manifest.fallbacks.pele_sem_escolha);
    expect(recipe.front).toEqual([]);
    expect(recipe.back).toEqual([]);
    expect(recipe.padding).toBe(0);
  });

  it("cabelo tingido, aparelho e cadeira (que vence o andador) nas camadas certas", () => {
    const recipe = pilotRecipe(manifest, {
      pele: "pele3",
      roupa: "verde",
      cabelo: "longo",
      cor_cabelo: "ruivo",
      aparelho: "sim",
      cadeira: "sim",
      andador: "sim",
    });
    expect(recipe.skin).toEqual(manifest.tabelas.pele.pele3);
    expect(recipe.shirt).toEqual(manifest.tabelas.roupa.verde);
    expect(recipe.padding).toBe(manifest.mobilidade?.cadeira?.padding);
    expect(recipe.back).toEqual([{ file: "voo/piloto/piloto_cadeira.webp", x: 0, tint: null }]);
    expect(recipe.front).toEqual([
      {
        file: "voo/piloto/piloto_cabelo_longo_frente.webp",
        x: recipe.padding,
        tint: manifest.tabelas.cor_cabelo.ruivo,
      },
      { file: "voo/piloto/piloto_aparelho_frente.webp", x: recipe.padding, tint: null },
    ]);
  });

  it("todos os arquivos do manifesto existem", () => {
    const files = [
      ...Object.values(manifest.cabelo).flatMap((c) => [c.tras, c.frente]),
      ...Object.values(manifest.mobilidade ?? {}).map((m) => m.camada),
      "piloto_base.webp",
      "piloto_mascaras.webp",
    ].filter((f): f is string => f !== null);
    for (const file of files) {
      expect(() => readFileSync(new URL(`../../public/art/voo/piloto/${file}`, import.meta.url))).not.toThrow();
    }
  });

  it("estampa lisa ou desconhecida não pinta nada", () => {
    expect(planePattern("liso")).toBeNull();
    expect(planePattern("nao_existe")).toBeNull();
  });

  it("o cabelo acima da cabeça não desloca a cadeira, o aparelho nem o corte do voo", () => {
    const recipe = pilotRecipe(manifest, { cadeira: "sim", cabelo: "longo", aparelho: "sim" });
    const { largura: w, altura: h, altura_corte: cut } = manifest;
    const layer = (width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4),
    });
    const base = layer(w, h);
    const chair = layer(w + recipe.padding * 2, h);
    const hair = layer(w + 128, h + 112);
    const aid = layer(w, h);
    base.data[((cut - 1) * w + w / 2) * 4 + 3] = 255;
    chair.data[3] = 255;
    hair.data[(72 * hair.width + 64 + w / 2) * 4 + 3] = 255;
    aid.data[(20 * w + 5) * 4 + 3] = 255;
    const pilot = composePilot(recipe, base, [chair, hair, aid]);
    const alpha = (x: number, y: number): number | undefined =>
      pilot.data[((pilot.height - cut + y) * pilot.width + pilot.width / 2 + x) * 4 + 3];
    expect(pilot.width).toBe(chair.width + 8);
    expect(pilot.height).toBe(cut + 40 + 4);
    expect(alpha(-chair.width / 2, 0)).toBe(255);
    expect(alpha(0, -40)).toBe(255);
    expect(alpha(5 - w / 2, 20)).toBe(255);
    expect(alpha(0, cut - 1)).toBe(255);
  });
});

describe("sombra e estampas", () => {
  it("a sombra é uma elipse achatada como a do Python, menor e mais fraca no alto", () => {
    const low = planeShadow(0);
    expect(low.width).toBeCloseTo(143, 9);
    // na tela, a altura da elipse fica em 18% da largura (profundidade × altura da câmera ÷ distância)
    expect((low.depth * CAMERA_HEIGHT) / PLAYER_Z / low.width).toBeCloseTo(0.18, 9);
    expect(low.opacity).toBeCloseTo(150 / 255, 9);
    const high = planeShadow(400);
    expect(high.width).toBeLessThan(low.width);
    expect(high.opacity).toBeCloseTo(40 / 255, 9);
  });

  it("toda estampa tem a imagem da versão Python; liso não tem", () => {
    expect(patternImageUrl("liso")).toBeNull();
    expect(patternBackground("liso")).toBe("none");
    for (const key of PLANE_PATTERN_KEYS.filter((k) => k !== "liso")) {
      expect(patternImageUrl(key)?.endsWith(`art/estampas/${key}.webp`)).toBe(true);
      expect(() => readFileSync(new URL(`../../public/art/estampas/${key}.webp`, import.meta.url))).not.toThrow();
    }
  });
});
