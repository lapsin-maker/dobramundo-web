import { describe, expect, it } from "vitest";
import type { Biome } from "../content";
import { BIOMES, DEFAULT_PILOT } from "../content";
import { createProfile } from "../save/profile";
import { sceneConfigFor } from "./sceneConfig";

function biomeOf(key: string): Biome {
  const biome = BIOMES[key];
  if (biome === undefined) throw new Error(key);
  return biome;
}

const caatinga = biomeOf("caatinga");

describe("sceneConfigFor", () => {
  it("sem perfil usa avião, piloto e opções padrão", () => {
    const config = sceneConfigFor(null, caatinga);
    expect(config.biome).toBe(caatinga);
    expect(config.pilot).toBe(DEFAULT_PILOT);
    expect(config.accessibility.altoContraste).toBe(false);
  });

  it("com perfil leva avião, piloto e acessibilidade", () => {
    const profile = createProfile();
    profile.opcoes.altoContraste = true;
    profile.opcoes.escalaContraste = 1.4;
    profile.opcoes.reduzirMovimento = true;
    profile.opcoes.efeitosFortes = false;
    const config = sceneConfigFor(profile, caatinga);
    expect(config.plane.model).toBe(profile.aviao);
    expect(config.pilot).toBe(profile.piloto);
    expect(config.accessibility).toEqual({
      altoContraste: true,
      escalaContraste: 1.4,
      reduzirMovimento: true,
      efeitosFortes: false,
    });
  });
});
