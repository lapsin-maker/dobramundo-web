import { Texture } from "three";
import { describe, expect, it, vi } from "vitest";
import { CutoutLibrary } from "./cutoutLibrary";

describe("CutoutLibrary", () => {
  it("carrega uma vez só, guarda a textura e sobe a versão", async () => {
    const load = vi.fn((url: string) => {
      void url;
      return Promise.resolve(new Texture());
    });
    const library = new CutoutLibrary(4, "/art/", load);
    await Promise.all([library.ensure(["EF_PosteSolar"]), library.ensure(["EF_PosteSolar", "EF_Floreira"])]);
    expect(load).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenCalledWith("/art/EF_PosteSolar.webp");
    expect(library.has("EF_PosteSolar")).toBe(true);
    expect(library.get("EF_Floreira")?.anisotropy).toBe(4);
    expect(library.version).toBe(2);
    await library.ensure(["EF_PosteSolar"]);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("falha não rejeita, fica marcada e não tenta de novo", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const load = vi.fn(() => Promise.reject(new Error("sem rede")));
    const library = new CutoutLibrary(1, "/art/", load);
    await expect(library.ensure(["EF_BancoJardim"])).resolves.toBeUndefined();
    expect(library.has("EF_BancoJardim")).toBe(false);
    expect(library.hasFailed("EF_BancoJardim")).toBe(true);
    await library.ensure(["EF_BancoJardim"]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(library.version).toBe(0);
    warn.mockRestore();
  });

  it("não carrega nada sem pedido (lazy por bioma)", () => {
    const load = vi.fn(() => Promise.resolve(new Texture()));
    const library = new CutoutLibrary(1, "/art/", load);
    expect(load).not.toHaveBeenCalled();
    expect(library.has("EF_PosteSolar")).toBe(false);
  });
});
