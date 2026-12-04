import { describe, expect, it } from "vitest";
import { artUrl, villageLayers } from "./aquarela";

describe("villageLayers", () => {
  it("começa só com a vila industrial", () => {
    expect(villageLayers(0)).toEqual([{ name: "vila_inicio", opacity: 1 }]);
  });

  it("mistura início e meio até a metade das obras", () => {
    const layers = villageLayers(0.25);
    expect(layers.map((l) => l.name)).toEqual(["vila_inicio", "vila_meio"]);
    expect(layers[1]?.opacity).toBeCloseTo(0.5, 5);
  });

  it("na metade só a aquarela do meio; depois ela recebe a final por cima", () => {
    expect(villageLayers(0.5)).toEqual([{ name: "vila_meio", opacity: 1 }]);
    const late = villageLayers(0.75);
    expect(late.map((l) => l.name)).toEqual(["vila_meio", "vila_final"]);
    expect(late[1]?.opacity).toBeCloseTo(0.5, 5);
  });

  it("com tudo pronto a final cobre a do meio", () => {
    const done = villageLayers(1);
    expect(done[1]).toEqual({ name: "vila_final", opacity: 1 });
  });

  it("ignora valores fora de 0 a 1", () => {
    expect(villageLayers(-3)).toEqual(villageLayers(0));
    expect(villageLayers(7)).toEqual(villageLayers(1));
  });
});

describe("artUrl", () => {
  it("usa a base do site e a extensão webp", () => {
    expect(artUrl("mapa_pigmento")).toMatch(/art\/mapa_pigmento\.webp$/);
  });
});
