/** Planejador de rota segura: o gerador nunca cria uma sequência sem saída. */

import { describe, expect, it } from "vitest";
import { BIOMES, planeStats } from "../content";
import type { Biome, ObstacleSpec } from "../content";
import * as C from "./config";
import { Entity } from "./entities";
import { Player } from "./player";
import { createRng } from "./rng";
import { pyRound } from "./util";
import {
  ROUTE_CONTROL_FACTOR,
  ROUTE_POSITION_RESPONSE,
  ROUTE_REACTION_MARGIN_S,
  ROUTE_REVERSAL_MARGIN_S,
  ROUTE_Z_HALF,
  RoutePlanner,
  World,
  axisReachLimit,
  findReachableRoute,
} from "./world";

describe("rota de referência", () => {
  it("desvia de um obstáculo e confere o volume inteiro de colisão", () => {
    const obstacle: ObstacleSpec = {
      kind: "tower",
      sprite: "chimney",
      visualHeight: 100,
      width: 160,
      yMin: 0,
      yMax: 400,
    };
    const entity = new Entity(700.0, 0, "tower", 0.0, obstacle.sprite, obstacle);
    const route = findReachableRoute([entity], "dificil");
    expect(route).toBeTruthy();
    expect((route ?? []).every(([x]) => Math.abs(x - entity.x) > obstacle.width / 2 + 130 * 0.42 * 0.88)).toBe(true);
  });

  it("rejeita uma parede que cobre todas as faixas e alturas", () => {
    const wall: ObstacleSpec = { kind: "tower", sprite: "wall", visualHeight: 500, width: 2000, yMin: 0, yMax: 400 };
    const walls = [-1, 0, 1].map((lane) => new Entity(520.0, lane, "tower", 0.0, wall.sprite, wall));
    expect(findReachableRoute(walls, "dificil")).toBeNull();
  });
});

describe("mundos com semente", () => {
  // Sorteio mulberry32 (não reproduz o do Python): vale a propriedade em várias sementes.
  it("preservam obstáculos e têm uma rota de referência", () => {
    for (const biome of Object.values(BIOMES) as Biome[]) {
      for (const mode of ["normal", "dificil"]) {
        for (let seed = 0; seed < 12; seed++) {
          const world = new World(biome, mode, createRng(seed), {
            restoration: [5.0, 50.0, 90.0][seed % 3] as number,
          });
          expect(world.routePlanner.frontier.size).toBeGreaterThan(0);
          expect(findReachableRoute(world.entities, mode)).not.toBeNull();
          expect(world.routeObstaclesKept + world.routeObstaclesSkipped).toBe(world.routeObstaclesRequested);
          expect(world.routeObstaclesKept).toBeGreaterThanOrEqual(world.routeObstaclesRequested * 0.8);
        }
      }
    }
  });

  it("registram objetos novos na posição absoluta real", () => {
    const world = new World(BIOMES["amazonia"] as Biome, "dificil", createRng(1));
    world.entities.length = 0;
    world.routePlanner.reset(C.PLAYER_Z);
    world.spawnPattern = (z) => void world.addReachableObstacle(z, 1, "low", false);

    let expectedDistance = 0.0;
    for (const dz of [50.0, 80.0, 60.0]) {
      world.segments = [0.0];
      expectedDistance += dz;
      world.advance(dz / C.BASE_SPEED, dz);
      const newest = world.entities[world.entities.length - 1] as Entity;
      expect(newest.z).toBe(220.0);
      const absoluteZ = world.distance + newest.z;
      expect(absoluteZ).toBe(expectedDistance + 220.0);
      expect(world.routePlanner.lastGroup?.end).toBe(absoluteZ - C.PLAYER_Z + ROUTE_Z_HALF);
    }
  });

  it("obstáculos do tutorial mantêm a origem inicial da rota", () => {
    const world = new World(BIOMES["amazonia"] as Biome, "normal", createRng(4), { intro: true });
    const origin = world.routePlanner.basePlayerGlobal;

    for (const position of world.pendingLessons.map(([, p]) => p)) {
      world.distance = position - C.TRACK_LENGTH;
      world.spawnLessons();
    }

    expect(world.routeTutorialFailures).toBe(0);
    expect(world.routePlanner.basePlayerGlobal).toBe(origin);
    expect(origin).toBe(C.PLAYER_Z);
    expect(world.routePlanner.lastGroup).not.toBeNull();
    world.distance = world.introUntil;
    expect(world.addReachableObstacle(3000.0, 1, "low", false)).toBe(true);
    expect(world.routePlanner.basePlayerGlobal).toBe(origin);
  });
});

describe("limite de movimento", () => {
  it("é conservador para os dois controles do jogador", () => {
    const margin = ROUTE_REACTION_MARGIN_S + ROUTE_REVERSAL_MARGIN_S;
    const movementTime = 0.25;
    const step = C.MAX_DT;
    const predicted = axisReachLimit(
      0.0,
      1.0,
      movementTime,
      C.MAX_LATERAL_SPEED * planeStats({}).maxSpeed * ROUTE_CONTROL_FACTOR,
      -C.MAX_PLAYER_X,
      C.MAX_PLAYER_X,
      ROUTE_POSITION_RESPONSE,
      C.FLIGHT_RESPONSE,
    );

    for (const positionControl of [true, false]) {
      const player = new Player();
      for (let i = 0; i < pyRound(margin / step); i++) {
        if (positionControl) player.update(step, 0.0, 0.0, [0.0, player.y]);
        else player.update(step, 0.0, 0.0);
      }
      for (let i = 0; i < pyRound(movementTime / step); i++) {
        if (positionControl) player.update(step, 0.0, 0.0, [C.MAX_PLAYER_X, player.y]);
        else player.update(step, 1.0, 0.0);
      }
      expect(player.x).toBeGreaterThanOrEqual(predicted);
    }
  });

  it("o planejador usa a velocidade do pior caso em cada dificuldade", () => {
    expect(new RoutePlanner("normal").speed).toBe(new RoutePlanner("dificil").speed * C.NORMAL_SPEED_FACTOR);
  });
});
