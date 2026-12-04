import { describe, expect, it } from "vitest";
import { shouldRegister } from "./pwa";

describe("shouldRegister", () => {
  it("não registra fora da produção", () => {
    expect(shouldRegister("", false)).toBe(false);
    expect(shouldRegister("?teste=1&sw=1", false)).toBe(false);
  });

  it("registra em produção", () => {
    expect(shouldRegister("", true)).toBe(true);
    expect(shouldRegister("?semente=7", true)).toBe(true);
  });

  it("com teste=1 só registra se vier sw=1", () => {
    expect(shouldRegister("?teste=1", true)).toBe(false);
    expect(shouldRegister("?teste=1&perfil=pronto", true)).toBe(false);
    expect(shouldRegister("?teste=1&sw=1", true)).toBe(true);
    expect(shouldRegister("?sw=0&teste=1", true)).toBe(false);
  });
});
