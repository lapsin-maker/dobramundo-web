import { describe, expect, it } from "vitest";
import { StubView } from "./viewStub";
import { BIOME_KEY, FlightSession, PLAYABLE_BIOMES, newRun, playableBiomeKey } from "./session";

function session(seed = 7): { s: FlightSession; view: StubView } {
  const view = new StubView();
  view.resize(1000, 600);
  return { s: new FlightSession(view, seed), view };
}

function frames(s: FlightSession, count: number, dt = 1 / 60): void {
  for (let i = 0; i < count; i++) s.frame(dt);
}

describe("FlightSession", () => {
  it("o primeiro passo anuncia a decolagem", () => {
    const { s } = session();
    expect(s.banners.items).toHaveLength(0);
    frames(s, 2);
    expect(s.banners.items[0]?.title).toBe("Manaus — Amazônia");
  });

  it("no desafio comunitário, a decolagem mostra o tema e a semente", () => {
    const view = new StubView();
    view.resize(1000, 600);
    const s = new FlightSession(view, 20261025, null, { run: { intro: false, communityChallenge: true } });
    frames(s, 2);
    expect(s.banners.items[0]).toMatchObject({ title: "Encontro das águas" });
    expect(s.banners.items[0]?.subtitle).toContain("semente 20261025");
  });

  it("controle por velocidade: o corpo empurra o avião em vez de marcar a posição", () => {
    const view = new StubView();
    view.resize(1000, 600);
    const body = { target: () => null, velocity: (): [number, number] => [1, 0] };
    const s = new FlightSession(view, 7, body);
    frames(s, 90);
    expect(s.command()).toMatchObject({ ix: 1, iy: 0, target: null });
    expect(s.run.player.x).toBeGreaterThan(20);
  });

  it("segurar a seta para a direita move o avião para a direita", () => {
    const { s } = session();
    frames(s, 5);
    s.keys.down("ArrowRight");
    frames(s, 60);
    expect(s.run.player.x).toBeGreaterThan(20);
    expect(s.run.player.roll).not.toBe(0);
  });

  it("segurar a seta para cima sobe o avião", () => {
    const { s } = session();
    frames(s, 5);
    const y0 = s.run.player.y;
    s.keys.down("ArrowUp");
    frames(s, 30);
    expect(s.run.player.y).toBeGreaterThan(y0);
  });

  it("o mouse leva o avião ao alvo e o teclado tem prioridade", () => {
    const { s } = session();
    frames(s, 2);
    s.pointer.move(950, 300); // direita do canvas
    frames(s, 90);
    expect(s.run.player.x).toBeGreaterThan(100);
    s.keys.down("ArrowLeft");
    expect(s.command()).toEqual({ ix: -1, iy: 0, target: null });
    expect(s.pointer.active).toBe(false);
    s.keys.up("ArrowLeft");
    expect(s.command().target).toBeNull();
  });

  it("pausa para o voo, conta pausa e tempo, e retoma", () => {
    const { s } = session();
    frames(s, 30);
    const t = s.run.flightTime;
    expect(s.pause()).toBe(true);
    expect(s.pause()).toBe(false);
    frames(s, 60);
    expect(s.run.flightTime).toBe(t);
    expect(s.run.pauseCount).toBe(1);
    expect(s.run.pauseDurationS).toBeCloseTo(1, 5);
    s.resume();
    frames(s, 30);
    expect(s.run.flightTime).toBeGreaterThan(t);
  });

  it("o passo é fixo: dois quadros de 1/30 s valem o mesmo que quatro de 1/60 s", () => {
    const a = session().s;
    const b = session().s;
    frames(a, 60, 1 / 30);
    frames(b, 120, 1 / 60);
    expect(a.run.flightTime).toBeCloseTo(b.run.flightTime, 6);
  });

  it("encerrar o voo guarda o que foi feito sem concluir a fase", () => {
    const { s } = session();
    frames(s, 30);
    s.quit();
    expect(s.run.finished).toBe(true);
    expect(s.run.interrupted).toBe(true);
    expect(s.run.complete).toBe(false);
  });

  it("deixado sozinho, o voo chega ao fim com resumo e estrelas", () => {
    const { s } = session();
    for (let i = 0; i < 60 * 600 && !s.run.finished; i++) s.step(1 / 60);
    expect(s.run.finished).toBe(true);
    const summary = s.run.summary();
    expect(summary["estrelas"]).toBe(s.run.stars);
  });
});

describe("biomas jogáveis", () => {
  it("Amazônia e Caatinga são jogáveis; o resto cai na Amazônia", () => {
    expect(PLAYABLE_BIOMES).toContain("caatinga");
    expect(playableBiomeKey("caatinga")).toBe("caatinga");
    expect(playableBiomeKey("cerrado")).toBe(BIOME_KEY);
    expect(playableBiomeKey(undefined)).toBe(BIOME_KEY);
  });

  it("newRun voa no bioma escolhido", () => {
    expect(newRun(7, { biomeKey: "caatinga" }).biome.key).toBe("caatinga");
    expect(newRun(7).biome.key).toBe(BIOME_KEY);
  });
});
