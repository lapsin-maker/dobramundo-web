import { describe, expect, it } from "vitest";
import { STAR_THRESHOLDS, VILLAGE_UPGRADES } from "../content";
import { COMMUNITY_CHALLENGE_SEEDS, START_RESTORATION } from "../rules/config";
import { createProfile } from "../save/profile";
import { BIOME_KEY } from "./session";
import { challengeWaste, cityRestoration, flightSetup, wantsAssistance, wantsIntro } from "./flightSetup";

describe("abertura didática", () => {
  it("no Normal sempre; no Difícil só no primeiro voo da fase", () => {
    const profile = createProfile();
    expect(wantsIntro(profile, BIOME_KEY, "normal")).toBe(true);
    expect(wantsIntro(profile, BIOME_KEY, "dificil")).toBe(true);
    profile.voosFase[BIOME_KEY] = 1;
    expect(wantsIntro(profile, BIOME_KEY, "normal")).toBe(true);
    expect(wantsIntro(profile, BIOME_KEY, "dificil")).toBe(false);
  });
});

describe("apoio previsível", () => {
  it("vale até o 3º voo para quem ainda não escolheu", () => {
    const profile = createProfile();
    expect(wantsAssistance(profile)).toBe(true);
    profile.voos = 3;
    expect(wantsAssistance(profile)).toBe(false);
  });

  it("a escolha do supervisor vence a regra dos 3 voos", () => {
    const profile = createProfile();
    profile.voos = 10;
    profile.opcoes.assistenciaPrevisivel = true;
    expect(wantsAssistance(profile)).toBe(true);
    profile.opcoes.assistenciaPrevisivel = false;
    profile.apoioEscolhido = true;
    profile.voos = 0;
    expect(wantsAssistance(profile)).toBe(false);
  });
});

describe("cidade transformada", () => {
  it("usa o valor salvo, senão as estrelas, senão o ponto de partida", () => {
    const profile = createProfile();
    expect(cityRestoration(profile, BIOME_KEY)).toBe(START_RESTORATION);
    profile.estrelas[BIOME_KEY] = 2;
    expect(cityRestoration(profile, BIOME_KEY)).toBe(STAR_THRESHOLDS[1]);
    profile.transformacaoCidades[BIOME_KEY] = 77;
    expect(cityRestoration(profile, BIOME_KEY)).toBe(77);
  });
});

describe("montagem do voo", () => {
  it("leva modo, peças, opções do supervisor e estrelas", () => {
    const profile = createProfile();
    profile.modo = "dificil";
    profile.pecas["leme"] = 2;
    profile.estrelas[BIOME_KEY] = 1;
    profile.opcoes.momentoFoco = true;
    profile.opcoes.modoExploracao = true;
    profile.opcoes.limiteVooS = 120;
    const { mode, options } = flightSetup(profile, BIOME_KEY, 9);
    expect(mode).toBe("dificil");
    expect(options.parts).toMatchObject({ leme: 2 });
    expect(options.focus).toBe(true);
    expect(options.exploration).toBe(true);
    expect(options.sessionLimitS).toBe(120);
    expect(options.startingStars).toBe(1);
    expect(options.seed).toBe(9);
  });

  it("modo desconhecido vira Normal", () => {
    const profile = createProfile();
    profile.modo = "qualquer";
    expect(flightSetup(profile, BIOME_KEY).mode).toBe("normal");
  });
});

describe("desafio comunitário", () => {
  it("a semente do supervisor vira desafio, com o material que mais falta para a próxima obra", () => {
    const profile = createProfile();
    profile.opcoes.sementeDesafio = COMMUNITY_CHALLENGE_SEEDS[1];
    profile.recursos["papel"] = 8; // a 1ª obra pede papel 8 e plástico 8: falta só plástico
    const { options } = flightSetup(profile, BIOME_KEY);
    expect(options.seed).toBe(COMMUNITY_CHALLENGE_SEEDS[1]);
    expect(options.communityChallenge).toBe(true);
    expect(options.missionPreferredWaste).toBe("plastico");
  });

  it("voo aleatório e semente de teste não são desafio", () => {
    const profile = createProfile();
    expect(flightSetup(profile, BIOME_KEY).options).toMatchObject({ seed: null, communityChallenge: false });
    profile.opcoes.sementeDesafio = COMMUNITY_CHALLENGE_SEEDS[0];
    expect(flightSetup(profile, BIOME_KEY, 5).options).toMatchObject({ seed: 5, communityChallenge: false });
  });

  it("vila completa: nenhum material preferido", () => {
    const profile = createProfile();
    profile.vila = VILLAGE_UPGRADES.map((u) => u.key);
    expect(challengeWaste(profile)).toBeNull();
  });
});
