import { describe, expect, it } from "vitest";
import { parseParams } from "./params";

const OFF = { teste: false, semente: null, poseSintetica: false, memoria: false, perfilPronto: false, qualidade: null };
const ON = { ...OFF, teste: true };

describe("parseParams", () => {
  it("sem teste=1 ignora tudo", () => {
    expect(parseParams("")).toEqual(OFF);
    expect(parseParams("?semente=7")).toEqual(OFF);
    expect(parseParams("?teste=0&semente=7")).toEqual(OFF);
  });

  it("com teste=1 lê a semente", () => {
    expect(parseParams("?teste=1&semente=7")).toEqual({ ...ON, semente: 7 });
    expect(parseParams("?teste=1")).toEqual(ON);
  });

  it("pose=sintetica só vale com teste=1", () => {
    expect(parseParams("?teste=1&pose=sintetica").poseSintetica).toBe(true);
    expect(parseParams("?pose=sintetica").poseSintetica).toBe(false);
    expect(parseParams("?teste=1&pose=outra").poseSintetica).toBe(false);
  });

  it("memoria=1 e perfil=pronto só valem com teste=1", () => {
    expect(parseParams("?teste=1&memoria=1&perfil=pronto")).toEqual({ ...ON, memoria: true, perfilPronto: true });
    expect(parseParams("?memoria=1&perfil=pronto")).toEqual(OFF);
    expect(parseParams("?teste=1&perfil=outro").perfilPronto).toBe(false);
  });

  it("qualidade fixa a cena só com teste=1 e só com um nível conhecido", () => {
    expect(parseParams("?teste=1&qualidade=media").qualidade).toBe("media");
    expect(parseParams("?qualidade=baixa").qualidade).toBeNull();
    expect(parseParams("?teste=1&qualidade=ultra").qualidade).toBeNull();
  });

  it("rejeita semente inválida", () => {
    expect(parseParams("?teste=1&semente=abc").semente).toBeNull();
    expect(parseParams("?teste=1&semente=-3").semente).toBeNull();
    expect(parseParams("?teste=1&semente=99999999999").semente).toBeNull();
  });
});
