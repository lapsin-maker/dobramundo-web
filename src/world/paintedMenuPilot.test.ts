import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLANE_KEYS } from "../content";
import { composePilot, menuPilotRecipe, pilotMount } from "./paintedPlaneArt";
import type { MenuPilotManifest } from "./paintedPlaneArt";

const art = new URL("../../public/art/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("menu/piloto/piloto_menu.json", art), "utf8")) as MenuPilotManifest;

describe("piloto de frente e avião do hangar em aquarela", () => {
  it("sem escolhas: em pé, cores neutras, sem cabelo nem peças", () => {
    const recipe = menuPilotRecipe(manifest, {});
    expect(recipe.base).toBe(`menu/piloto/${manifest.poses.front_standing.base}`);
    expect(recipe.skin).toEqual(manifest.fallbacks.pele_sem_escolha);
    expect(recipe.back).toEqual([]);
    expect(recipe.front).toEqual([]);
    expect(recipe.cut).toBeNull();
  });

  it("cadeira de rodas senta o piloto; cabelo atrás, cadeira, e na frente cabelo, olhos, óculos, aparelho e acessório", () => {
    const recipe = menuPilotRecipe(manifest, {
      cadeira: "sim",
      cabelo: "longo",
      cor_cabelo: "ruivo",
      olhos: "verdes",
      oculos: "sol",
      aparelho: "sim",
      acessorio: "coroa",
    });
    const pose = manifest.poses.front_seated;
    expect(recipe.base).toBe(`menu/piloto/${pose.base}`);
    const shift = recipe.shift;
    expect(recipe.padding).toBe(pose.mobilidade.cadeira?.padding);
    expect(recipe.back.map((l) => l.file)).toEqual([
      `menu/piloto/${pose.cabelo.longo?.tras}`,
      `menu/piloto/${pose.mobilidade.cadeira?.camada}`,
    ]);
    expect(recipe.front.map((l) => [l.file.split("/").pop(), l.x])).toEqual([
      [pose.cabelo.longo?.frente, shift],
      [pose.olhos.verdes?.frente, shift],
      [pose.oculos.sol?.frente, shift],
      [pose.aparelho.sim?.frente, shift],
      [pose.acessorios.coroa?.frente, shift],
    ]);
    expect(recipe.front[0]?.tint).toEqual(manifest.cores.cor_cabelo.ruivo);
  });

  it.each(["lenco", "abafador"])("%s aparece tanto com andador quanto com cadeira", (acessorio) => {
    for (const device of ["andador", "cadeira"]) {
      const recipe = menuPilotRecipe(manifest, { [device]: "sim", acessorio });
      const pose = manifest.poses[device === "andador" ? "front_standing" : "front_seated"];
      expect(recipe.base).toBe(`menu/piloto/${pose.base}`);
      expect(recipe.padding).toBe(pose.mobilidade[device]?.padding);
      expect(recipe.front).toEqual([
        { file: `menu/piloto/${pose.acessorios[acessorio]?.frente}`, x: recipe.shift, tint: null },
      ]);
    }
  });

  it.each(["bone", "capacete"])("%s cobre o alto do cabelo sem cortar as mechas laterais", (acessorio) => {
    const recipe = menuPilotRecipe(manifest, { cabelo: "longo", acessorio });
    const base = { width: 244, height: 150, data: new Uint8ClampedArray(244 * 150 * 4) };
    const hair = { width: 372, height: 262, data: new Uint8ClampedArray(372 * 262 * 4) };
    const hat = { ...hair, data: new Uint8ClampedArray(hair.data.length) };
    base.data[(149 * 244 + 122) * 4 + 3] = 255;
    hair.data[(42 * 372 + 186) * 4 + 3] = 255;
    hair.data[(212 * 372 + 90) * 4 + 3] = 255;
    hat.data[(92 * 372 + 186) * 4 + 3] = 255;
    const pilot = composePilot(recipe, base, [...recipe.back.map(() => hair), hair, hat]);
    const alpha = (x: number, y: number): number | undefined =>
      pilot.data[((pilot.height - 4 - base.height + y) * pilot.width + pilot.width / 2 + x) * 4 + 3];
    expect(pilot.height).toBe(base.height + 20 + 8);
    expect(alpha(0, -20)).toBe(255);
    expect(alpha(-96, 100)).toBe(255);
    expect(alpha(0, 149)).toBe(255);
  });

  it("no hangar o piloto entra com 30% da altura, a 20% do topo", () => {
    expect(pilotMount("crane", "menu", 400, 200, 244, 639)).toEqual({ x: 200 - 11, y: 40, width: 23, height: 60 });
  });

  it("todos os arquivos existem (piloto de frente e os 11 aviões do hangar)", () => {
    const files = new Set<string>();
    for (const pose of Object.values(manifest.poses)) {
      files.add(pose.base).add(pose.mascaras);
      for (const table of [pose.cabelo, pose.olhos, pose.oculos, pose.aparelho, pose.acessorios]) {
        for (const side of Object.values(table)) for (const f of [side.tras, side.frente]) if (f) files.add(f);
      }
      for (const m of Object.values(pose.mobilidade)) files.add(m.camada);
    }
    for (const f of files) expect(existsSync(new URL(`menu/piloto/${f}`, art)), f).toBe(true);
    for (const key of PLANE_KEYS) {
      expect(existsSync(new URL(`menu/aviao_${key}.webp`, art)), key).toBe(true);
      expect(existsSync(new URL(`menu/aviao_${key}_papel.webp`, art)), key).toBe(true);
    }
  });
});
