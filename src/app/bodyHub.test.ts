import { describe, expect, it } from "vitest";
import { SEGMENTS } from "../input/pose";
import { AUTO_PAUSE_S } from "../input/presence";
import { CAL_READINGS, FakeSource, landmarks } from "../input/poseTestHelpers";
import { FlightSession } from "./session";
import { StubView } from "./viewStub";
import { BodyHub } from "./bodyHub";

async function hubWith(key: string, source = new FakeSource()): Promise<{ hub: BodyHub; source: FakeSource }> {
  const hub = new BodyHub(() => source);
  hub.setControl(key);
  await hub.startCamera();
  return { hub, source };
}

function hold(hub: BodyHub, source: FakeSource, points: Record<number, [number, number]>, readings = CAL_READINGS) {
  for (let i = 0; i < readings; i++) {
    source.show(landmarks(points));
    hub.update(1 / 30);
  }
}

describe("BodyHub (tests/test_controle.py)", () => {
  it("presença e pausa automática", async () => {
    const { hub, source } = await hubWith("mao_direita");
    hold(hub, source, { 16: [0.5, 0.5] });
    expect(hub.ready).toBe(true);
    expect(hub.outOfArea()).toBe(false);
    hold(hub, source, {}, Math.floor(AUTO_PAUSE_S * 30) + 2);
    expect(hub.outOfArea()).toBe(true);
    expect(hub.backInArea()).toBe(false);
    hold(hub, source, { 16: [0.5, 0.5] }, 60);
    expect(hub.backInArea()).toBe(true);
  });

  it("erro de câmera pausa imediatamente e a nova tentativa exige novos dados", async () => {
    const sources = [new FakeSource(), new FakeSource()];
    const first = sources[0] as FakeSource;
    const second = sources[1] as FakeSource;
    const hub = new BodyHub(() => sources.shift() as FakeSource);
    hub.setControl("mao_direita");
    await hub.startCamera();
    hold(hub, first, { 16: [0.5, 0.5] });
    expect(hub.ready).toBe(true);

    first.error = "webcam desconectada";
    expect(hub.outOfArea()).toBe(true);
    expect(hub.backInArea()).toBe(false);
    expect(hub.ready).toBe(false);

    await hub.retryCamera();
    expect(hub.source).toBe(second);
    expect(first.running).toBe(false);
    expect(hub.outOfArea()).toBe(false);
    expect(hub.backInArea()).toBe(false);
    hold(hub, second, { 16: [0.5, 0.5] });
    expect(hub.ready).toBe(true);
    expect(hub.backInArea()).toBe(true);
  });

  it("o cursor corporal cobre a tela", async () => {
    const { hub, source } = await hubWith("cabeca");
    const at = (x: number, y: number) => ({
      0: [x, y] as [number, number],
      7: [x, y] as [number, number],
      8: [x, y] as [number, number],
    });
    hold(hub, source, at(0.5, 0.5));
    hold(hub, source, at(0.6, 0.6), 40);
    const pointer = hub.pointer(1280, 720);
    expect(pointer?.[0]).toBeGreaterThan(1280 * 0.9);
    expect(pointer?.[1]).toBeGreaterThan(720 * 0.9);
    const [ax, ay] = hub.body?.axes() ?? [0, 0];
    expect(ax).toBeGreaterThan(0.9);
    expect(ay).toBeLessThan(-0.9);
  });

  it("o cursor some quando o segmento sai de vista", async () => {
    const { hub, source } = await hubWith("mao_direita");
    hold(hub, source, { 16: [0.5, 0.5] });
    expect(hub.pointer(800, 600)).not.toBeNull();
    hold(hub, source, {}, 3);
    expect(hub.pointer(800, 600)).toBeNull();
  });

  it("escolher o teclado desliga a câmera", async () => {
    const { hub, source } = await hubWith("pes");
    expect(source.running).toBe(true);
    hub.setControl("teclado");
    expect(source.running).toBe(false);
    expect(hub.body).toBeNull();
    expect(hub.source).toBeNull();
  });

  it("trocar de segmento mantém a câmera aberta e calibra de novo", async () => {
    const { hub, source } = await hubWith("mao_direita");
    hold(hub, source, { 16: [0.5, 0.5] });
    expect(hub.body?.calibrated).toBe(true);
    hub.setControl("mao_esquerda");
    expect(source.running).toBe(true);
    expect(hub.body?.segment.key).toBe("mao_esquerda");
    expect(hub.body?.calibrated).toBe(false);
  });

  it("um controle desconhecido vira teclado e mouse", () => {
    const hub = new BodyHub(() => new FakeSource());
    hub.setControl("joelho");
    expect(hub.controlKey).toBe("teclado");
  });
});

describe("os seis segmentos alcançam todas as bordas do menu (tests/test_six_control_routes.py)", () => {
  it.each(Object.keys(SEGMENTS).sort())("%s", async (key) => {
    const { hub, source } = await hubWith(key);
    const segment = SEGMENTS[key];
    if (segment === undefined) throw new Error(key);
    const pose = (x: number, y: number) =>
      Object.fromEntries(segment.landmarks.map((i) => [i, [x, y] as [number, number]]));
    const [w, h] = [1280, 720];
    hold(hub, source, pose(0.5, 0.5));
    expect(hub.body?.calibrated).toBe(true);
    for (const [x, y, edge] of [
      [0.8, 0.5, [w - 1, h / 2]],
      [0.2, 0.5, [0, h / 2]],
      [0.5, 0.2, [w / 2, 0]],
      [0.5, 0.8, [w / 2, h - 1]],
    ] as const) {
      hold(hub, source, pose(x, y));
      expect(hub.pointer(w, h)).toEqual(edge);
    }
  });
});

describe("comando de voo (tests/test_foco_e_controle.py::TestFlightCommand)", () => {
  async function bodySession() {
    const { hub, source } = await hubWith("mao_direita");
    hold(hub, source, { 16: [0.5, 0.5] });
    const view = new StubView();
    view.resize(1000, 600);
    return { hub, source, s: new FlightSession(view, 7, hub) };
  }

  it("só teclado e mouse não têm alvo de corpo", () => {
    const view = new StubView();
    view.resize(1000, 600);
    const s = new FlightSession(view, 7, new BodyHub(() => new FakeSource()));
    expect(s.command()).toEqual({ ix: 0, iy: 0, target: null });
    s.keys.down("ArrowUp");
    expect(s.command()).toEqual({ ix: 0, iy: 1, target: null });
  });

  it("corpo calibrado manda alvo de posição e velocidade zero", async () => {
    const { hub, source, s } = await bodySession();
    expect(hub.ready).toBe(true);
    expect(s.command()).toEqual({ ix: 0, iy: 0, target: hub.body?.axes() });
    hold(hub, source, { 16: [0.6, 0.4] }, 40);
    const command = s.command();
    expect([command.ix, command.iy]).toEqual([0, 0]);
    expect(command.target).toEqual(hub.body?.axes());
    expect(command.target).not.toEqual([0, 0]);
  });

  it("tecla segurada tem prioridade sobre o corpo", async () => {
    const { hub, source, s } = await bodySession();
    hold(hub, source, { 16: [0.6, 0.4] }, 40);
    s.keys.down("ArrowRight");
    const command = s.command();
    expect(command.ix).toBe(1);
    expect(command.target).toBeNull();
  });

  it("o corpo tem prioridade sobre o mouse", async () => {
    const { hub, source, s } = await bodySession();
    hold(hub, source, { 16: [0.6, 0.4] }, 40);
    s.pointer.move(950, 300);
    expect(s.command().target).toEqual(hub.body?.axes());
  });

  it("com o segmento fora de vista, o corpo não manda alvo e o mouse volta a valer", async () => {
    const { hub, source, s } = await bodySession();
    hold(hub, source, {}, 3);
    expect(hub.ready).toBe(false);
    expect(s.command().target).toBeNull();
    s.pointer.move(950, 300);
    expect(s.command().target).not.toBeNull();
  });

  it("controle por velocidade: o corpo manda eixos, sem alvo, e não segura o rumo sem o ponto", async () => {
    const { hub, source, s } = await bodySession();
    hub.configure({ positionControl: false });
    expect(hub.body?.mapper.holdWhenLost).toBe(false);
    hold(hub, source, { 16: [0.6, 0.4] }, 40);
    const command = s.command();
    expect(command.target).toBeNull();
    expect([command.ix, command.iy]).toEqual(hub.body?.axes());
    expect(command.ix).not.toBe(0);
    hub.configure({ positionControl: true });
    expect(hub.body?.mapper.holdWhenLost).toBe(true);
    expect(s.command().target).toEqual(hub.body?.axes());
  });

  it("o corpo leva o avião para o lado", async () => {
    const { hub, source, s } = await bodySession();
    hold(hub, source, { 16: [0.7, 0.5] }, 40); // mão à direita: alvo à direita
    for (let i = 0; i < 90; i++) s.step(1 / 60);
    expect(s.run.player.x).toBeGreaterThan(100);
  });
});
