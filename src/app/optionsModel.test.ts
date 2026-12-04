import { describe, expect, it } from "vitest";
import { SESSION_LIMITS_S } from "../rules/config";
import { CONTROL_SEGMENTS, createOptions } from "../save/profile";
import {
  adjustNumber,
  applyCalmPreset,
  applyVisiblePreset,
  bodySettingsFor,
  dwellFor,
  flightLimitLabel,
  nextFlightLimit,
  nextChallengeSeed,
  challengeLabel,
  percentText,
  steppedControl,
  toggleOption,
  volumesFor,
} from "./optionsModel";

describe("números das opções", () => {
  it("andam em passos e param nos limites", () => {
    const o = createOptions();
    o.volumeGeral = 0.2;
    expect(adjustNumber(o, "volumeGeral", -1)).toBe(0.1);
    expect(adjustNumber(o, "volumeGeral", -1)).toBe(0);
    expect(adjustNumber(o, "volumeGeral", -1)).toBe(0);
    o.sensibilidade = 2;
    expect(adjustNumber(o, "sensibilidade", 1)).toBe(2);
  });

  it("sem acumular erro de ponto flutuante", () => {
    const o = createOptions();
    o.volumeMusica = 0;
    for (let i = 0; i < 3; i++) adjustNumber(o, "volumeMusica", 1);
    expect(o.volumeMusica).toBe(0.3);
  });

  it("liga e desliga as chaves", () => {
    const o = createOptions();
    const before = o.altoContraste;
    expect(toggleOption(o, "altoContraste")).toBe(!before);
    expect(toggleOption(o, "altoContraste")).toBe(before);
  });
});

describe("atalhos", () => {
  it("ajuste calmo", () => {
    const o = createOptions();
    o.efeitosFortes = true;
    applyCalmPreset(o);
    expect(o).toMatchObject({
      reduzirMovimento: true,
      efeitosFortes: false,
      volumeGeral: 0.35,
      volumeMusica: 0.35,
      volumeEfeitos: 0.4,
      permanenciaEditor: 3.5,
    });
  });

  it("mais visível", () => {
    const o = createOptions();
    applyVisiblePreset(o);
    expect(o.altoContraste).toBe(true);
    expect(o.escalaContraste).toBe(1.3);
  });
});

describe("o que cada opção liga", () => {
  it("volumes e silêncio vão ao motor de som", () => {
    const o = createOptions();
    o.silencio = true;
    o.volumeEfeitos = 0.5;
    expect(volumesFor(o)).toEqual({ geral: o.volumeGeral, musica: o.volumeMusica, efeitos: 0.5, silencio: true });
  });

  it("sensibilidade e inversões vão ao controle do corpo", () => {
    const o = createOptions();
    o.sensibilidade = 1.5;
    o.inverterVertical = true;
    expect(bodySettingsFor(o)).toEqual({
      sensitivity: 1.5,
      deadScale: 1,
      invertY: true,
      invertX: false,
      positionControl: true,
    });
  });

  it("os editores usam a permanência própria", () => {
    const o = createOptions();
    o.permanencia = 1.5;
    o.permanenciaEditor = 3;
    expect(dwellFor(o, false)).toBe(1.5);
    expect(dwellFor(o, true)).toBe(3);
  });

  it("segmento de controle gira pela lista", () => {
    expect(steppedControl("teclado", 1)).toBe(CONTROL_SEGMENTS[1]);
    expect(steppedControl("teclado", -1)).toBe(CONTROL_SEGMENTS[CONTROL_SEGMENTS.length - 1]);
    expect(steppedControl("desconhecido", 1)).toBe(CONTROL_SEGMENTS[1]);
  });

  it("limite de voo gira: sem limite, 2, 3 e 4 minutos", () => {
    let limit: number = SESSION_LIMITS_S[0] ?? 0;
    const seen = [flightLimitLabel(limit)];
    for (let i = 0; i < SESSION_LIMITS_S.length; i++) {
      limit = nextFlightLimit(limit);
      seen.push(flightLimitLabel(limit));
    }
    expect(seen[0]).toBe("Sem limite");
    expect(seen.at(-1)).toBe("Sem limite");
    expect(seen).toContain("2 minutos");
    expect(percentText(0.8)).toBe("80%");
  });
});

describe("desafio do supervisor", () => {
  it("gira entre voo aleatório e os quatro desafios comunitários", () => {
    const seen = [0];
    for (let i = 0; i < 5; i++) seen.push(nextChallengeSeed(seen[seen.length - 1] ?? 0));
    expect(seen).toEqual([0, 20261025, 41721, 90817, 203011, 0]);
    expect(nextChallengeSeed(777)).toBe(0);
  });

  it("rótulos como na preparação do Python", () => {
    expect(challengeLabel(0)).toBe("Voo aleatório");
    expect(challengeLabel(41721)).toBe("Desafio comunitário 2 · semente 41721");
    expect(challengeLabel(777)).toBe("Semente personalizada · 777");
  });
});
