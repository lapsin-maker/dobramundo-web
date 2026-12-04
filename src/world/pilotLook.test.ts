import { describe, expect, it } from "vitest";
import { FLIGHT_BODY_MODEL, pilotKey, pilotModels, pilotTints, tintForPart } from "./pilotLook";

describe("pilotModels", () => {
  it("sempre tem o corpo sentado", () => {
    expect(pilotModels({})[0]).toBe(FLIGHT_BODY_MODEL);
  });

  it("soma cabelo, aparelho e cadeira", () => {
    const models = pilotModels({ cabelo: "cacheado", aparelho: "sim", cadeira: "sim" });
    expect(models).toContain("PILOTO_hair_cacheado");
    expect(models).toContain("PILOTO_hearing");
    expect(models).toContain("PILOTO_chair");
  });

  it("hijab troca o cabelo; raspado e valor desconhecido não põem cabelo", () => {
    expect(pilotModels({ cabelo: "hijab" })).toContain("PILOTO_hijab");
    expect(pilotModels({ cabelo: "raspado" })).toEqual([FLIGHT_BODY_MODEL]);
    expect(pilotModels({ cabelo: "nao_existe" })).toEqual([FLIGHT_BODY_MODEL]);
  });

  it("sem cadeira não carrega a cadeira", () => {
    expect(pilotModels({ cadeira: "nao" })).not.toContain("PILOTO_chair");
  });
});

describe("pilotTints e tintForPart", () => {
  it("sem escolha usa papel creme e cabelo castanho", () => {
    const t = pilotTints({});
    expect(t.skin).toEqual([245, 233, 210]);
    expect(t.hair).toEqual([58, 38, 24]);
  });

  it("pele e roupa escolhidas mudam a cor", () => {
    const a = pilotTints({ pele: "pele4", roupa: "azul" });
    const b = pilotTints({});
    expect(a.skin).not.toEqual(b.skin);
    expect(a.shirt).not.toEqual(b.shirt);
  });

  it("tinge por parte e deixa o resto como está", () => {
    const t = pilotTints({});
    expect(tintForPart("skin", t)).toBe(t.skin);
    expect(tintForPart("shirt", t)).toBe(t.shirt);
    expect(tintForPart("hair_cacheado", t)).toBe(t.hair);
    expect(tintForPart("hijab", t)).toBe(t.hair);
    expect(tintForPart("wheel", t)).toBeNull();
  });

  it("a chave muda com o visual", () => {
    expect(pilotKey({})).toBe(pilotKey({}));
    expect(pilotKey({ cadeira: "sim" })).not.toBe(pilotKey({}));
    expect(pilotKey({ pele: "pele4" })).not.toBe(pilotKey({}));
  });
});
