import { describe, expect, it } from "vitest";
import { createProfile } from "../save/profile";
import { biomeCards } from "./mapModel";
import { BIOME_KEY, PLAYABLE_BIOMES } from "./session";

describe("mapa dos biomas", () => {
  it("Amazônia e Caatinga são jogáveis", () => {
    const cards = biomeCards(createProfile());
    expect(cards.length).toBeGreaterThan(1);
    expect(cards.find((c) => c.key === BIOME_KEY)?.playable).toBe(true);
    expect(cards.find((c) => c.key === "caatinga")?.playable).toBe(true);
    expect(cards.filter((c) => c.playable).map((c) => c.key)).toEqual(PLAYABLE_BIOMES);
  });

  it("mostra estrelas e transformação do piloto", () => {
    const profile = createProfile();
    profile.estrelas[BIOME_KEY] = 2;
    profile.transformacaoCidades[BIOME_KEY] = 62.4;
    const card = biomeCards(profile).find((c) => c.key === BIOME_KEY);
    expect(card?.stars).toBe(2);
    expect(card?.percent).toBe(62);
  });
});
