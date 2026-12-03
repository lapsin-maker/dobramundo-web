import { describe, expect, it } from "vitest";
import { WASTE_KEYS } from "../content";
import { FIRST_DELAY_S, Mission, MissionTracker } from "./missions";
import { createRng } from "./rng";

describe("MissionTracker", () => {
  it("a meta aparece depois da decolagem", () => {
    const tracker = new MissionTracker("normal", createRng(1));
    tracker.update(FIRST_DELAY_S - 0.1);
    expect(tracker.current).toBeNull();
    tracker.update(0.2);
    expect(tracker.current).not.toBeNull();
    expect(tracker.text).not.toBe("");
  });

  it("meta de coleta conta só o tipo pedido", () => {
    const tracker = new MissionTracker("normal");
    tracker.current = new Mission("coletar", 2, "vidro");
    expect(tracker.record("coletar", "papel")).toBeNull();
    expect(tracker.record("coletar", "vidro")).toBeNull();
    expect(tracker.record("coletar", "vidro")).not.toBeNull();
    expect(tracker.current).toBeNull();
    expect(tracker.completed).toBe(1);
  });

  it("as metas não repetem o tipo seguido", () => {
    // Reescrito: o Python usa random.Random(4); aqui vale a propriedade, não o valor sorteado.
    for (const seed of [4, 5, 6]) {
      const tracker = new MissionTracker("dificil", createRng(seed));
      const kinds: string[] = [];
      for (let i = 0; i < 12; i++) {
        const mission = tracker.pick();
        expect(mission).not.toBeNull();
        if (mission === null) continue;
        kinds.push(mission.kind);
        if (mission.kind === "coletar") expect(WASTE_KEYS).toContain(mission.waste);
      }
      kinds.slice(1).forEach((kind, i) => expect(kind).not.toBe(kinds[i]));
    }
  });

  it("alvos do Normal são menores que os do Difícil", () => {
    const normal = new MissionTracker("normal", createRng(1));
    const hard = new MissionTracker("dificil", createRng(1));
    expect(normal.targets.coletar).toBeLessThan(hard.targets.coletar);
    expect(new MissionTracker("desconhecido").targets).toEqual(normal.targets);
  });

  it("com oferta, só sorteia o que existe à frente e limita o alvo à oferta", () => {
    const tracker = new MissionTracker("dificil", createRng(2));
    const mission = tracker.pick({ coletar: {}, desviar: 0, portal: 1, powerup: 0 });
    expect(mission).toEqual(new Mission("portal", 1));
    const first = WASTE_KEYS[0] ?? "";
    const capped = new MissionTracker("dificil", createRng(2)).pick({ coletar: { [first]: 3 } });
    expect(capped).toEqual(new Mission("coletar", 3, first));
  });

  it("sem oferta, espera meio segundo e tenta de novo", () => {
    const tracker = new MissionTracker("normal", createRng(1));
    tracker.update(FIRST_DELAY_S + 0.1, {});
    expect(tracker.current).toBeNull();
    expect(tracker.wait).toBe(0.5);
  });

  it("meta não cumprida expira em 60 s sem prêmio", () => {
    const tracker = new MissionTracker("normal");
    tracker.current = new Mission("desviar", 3);
    expect(tracker.update(59)).toBe(false);
    expect(tracker.update(1.5)).toBe(true);
    expect(tracker.current).toBeNull();
    expect(tracker.expired).toBe(1);
  });

  it("a abertura didática adia a primeira meta; tipo preferido inválido é ignorado", () => {
    const tracker = new MissionTracker("normal", createRng(1), true, "nao_existe");
    expect(tracker.wait).toBeGreaterThan(22);
    expect(tracker.preferredWaste).toBeNull();
  });

  it("texto da meta", () => {
    expect(new Mission("desviar", 3).text(1)).toBe("Desvie de 3 obstáculos (1/3)");
    expect(new Mission("portal", 2).text(0)).toBe("Passe por baixo de 2 portais (0/2)");
    expect(new Mission("powerup", 1).text(0)).toBe("Pegue 1 power-up (0/1)");
    expect(new Mission("powerup", 2).text(0)).toBe("Pegue 2 power-ups (0/2)");
  });
});
