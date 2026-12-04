import { describe, expect, it } from "vitest";
import { DEFAULT_PILOT } from "../content";
import { PILOT_PAGES, chooseOption, mobility, selectedValue, shuffleLook } from "./pilotModel";

const base = () => ({ ...DEFAULT_PILOT });

describe("editor do piloto", () => {
  it("tem as nove páginas, com cadeira e andador numa só", () => {
    expect(PILOT_PAGES).toHaveLength(9);
    expect(PILOT_PAGES.at(-1)?.field).toBe("mobilidade");
  });

  it("cadeira e andador nunca ficam juntos", () => {
    const look = base();
    chooseOption(look, "mobilidade", "cadeira");
    expect(mobility(look)).toBe("cadeira");
    chooseOption(look, "mobilidade", "andador");
    expect(mobility(look)).toBe("andador");
    expect(look["cadeira"]).toBe("nao");
    chooseOption(look, "mobilidade", "livre");
    expect(mobility(look)).toBe("livre");
    expect(selectedValue(look, "mobilidade")).toBe("livre");
  });

  it("escolher uma opção comum muda só o campo", () => {
    const look = base();
    chooseOption(look, "roupa", "azul");
    expect(look["roupa"]).toBe(selectedValue(look, "roupa"));
  });

  it("Surpresa! preserva aparelho, cadeira, andador, óculos e abafador", () => {
    const look = base();
    look["aparelho"] = "sim";
    look["cadeira"] = "sim";
    look["andador"] = "nao";
    look["oculos"] = "redondo";
    look["acessorio"] = "abafador";
    shuffleLook(look, () => 0.5);
    expect(look["aparelho"]).toBe("sim");
    expect(look["cadeira"]).toBe("sim");
    expect(look["andador"]).toBe("nao");
    expect(look["oculos"]).toBe("redondo");
    expect(look["acessorio"]).toBe("abafador");
  });
});
