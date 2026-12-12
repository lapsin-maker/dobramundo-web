/** Testes isolados do momento de foco arquivado. */

import { describe, expect, it } from "vitest";
import type { ObstacleSpec } from "../content";
import * as C from "./config";
import { Entity } from "./entities";
import { FocusMoment, chooseEscape, intendedPoint, movedTowards } from "./focus";
import type { FocusRun, Point } from "./focus";
import { Player } from "./player";

const DT = 1 / 60;
const LOW: ObstacleSpec = { kind: "low", sprite: "baixo", visualHeight: 90, width: 120, yMin: 0, yMax: 80 };
const HERE: Point = [0, 60];

interface FakeRun extends FocusRun {
  events: [string, unknown][];
  entities: Entity[];
}

/** Voo mínimo: só o que o momento de foco lê. */
function fakeRun(entities: Entity[]): FakeRun {
  const events: [string, unknown][] = [];
  return {
    finished: false,
    complete: false,
    gameOver: false,
    invincible: false,
    invulnerableTimer: 0,
    shieldTimer: 0,
    speed: 170,
    score: 0,
    player: new Player(),
    world: { entities },
    events,
    entities,
    emit: (name, detail) => events.push([name, detail]),
  };
}

/** Um único obstáculo baixo na faixa 0, a 0,5 s de batida (avião em x=0, y=60). */
function threat(top?: number): { run: FakeRun; focus: FocusMoment; entity: Entity } {
  const spec = top === undefined ? LOW : { ...LOW, yMax: top };
  const speed = fakeRun([]).speed;
  // tempo até a frente do obstáculo tocar a caixa do avião = (z - 16 - (PLAYER_Z + 27)) / speed
  const z = C.PLAYER_Z + 27.0 + 16.0 + 0.5 * speed;
  const entity = new Entity(z, 0, "low", 0.0, spec.sprite, spec);
  const run = fakeRun([entity]);
  const focus = new FocusMoment("normal");
  focus.cooldown = 0;
  return { run, focus, entity };
}

describe("momento de foco", () => {
  it("abre com seta e tempo lento", () => {
    const { run, focus } = threat();
    focus.update(run, DT, [0, 0], HERE);
    expect(focus.state).toBe("pending");
    expect(focus.timeScale).toBe(C.FOCUS_SLOW);
    expect(run.events).toContainEqual(["foco", "up"]);
  });

  it("movimento para cima marca o desvio e guia o avião até o obstáculo passar", () => {
    const { run, focus, entity } = threat();
    focus.update(run, DT, [0, 0], HERE);
    focus.update(run, DT, [0, 0.5], HERE);
    expect(focus.state).toBe("success");
    expect(focus.dodged.has(entity)).toBe(true);
    expect(run.score).toBe(C.FOCUS_POINTS);
    expect(run.events).toContainEqual(["foco_ok", "up"]);
    expect(focus.guiding).toBe(true);
    // o obstáculo passa pelo avião no desvio guiado; o mundo anda na escala do momento
    let frames = 0;
    while (focus.guiding && frames < 6 * C.FPS) {
      entity.z -= run.speed * focus.timeScale * DT;
      focus.update(run, DT, [0, 0.5], HERE);
      frames++;
    }
    expect(focus.guiding).toBe(false);
    expect(focus.successes).toBe(1);
  });

  it("sem movimento a janela acaba em tempo real", () => {
    const { run, focus } = threat();
    focus.update(run, DT, [0, 0], HERE);
    let frames = 0;
    while (focus.state === "pending" && frames < 10 * C.FPS) {
      focus.update(run, DT, [0, 0], HERE);
      frames++;
    }
    expect(Math.abs(frames - (C.FOCUS_WINDOW_S["normal"] ?? 0) * C.FPS)).toBeLessThanOrEqual(2);
    expect(run.events).toContainEqual(["foco_quase", "up"]);
    expect(focus.misses).toBe(1);
    expect(focus.successes).toBe(0);
  });

  it("inclinação antes do momento não conta", () => {
    // topo em 115: com o comando em (0, 0,5) o corpo já cruza a caixa do obstáculo, então
    // o momento abre, mas a posição parada não é movimento novo
    const { run, focus } = threat(115);
    const intended = Player.commandTarget(0, 0.5);
    focus.update(run, DT, [0, 0.5], intended);
    expect(focus.state).toBe("pending");
    expect(focus.direction).toBe("up");
    for (let i = 0; i < 10 * C.FPS && focus.state === "pending"; i++) focus.update(run, DT, [0, 0.5], intended);
    expect(focus.state).toBe("miss");
    expect(focus.successes).toBe(0);
  });

  it("voo sem foco nunca abre o momento", () => {
    const { run } = threat();
    const focus = new FocusMoment("normal", false);
    focus.cooldown = 0;
    for (let i = 0; i < 2 * C.FPS; i++) focus.update(run, DT, [0, 0], HERE);
    expect(focus.state).toBeNull();
    expect(focus.total).toBe(0);
    expect(run.events).toEqual([]);
  });

  it("não abre durante invulnerabilidade, escudo ou invencibilidade", () => {
    const tweaks: ((r: FakeRun) => void)[] = [
      (r) => (r.invulnerableTimer = 1),
      (r) => (r.shieldTimer = 1),
      (r) => (r.invincible = true),
    ];
    for (const tweak of tweaks) {
      const { run, focus } = threat();
      tweak(run);
      focus.update(run, DT, [0, 0], HERE);
      expect(focus.state).toBeNull();
    }
  });

  it("o cooldown barra o momento, exceto nos obstáculos da abertura didática", () => {
    const { run, focus, entity } = threat();
    focus.cooldown = 5;
    focus.update(run, DT, [0, 0], HERE);
    expect(focus.state).toBeNull();
    entity.lesson = "low";
    focus.update(run, DT, [0, 0], HERE);
    expect(focus.state).toBe("pending");
  });

  it("fim de voo cancela o momento", () => {
    const { run, focus } = threat();
    focus.update(run, DT, [0, 0], HERE);
    run.gameOver = true;
    focus.update(run, DT, [0, 0], HERE);
    expect(focus.state).toBeNull();
  });

  it("progress cai de 1 a 0 enquanto a seta espera", () => {
    const { run, focus } = threat();
    expect(focus.progress).toBe(0);
    focus.update(run, DT, [0, 0], HERE);
    expect(focus.progress).toBeCloseTo(1, 1);
  });
});

describe("escape", () => {
  const tower = (lane: number, width = 62): Entity => {
    const spec: ObstacleSpec = { kind: "tower", sprite: "torre", visualHeight: 200, width, yMin: 0, yMax: 200 };
    return new Entity(300.0, lane, "tower", 0.0, spec.sprite, spec);
  };

  it.each([
    [-50, "left"],
    [50, "right"],
  ])("torre escapa para o lado em que o avião está (x=%d)", (startX, direction) => {
    const chosen = chooseEscape(tower(0), new Player().hitbox(), [startX, 60]);
    expect(chosen?.[0]).toBe(direction);
  });

  it("torre perto da borda escolhe o outro lado", () => {
    const chosen = chooseEscape(tower(1), new Player().hitbox(), [200, 60]);
    expect(chosen?.[0]).toBe("left");
    expect(chosen?.[1][0]).toBeGreaterThanOrEqual(-C.MAX_PLAYER_X);
    expect(chosen?.[1][0]).toBeLessThanOrEqual(C.MAX_PLAYER_X);
  });

  it("torre larga sem lado livre devolve null", () => {
    expect(chooseEscape(tower(0, 2 * C.MAX_PLAYER_X), new Player().hitbox(), [200, 60])).toBeNull();
  });

  it("portal escapa por baixo quando cabe", () => {
    const spec: ObstacleSpec = { kind: "gate", sprite: "portal", visualHeight: 150, width: 200, yMin: 110, yMax: 150 };
    const gate = new Entity(300, 0, "gate", 0, spec.sprite, spec);
    expect(chooseEscape(gate, new Player().hitbox(), [0, 60])?.[0]).toBe("down");
  });
});

describe("movimento e ponto pretendido", () => {
  it("movedTowards mede o deslocamento do comando", () => {
    expect(movedTowards("up", [0, 0], [0, 0.3])).toBe(true);
    expect(movedTowards("up", [0, 0], [0, 0.29])).toBe(false);
    expect(movedTowards("down", [0, 0.5], [0, 0.1])).toBe(true);
    expect(movedTowards("left", [0, 0], [-0.4, 0])).toBe(true);
    expect(movedTowards("right", [0, 0], [-0.4, 0])).toBe(false);
  });

  it("intendedPoint usa o alvo ou projeta a velocidade, limitado à pista", () => {
    const player = new Player();
    expect(intendedPoint(player, [10, 20])).toEqual([10, 20]);
    player.vx = 10000;
    player.vy = -10000;
    expect(intendedPoint(player, null)).toEqual([C.MAX_PLAYER_X, C.MIN_ALTITUDE]);
  });
});
