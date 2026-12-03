import { describe, expect, it } from "vitest";
import { MAX_ALTITUDE, MAX_PLAYER_X, MIN_ALTITUDE, Player, REST_ALTITUDE } from "../rules";
import { PointerControl, worldToCommand } from "./pointer";

describe("worldToCommand", () => {
  it("o centro e a altura de repouso dão comando zero", () => {
    expect(worldToCommand(0, REST_ALTITUDE)).toEqual([0, 0]);
  });

  it("os extremos dão -1 e 1 e o que passa disso é limitado", () => {
    expect(worldToCommand(MAX_PLAYER_X, MAX_ALTITUDE)).toEqual([1, 1]);
    expect(worldToCommand(-MAX_PLAYER_X, MIN_ALTITUDE)).toEqual([-1, -1]);
    expect(worldToCommand(9999, 9999)).toEqual([1, 1]);
    expect(worldToCommand(-9999, -9999)).toEqual([-1, -1]);
  });

  it("é o inverso de Player.commandTarget", () => {
    for (const [ax, ay] of [
      [0.3, 0.7],
      [-0.8, -0.4],
      [0.5, -1],
    ] as const) {
      const [x, y] = Player.commandTarget(ax, ay);
      const [bx, by] = worldToCommand(x, y);
      expect(bx).toBeCloseTo(ax, 9);
      expect(by).toBeCloseTo(ay, 9);
    }
  });
});

describe("PointerControl", () => {
  const plane = (x: number, y: number) => ({ x: x - 100, y: REST_ALTITUDE + (50 - y) });

  it("só controla depois que o mouse se mexe", () => {
    const pointer = new PointerControl();
    expect(pointer.target(plane)).toBeNull();
    pointer.move(100, 50);
    expect(pointer.target(plane)).toEqual([0, 0]);
    expect(pointer.active).toBe(true);
  });

  it("para de controlar ao sair do canvas", () => {
    const pointer = new PointerControl();
    pointer.move(100, 50);
    pointer.leave();
    expect(pointer.target(plane)).toBeNull();
  });

  it("cede ao teclado e só volta quando o mouse se mexe de novo", () => {
    const pointer = new PointerControl();
    pointer.move(100, 50);
    pointer.yieldToKeyboard();
    expect(pointer.target(plane)).toBeNull();
    pointer.move(120, 50);
    expect(pointer.target(plane)).not.toBeNull();
  });

  it("sem ponto na pista, não há alvo", () => {
    const pointer = new PointerControl();
    pointer.move(1, 1);
    expect(pointer.target(() => null)).toBeNull();
  });
});
