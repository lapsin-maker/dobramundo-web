import { describe, expect, it } from "vitest";
import { parseParams } from "./params";

describe("parseParams", () => {
  it("sem teste=1 ignora tudo", () => {
    expect(parseParams("")).toEqual({ teste: false, semente: null, poseSintetica: false });
    expect(parseParams("?semente=7")).toEqual({ teste: false, semente: null, poseSintetica: false });
    expect(parseParams("?teste=0&semente=7")).toEqual({ teste: false, semente: null, poseSintetica: false });
  });

  it("com teste=1 lê a semente", () => {
    expect(parseParams("?teste=1&semente=7")).toEqual({ teste: true, semente: 7, poseSintetica: false });
    expect(parseParams("?teste=1")).toEqual({ teste: true, semente: null, poseSintetica: false });
  });

  it("pose=sintetica só vale com teste=1", () => {
    expect(parseParams("?teste=1&pose=sintetica").poseSintetica).toBe(true);
    expect(parseParams("?pose=sintetica").poseSintetica).toBe(false);
    expect(parseParams("?teste=1&pose=outra").poseSintetica).toBe(false);
  });

  it("rejeita semente inválida", () => {
    expect(parseParams("?teste=1&semente=abc").semente).toBeNull();
    expect(parseParams("?teste=1&semente=-3").semente).toBeNull();
    expect(parseParams("?teste=1&semente=99999999999").semente).toBeNull();
  });
});
