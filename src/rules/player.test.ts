import { describe, expect, it } from "vitest";
import { MANEUVER_STYLES, planeStats } from "../content";
import type { ManeuverRow } from "../content";
import * as C from "./config";
import { Player } from "./player";

const DT = 1 / 60;

describe("Player", () => {
  it.each([
    [0, 0, [0, C.REST_ALTITUDE]],
    [1, 1, [C.MAX_PLAYER_X, C.MAX_ALTITUDE]],
    [-1, -1, [-C.MAX_PLAYER_X, C.MIN_ALTITUDE]],
    [5, -9, [C.MAX_PLAYER_X, C.MIN_ALTITUDE]],
  ])("comando do corpo (%d, %d) vira ponto da pista", (ax, ay, esperado) => {
    const [x, y] = Player.commandTarget(ax as number, ay as number);
    expect(x).toBeCloseTo((esperado as number[])[0] ?? NaN);
    expect(y).toBeCloseTo((esperado as number[])[1] ?? NaN);
  });

  it("controle por posição chega ao alvo sem ultrapassar", () => {
    const player = new Player();
    player.x = 0;
    player.y = C.START_ALTITUDE;
    const target = [120, 120] as const;
    const maxX = C.MAX_LATERAL_SPEED * player.stats.maxSpeed * DT + 1e-9;
    const maxY = C.MAX_VERTICAL_SPEED * player.stats.maxSpeed * DT + 1e-9;
    for (let i = 0; i < 3 * C.FPS; i++) {
      const x0 = player.x;
      const y0 = player.y;
      player.update(DT, 0, 0, target);
      expect(Math.abs(player.x - x0)).toBeLessThanOrEqual(maxX);
      expect(Math.abs(player.y - y0)).toBeLessThanOrEqual(maxY);
      expect(player.x).toBeLessThanOrEqual(target[0] + 1e-9);
      expect(player.y).toBeLessThanOrEqual(target[1] + 1e-9);
    }
    expect(Math.abs(player.x - target[0])).toBeLessThan(1);
    expect(Math.abs(player.y - target[1])).toBeLessThan(1);
  });

  it("controle por posição fica parado quando já está no alvo", () => {
    const player = new Player();
    player.x = 40;
    player.y = 90;
    for (let i = 0; i < 60; i++) player.update(DT, 0, 0, [40, 90]);
    expect(player.x).toBeCloseTo(40);
    expect(player.y).toBeCloseTo(90);
  });

  it("exact vai direto ao ponto e guarda a velocidade implícita", () => {
    const player = new Player();
    player.update(0.1, 0, 0, [100, 80], true);
    expect([player.x, player.y]).toEqual([100, 80]);
    expect(player.vx).toBeCloseTo(1000);
  });

  it("controle por velocidade respeita os limites da pista e da altitude", () => {
    const player = new Player();
    for (let i = 0; i < 5 * C.FPS; i++) player.update(DT, 1, 1);
    expect(player.x).toBe(C.MAX_PLAYER_X);
    expect(player.y).toBe(C.MAX_ALTITUDE);
    for (let i = 0; i < 5 * C.FPS; i++) player.update(DT, -9, -9);
    expect(player.x).toBe(-C.MAX_PLAYER_X);
    expect(player.y).toBe(C.MIN_ALTITUDE);
  });

  it("peças não mudam a tolerância de colisão e a caixa é menor que o desenho", () => {
    const plain = new Player(planeStats({})).hitbox();
    expect(new Player(planeStats({ estabilizador: 2 })).hitbox()).toEqual(plain);
    const stats = planeStats({});
    expect(plain.xMax - plain.xMin).toBe(C.PLANE_WIDTH * 0.42 * stats.hitbox * 2);
    expect(plain.yMax - plain.yMin).toBeCloseTo(C.PLANE_HEIGHT * stats.hitbox);
    expect(stats.hitbox).toBeLessThan(1);
  });

  it("reset volta ao estado inicial", () => {
    const player = new Player();
    player.update(DT, 1, 1);
    player.startManeuver("tonneau");
    player.reset();
    expect([player.x, player.y, player.vx, player.maneuver]).toEqual([0, C.START_ALTITUDE, 0, null]);
  });

  it("manobra: só nomes conhecidos começam, acaba na duração e interpola a pose", () => {
    const rows: ManeuverRow[] = [
      [0, 0, 0, 0, 0, 0],
      [1, 100, 10, 2, 4, 6],
    ];
    const player = new Player(planeStats({}), { tonneau: rows });
    expect(player.maneuverPose()).toBeNull();
    player.startManeuver("inexistente");
    expect(player.maneuver).toBeNull();
    player.startManeuver("tonneau");
    const duration = MANEUVER_STYLES["tonneau"]?.duration ?? 1;
    player.updateManeuver(duration / 2);
    expect(player.maneuverPose()).toEqual([50, 5, 1, 2, 3]);
    player.updateManeuver(duration);
    expect(player.maneuver).toBeNull();
    player.startManeuver("looping"); // sem curva carregada: sem pose
    expect(player.maneuverPose()).toBeNull();
  });
});
