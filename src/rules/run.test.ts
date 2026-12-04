/**
 * Regras do voo: colisão por tipo de obstáculo, coleta, combo, power-ups, vidas, estrelas,
 * metas, momento de foco, abertura didática, semente e sessão.
 */

import { describe, expect, it } from "vitest";
import { BIOMES, RESOURCES_PER_WASTE, WASTE_KEYS } from "../content";
import type { Biome, ObstacleSpec } from "../content";
import * as C from "./config";
import { Entity, entityHitbox } from "./entities";
import { chooseEscape } from "./focus";
import { Mission } from "./missions";
import { Player } from "./player";
import { createRng } from "./rng";
import { FlightRun } from "./run";
import { DT, advance, makeRun } from "./testHelpers";

const amazonia = BIOMES["amazonia"] as Biome;

function obstacle(
  run: FlightRun,
  kind: "low" | "gate" | "tower",
  z: number = C.PLAYER_Z,
  lane = 0,
  solar = false,
): Entity {
  const table = solar ? run.biome.solarObstacles : run.biome.industrialObstacles;
  const spec = table[kind][0] as ObstacleSpec;
  const entity = new Entity(z, lane, kind, 0.0, spec.sprite, spec, solar);
  run.world.entities.push(entity);
  return entity;
}

function place(run: FlightRun, x = 0.0, y = 60.0): void {
  run.player.x = x;
  run.player.y = y;
  run.player.vx = run.player.vy = 0.0;
}

function waste(run: FlightRun, kind = "papel", y = 60.0, lane = 0, z: number = C.PLAYER_Z): Entity {
  const entity = new Entity(z, lane, "waste", y, kind);
  run.world.entities.push(entity);
  return entity;
}

function powerup(run: FlightRun, kind: string): void {
  run.world.entities.push(new Entity(C.PLAYER_Z, 0, kind, 60.0));
}

// ----------------------------------------------------------------- colisões
describe("colisões", () => {
  it.each([
    [60.0, true],
    [112.0, true],
    [117.0, false],
    [150.0, false],
  ])("obstáculo baixo pede passar por cima (altitude %f, bate: %s)", (altitude, hits) => {
    const run = makeRun();
    place(run, 0, altitude);
    obstacle(run, "low");
    run.checkCollisions();
    expect(run.lives < C.MAX_LIVES).toBe(hits);
  });

  it.each([
    [30.0, false],
    [80.0, false],
    [88.0, false],
    [100.0, true],
    [140.0, true],
  ])("portal pede passar por baixo (altitude %f, bate: %s)", (altitude, hits) => {
    const run = makeRun();
    place(run, 0, altitude);
    obstacle(run, "gate");
    run.checkCollisions();
    expect(run.lives < C.MAX_LIVES).toBe(hits);
  });

  it.each([
    [0.0, true],
    [C.LANE_WIDTH, false],
    [-C.LANE_WIDTH, false],
  ])("torre pede desviar para o lado (x %f, bate: %s)", (x, hits) => {
    const run = makeRun();
    place(run, x, 150.0);
    obstacle(run, "tower");
    run.checkCollisions();
    expect(run.lives < C.MAX_LIVES).toBe(hits);
  });

  it("obstáculo longe não colide", () => {
    const run = makeRun();
    place(run);
    obstacle(run, "low", C.PLAYER_Z + 120);
    run.checkCollisions();
    expect(run.lives).toBe(C.MAX_LIVES);
  });

  it("invulnerabilidade depois da colisão", () => {
    const run = makeRun();
    place(run);
    obstacle(run, "low");
    run.checkCollisions();
    obstacle(run, "low");
    run.checkCollisions();
    expect(run.lives).toBe(C.MAX_LIVES - 1);
  });

  it("três colisões terminam o voo", () => {
    const run = makeRun();
    place(run);
    for (let i = 0; i < C.MAX_LIVES; i++) {
      run.invulnerableTimer = 0.0;
      obstacle(run, "low");
      run.checkCollisions();
    }
    expect(run.lives).toBe(0);
    expect(run.gameOver && run.finished).toBe(true);
    expect(run.takeEvents()).toContainEqual(["game_over", 0]);
  });

  it("escudo e demonstração evitam dano", () => {
    const run = makeRun();
    place(run);
    run.shieldTimer = 3.0;
    obstacle(run, "low");
    run.checkCollisions();
    run.shieldTimer = 0.0;
    run.invincible = true;
    obstacle(run, "low");
    run.checkCollisions();
    expect(run.lives).toBe(C.MAX_LIVES);
  });

  it("as peças mantêm a mesma tolerância de colisão", () => {
    const plain = makeRun().player.hitbox();
    const tuned = makeRun("amazonia", "dificil", { parts: { estabilizador: 2 } }).player.hitbox();
    expect(tuned).toEqual(plain);
  });

  it("a colisão zera o combo", () => {
    const run = makeRun();
    place(run);
    run.combo = 4;
    run.streak = 9;
    obstacle(run, "low");
    run.checkCollisions();
    expect(run.combo).toBe(1);
    expect(run.streak).toBe(0);
  });
});

// ------------------------------------------------------------------- coleta
describe("coleta", () => {
  it.each([...C.TRASH_HEIGHTS])("coleta na altitude %f", (height) => {
    const run = makeRun();
    place(run, 0, Math.min(C.MAX_ALTITUDE, height));
    waste(run, "papel", height);
    run.checkCollisions();
    expect(run.resources["papel"]).toBe(RESOURCES_PER_WASTE["dificil"]);
  });

  it("cada tipo vira o recurso certo", () => {
    const run = makeRun();
    place(run);
    for (const kind of WASTE_KEYS) waste(run, kind);
    run.checkCollisions();
    expect(WASTE_KEYS.every((k) => run.resources[k] === 1)).toBe(true);
    expect(
      run
        .takeEvents()
        .filter(([n]) => n === "collect")
        .map(([, d]) => d),
    ).toEqual([...WASTE_KEYS]);
  });

  it("o Normal rende mais por coleta", () => {
    const normal = makeRun("amazonia", "normal");
    const hard = makeRun("amazonia", "dificil");
    for (const r of [normal, hard]) {
      place(r);
      waste(r);
      r.checkCollisions();
    }
    expect(normal.resources["papel"]).toBe(4 * (hard.resources["papel"] as number));
    expect(normal.restoration - C.START_RESTORATION).toBeCloseTo(C.NORMAL_RESTORATION_PER_TRASH, 9);
    expect(hard.restoration - C.START_RESTORATION).toBeCloseTo(C.RESTORATION_PER_TRASH, 9);
    expect(normal.score).toBe(C.NORMAL_TRASH_POINTS);
    expect(hard.score).toBe(C.HARD_TRASH_POINTS);
  });

  it("o combo sobe a cada quatro coletas no Difícil", () => {
    const run = makeRun();
    place(run);
    for (let i = 0; i < 8; i++) {
      waste(run);
      run.checkCollisions();
    }
    expect(run.combo).toBe(3);
  });

  it("o Normal não tem combo", () => {
    const run = makeRun("amazonia", "normal");
    place(run);
    for (let i = 0; i < 8; i++) {
      waste(run);
      run.checkCollisions();
    }
    expect(run.combo).toBe(1);
  });

  it("a sequência zera quando o tempo do combo acaba", () => {
    const run = makeRun();
    place(run);
    for (let i = 0; i < 3; i++) {
      waste(run);
      run.checkCollisions();
    }
    advance(run, C.COMBO_WINDOW_S + 0.1);
    expect(run.streak).toBe(0);
    expect(run.combo).toBe(1);
  });

  it("o ímã alcança a faixa vizinha", () => {
    const run = makeRun();
    place(run);
    run.magnetTimer = 5.0;
    waste(run, "papel", 60.0, 1);
    run.checkCollisions();
    expect(run.resources["papel"]).toBe(1);
  });
});

// ---------------------------------------------------------------- power-ups
describe("power-ups", () => {
  it("escudo e ímã duram o tempo certo", () => {
    const run = makeRun();
    place(run);
    powerup(run, "shield");
    powerup(run, "magnet");
    run.checkCollisions();
    expect(run.shieldTimer).toBe(C.SHIELD_S);
    expect(run.magnetTimer).toBe(C.MAGNET_S);
  });

  it("o reparo devolve vida ou transforma a cidade", () => {
    const run = makeRun();
    place(run);
    run.lives = 1;
    powerup(run, "repair");
    run.checkCollisions();
    expect(run.lives).toBe(2);
    const before = run.restoration;
    run.lives = C.MAX_LIVES;
    powerup(run, "repair");
    run.checkCollisions();
    expect(run.restoration).toBeCloseTo(before + C.REPAIR_RESTORATION, 9);
  });
});

// ------------------------------------------------------- estágios e estrelas
describe("estágios e estrelas", () => {
  it("seguem os limiares", () => {
    const run = makeRun();
    run.addRestoration(30.0); // 35%
    const events = run.takeEvents();
    expect(run.stage).toBe(1);
    expect(run.stars).toBe(1);
    expect(events).toContainEqual(["stage", 1]);
    expect(events).toContainEqual(["star", 1]);
    run.addRestoration(35.0); // 70%
    expect(run.stage).toBe(2);
    expect(run.stars).toBe(2);
  });

  it("a terceira estrela exige as peças da fase", () => {
    const without = makeRun("amazonia");
    without.addRestoration(100.0);
    expect(without.complete).toBe(true);
    expect(without.stars).toBe(2);
    const withParts = makeRun("amazonia", "dificil", { parts: { ...amazonia.requiredParts } });
    withParts.addRestoration(100.0);
    expect(withParts.stars).toBe(3);
  });

  it("a fase termina depois do voo final", () => {
    const run = makeRun();
    run.addRestoration(100.0);
    expect(run.complete).toBe(true);
    expect(run.finished).toBe(false);
    advance(run, 3.2);
    expect(run.finished).toBe(true);
  });

  // Controlador com teleporte não prevê crianças; protege contra progresso ínfimo ou instantâneo.
  // O sorteio da pista é o mulberry32 (não o do Python): vale a faixa de tempo, em várias sementes.
  it.each([
    ["normal", 1],
    ["normal", 2],
    ["dificil", 1],
    ["dificil", 2],
  ])("o controlador ideal vê transformação em voo curto (%s, semente %i)", (mode, seed) => {
    const run = new FlightRun(amazonia, mode, { seed });
    run.player.maneuver = null;
    run.invincible = true;
    const rng = createRng(2);
    const decided = new WeakSet<Entity>();
    let t = 0.0;
    while (!run.complete && t < 600) {
      for (const entity of run.world.entities) {
        if (entity.kind === "waste" && !decided.has(entity) && entity.z <= C.PLAYER_Z + 60) {
          decided.add(entity);
          if (rng.random() < 0.4) {
            run.player.x = entity.x;
            run.player.y = Math.min(C.MAX_ALTITUDE, entity.y);
          }
        }
      }
      run.update(1 / 30);
      t += 1 / 30;
    }
    expect(t).toBeGreaterThanOrEqual(10);
    expect(t).toBeLessThanOrEqual(120);
    expect(run.complete).toBe(true);
    expect(run.restoration).toBe(100);
  });
});

// --------------------------------------------------------------------- metas
describe("metas no voo", () => {
  it("a meta cumprida recompensa o voo", () => {
    const run = makeRun();
    run.missions.current = new Mission("powerup", 1);
    const before = run.restoration;
    run.world.entities.push(new Entity(C.PLAYER_Z, 0, "shield", run.player.y));
    run.player.x = 0.0;
    run.checkCollisions();
    const events = run.takeEvents().map(([n]) => n);
    expect(events).toContain("mission");
    expect(run.restoration).toBeGreaterThan(before);
    expect(Object.values(run.resources).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  });

  it("desviar conta obstáculos que passam sem bater", () => {
    const run = makeRun();
    run.missions.current = new Mission("desviar", 1);
    const spec = run.biome.industrialObstacles.tower[0] as ObstacleSpec;
    run.player.x = C.LANE_WIDTH; // faixa ao lado da torre, mas perto o bastante para valer
    run.world.entities.push(new Entity(C.PLAYER_Z - 40.0, 1, "tower", 0.0, spec.sprite, spec));
    run.countPasses();
    expect(run.missions.completed).toBe(1);
  });

  it("um voo real cumpre metas", () => {
    const run = makeRun("amazonia", "normal", { clear: false });
    run.invincible = true;
    advance(run, 60.0);
    expect(run.missions.current !== null || run.missions.completed > 0).toBe(true);
  });
});

// ------------------------------------------------------- momento de foco
const SEED = 7;

/** Voo da Amazônia (normal) com um único obstáculo baixo na faixa 0, a 0,5 s de batida. */
function threatRun(top: number | null = null, focus = true): { run: FlightRun; entity: Entity } {
  const run = new FlightRun(amazonia, "normal", { seed: SEED, focus });
  run.world.entities.length = 0;
  run.world.spawnPattern = () => {};
  run.focus.cooldown = 0.0;
  let spec = amazonia.industrialObstacles.low[0] as ObstacleSpec;
  if (top !== null) spec = { ...spec, yMax: top };
  // tempo até a frente do obstáculo tocar a caixa do avião = (z - 16 - (PLAYER_Z + 27)) / speed
  const z = C.PLAYER_Z + 27.0 + 16.0 + 0.5 * run.speed;
  const entity = new Entity(z, 0, "low", 0.0, spec.sprite, spec);
  run.world.entities.push(entity);
  return { run, entity };
}

describe("momento de foco no voo", () => {
  it("abre com seta e tempo lento", () => {
    const { run } = threatRun();
    run.update(DT, 0, 0, [0.0, 0.0]);
    expect(run.focus.state).toBe("pending");
    expect(run.focus.timeScale).toBe(C.FOCUS_SLOW);
    expect(run.takeEvents()).toContainEqual(["foco", "up"]);
  });

  it("movimento para cima acerta e o obstáculo não bate", () => {
    const { run, entity } = threatRun();
    run.update(DT, 0, 0, [0.0, 0.0]);
    const score = run.score;
    run.update(DT, 0, 0, [0.0, 0.5]);
    expect(run.focus.state).toBe("success");
    expect(entity.dodged).toBe(true);
    expect(run.score).toBe(score + C.FOCUS_POINTS);
    expect(run.takeEvents()).toContainEqual(["foco_ok", "up"]);
    for (let i = 0; i < 6 * C.FPS; i++) {
      // o obstáculo passa pelo avião no desvio guiado
      run.update(DT, 0, 0, [0.0, 0.5]);
      if (!run.world.entities.includes(entity)) break;
    }
    expect(run.world.entities.includes(entity)).toBe(false);
    expect(run.lives).toBe(C.MAX_LIVES);
    expect(entity.hit).toBe(false);
  });

  it("sem movimento a janela acaba em tempo real", () => {
    const { run } = threatRun();
    run.update(DT, 0, 0, [0.0, 0.0]);
    let frames = 0;
    while (run.focus.state === "pending" && frames < 10 * C.FPS) {
      run.update(DT, 0, 0, [0.0, 0.0]);
      frames += 1;
    }
    expect(Math.abs(frames - (C.FOCUS_WINDOW_S["normal"] as number) * C.FPS)).toBeLessThanOrEqual(2);
    expect(run.takeEvents()).toContainEqual(["foco_quase", "up"]);
    expect(run.focus.misses).toBe(1);
    expect(run.focus.successes).toBe(0);
  });

  it("a inclinação antes do momento não conta", () => {
    // topo em 115: com o comando em (0, 0,5) o corpo já cruza a caixa do obstáculo, então
    // o momento abre, mas a posição parada não é movimento novo
    const { run } = threatRun(115.0);
    run.update(DT, 0, 0, [0.0, 0.5]);
    expect(run.focus.state).toBe("pending");
    expect(run.focus.direction).toBe("up");
    for (let i = 0; i < 10 * C.FPS; i++) {
      if (run.focus.state !== "pending") break;
      run.update(DT, 0, 0, [0.0, 0.5]);
    }
    expect(run.focus.state).toBe("miss");
    expect(run.focus.successes).toBe(0);
  });

  it("voo sem foco nunca abre o momento", () => {
    const { run } = threatRun(null, false);
    expect(run.focus.enabled).toBe(false);
    for (let i = 0; i < 2 * C.FPS; i++) run.update(DT, 0, 0, [0.0, 0.0]);
    expect(run.focus.state).toBeNull();
    expect(run.focus.total).toBe(0);
    expect(run.takeEvents().some(([name]) => name.startsWith("foco"))).toBe(false);
  });
});

describe("escape do momento de foco", () => {
  function towerAt(lane: number, width: number | null = null): Entity {
    let spec = amazonia.industrialObstacles.tower[2] as ObstacleSpec; // AM_ChamineTermeletrica, largura 62
    if (width !== null) spec = { ...spec, width };
    return new Entity(300.0, lane, "tower", 0.0, spec.sprite, spec);
  }

  it.each([
    [-50.0, "left"],
    [50.0, "right"],
  ])("a torre escapa para o lado em que o avião está (x %f)", (startX, direction) => {
    const chosen = chooseEscape(towerAt(0), new Player().hitbox(), [startX, 60.0]);
    expect(chosen?.[0]).toBe(direction);
  });

  it("a torre perto da borda escolhe o outro lado", () => {
    // obstáculo na faixa da borda direita: pelo lado direito já não cabe, vai pela esquerda
    const chosen = chooseEscape(towerAt(1), new Player().hitbox(), [200.0, 60.0]);
    expect(chosen?.[0]).toBe("left");
    const x = (chosen as [string, readonly [number, number]])[1][0];
    expect(x).toBeGreaterThanOrEqual(-C.MAX_PLAYER_X);
    expect(x).toBeLessThanOrEqual(C.MAX_PLAYER_X);
  });

  it("a torre larga sem lado livre devolve null", () => {
    const entity = towerAt(0, 2 * C.MAX_PLAYER_X); // bloqueia a largura útil inteira
    expect(chooseEscape(entity, new Player().hitbox(), [200.0, 60.0])).toBeNull();
  });
});

// ---------------------------------------------------- abertura didática
describe("abertura didática", () => {
  it("apresenta uma coisa por vez e nada antes da hora", () => {
    const run = new FlightRun(amazonia, "normal", { seed: SEED, intro: true, focus: false });
    run.invincible = true;
    const lessons: unknown[] = [];
    for (let i = 0; i < 30 * C.FPS; i++) {
      run.update(DT, 0, 0, [0.0, 0.0]);
      lessons.push(
        ...run
          .takeEvents()
          .filter(([name]) => name === "lesson")
          .map(([, data]) => data),
      );
      for (const entity of run.world.entities) {
        if (entity.spec !== null && !entity.lesson) {
          expect(run.world.distance + entity.z).toBeGreaterThanOrEqual(run.world.introUntil);
        }
      }
    }
    expect(lessons).toEqual(["waste", "low", "gate", "tower"]);
  });

  it("sem abertura não há legendas de lição", () => {
    const run = new FlightRun(amazonia, "normal", { seed: SEED, intro: false, focus: false });
    run.invincible = true;
    const lessons: string[] = [];
    for (let i = 0; i < 30 * C.FPS; i++) {
      run.update(DT, 0, 0, [0.0, 0.0]);
      lessons.push(
        ...run
          .takeEvents()
          .map(([name]) => name)
          .filter((name) => name === "lesson"),
      );
    }
    expect(lessons).toEqual([]);
  });
});

// ------------------------------------------------------ medida de movimento
describe("medida de movimento e resumo", () => {
  it("soma alcance e tempo em ação", () => {
    const run = makeRun("amazonia", "normal");
    run.recordMovement(DT, [-1.0, 0.0]);
    for (let i = 1; i <= 60; i++) run.recordMovement(DT, [-1.0 + (2.0 * i) / 60, 0.0]);
    expect(run.travel).toBeCloseTo(1.0, 6);
    expect(run.activeTime).toBeCloseTo(1.0, 6);
  });

  it("o resumo do voo tem as chaves do histórico", () => {
    const summary = makeRun("amazonia", "normal").summary();
    for (const key of ["fase", "modo", "foco_acertos", "foco_total", "movimento_s", "alcances", "semente"]) {
      expect(summary).toHaveProperty(key);
    }
    expect(summary["fase"]).toBe("amazonia");
    expect(summary["modo"]).toBe("normal");
  });
});

// ------------------------------------------------------ recuperação ativa
describe("recuperação ativa", () => {
  it("move o progresso compartilhado, mas não a velocidade nem o progresso de sorteio", () => {
    const run = new FlightRun(amazonia, "dificil", { rng: createRng(11), cityRestoration: 12.0 });
    const beforeSpeed = run.speed;
    const beforeSpawn = run.world.spawnRestoration;
    const beforeResources = { ...run.resources };
    const beforeScore = run.score;

    run.addActiveRecovery(15.0);

    expect(run.restoration).toBe(27.0);
    expect(run.world.visual).toBe(12.0); // o desenho alcança por easeVisual()
    expect(run.world.spawnRestoration).toBe(beforeSpawn);
    expect(run.speed).toBe(beforeSpeed);
    expect(run.resources).toEqual(beforeResources);
    expect(run.score).toBe(beforeScore);
  });

  it("a coleta acelera a recuperação e mantém o ganho de velocidade separado", () => {
    const run = new FlightRun(amazonia, "normal", { rng: createRng(12) });
    run.addActiveRecovery(10.0);
    const afterPassive = run.restoration;
    const passiveSpeed = run.speed;

    run.collectWaste(new Entity(800.0, 0.0, "waste", 20.0, WASTE_KEYS[0] as string));

    expect(run.restoration).toBe(afterPassive + C.NORMAL_RESTORATION_PER_TRASH);
    expect(run.world.spawnRestoration).toBe(C.START_RESTORATION + C.NORMAL_RESTORATION_PER_TRASH);
    expect(run.speed).toBeGreaterThan(passiveSpeed); // só a rampa local ganha acelera o avião
    expect(run.resources[WASTE_KEYS[0] as string]).toBeGreaterThan(0);
    expect(run.score).toBeGreaterThan(0);
  });

  it("tutorial ou voo sem sorteio não ganha recuperação ativa", () => {
    const run = new FlightRun(amazonia, "normal", { spawnEnabled: false });
    const before = run.restoration;
    run.addActiveRecovery(60.0);
    expect(run.restoration).toBe(before);
  });

  it("muda a paisagem visual sem mudar a parcela de ameaças solares", () => {
    const run = new FlightRun(amazonia, "normal", { rng: createRng(13), cityRestoration: C.START_RESTORATION });
    const world = run.world;
    world.addRestoration(70.0, false);
    world.easeVisual(60.0);

    expect(world.solarShare()).toBeGreaterThan(0.0); // a transformação visível da cidade continua
    expect(world.spawnSolarShare()).toBe(0.0);
    expect(world.spawnIsSolar(1000.0)).toBe(false); // recuperação passiva nunca escolhe ameaças solares
  });

  it("na cidade completa a recuperação passiva não dá a terceira estrela", () => {
    const parts = Object.fromEntries(Object.keys(amazonia.requiredParts).map((p) => [p, 1]));
    const run = new FlightRun(amazonia, "normal", { parts, cityRestoration: 100.0, startingStars: 2 });

    run.addActiveRecovery(30.0);

    expect(run.restoration).toBe(100.0);
    expect(run.stars).toBe(2);
    expect(run.complete).toBe(false);
    expect(run.takeEvents().some(([name]) => name === "star" || name === "complete")).toBe(false);

    run.collectWaste(new Entity(800.0, 0.0, "waste", 20.0, WASTE_KEYS[0] as string));
    expect(run.stars).toBe(3);
    expect(run.takeEvents()).toContainEqual(["star", 3]);
  });
});

// ------------------------------------------------- progressão entre voos
describe("progressão entre voos", () => {
  it("a cidade em 100 não encerra a repetição nem repete estrelas existentes", () => {
    const run = new FlightRun(amazonia, "normal", { rng: createRng(4), cityRestoration: 100, startingStars: 2 });
    run.player.maneuver = null;
    run.world.entities.length = 0;
    run.world.spawnPattern = () => {};

    expect(run.restoration).toBe(100);
    expect(run.stars).toBe(2);
    expect(run.complete || run.finished).toBe(false);
    run.addRestoration(1);
    expect(run.stars).toBe(2);
    expect(run.complete).toBe(false);
    expect(run.takeEvents().some(([name]) => name === "star" || name === "complete")).toBe(false);
  });

  it("a cidade em 100 pode dar a estrela das peças sem completar de novo", () => {
    const parts = Object.fromEntries(Object.keys(amazonia.requiredParts).map((p) => [p, 1]));
    const run = new FlightRun(amazonia, "dificil", { parts, cityRestoration: 100, startingStars: 2, seed: 1 });
    run.addRestoration(1);
    const events = run.takeEvents();
    expect(run.stars).toBe(3);
    expect(events).toContainEqual(["star", 3]);
    expect(run.complete).toBe(false);
    expect(events.some(([name]) => name === "complete")).toBe(false);
  });

  it("o bônus da cidade não acelera a rampa local de velocidade", () => {
    const normal = makeRun("amazonia", "normal");
    normal.collectWaste(new Entity(800, 0, "waste", 20, WASTE_KEYS[0] as string));
    expect(normal.localRestoration).toBe(C.START_RESTORATION + C.NORMAL_SPEED_RESTORATION_PER_TRASH);
    expect(normal.restoration).toBe(C.START_RESTORATION + C.NORMAL_RESTORATION_PER_TRASH);

    const difficult = makeRun("amazonia", "dificil");
    difficult.collectWaste(new Entity(800, 0, "waste", 20, WASTE_KEYS[0] as string));
    expect(difficult.localRestoration).toBe(C.START_RESTORATION + C.DIFFICULT_SPEED_RESTORATION_PER_TRASH);
    expect(difficult.restoration).toBe(C.START_RESTORATION + C.RESTORATION_PER_TRASH);
  });
});

// ----------------------------------------------------- semente e sessão
function sessionRun(options: ConstructorParameters<typeof FlightRun>[2] = {}): FlightRun {
  return new FlightRun(amazonia, "normal", { intro: false, focus: false, ...options });
}

describe("semente e sessão", () => {
  it("uma semente explícita reproduz a rota", () => {
    const signature = (run: FlightRun): unknown[] => run.world.entities.map((e) => [e.z, e.x, e.kind, e.sprite]);
    const first = sessionRun({ seed: 31821 });
    const second = sessionRun({ seed: 31821 });
    expect(signature(first)).toEqual(signature(second));
    expect(first.seed).toBe(31821);
    expect(second.seed).toBe(31821);
    expect(signature(sessionRun({ seed: 31822 }))).not.toEqual(signature(first));
  });

  it("a semente comunitária nomeia a região e inclina sem remover os outros obstáculos", () => {
    const seed = 20261025;
    const amazon = sessionRun({ seed, communityChallenge: true });
    const caatinga = new FlightRun(BIOMES["caatinga"] as Biome, "normal", {
      seed,
      intro: false,
      focus: false,
      communityChallenge: true,
    });
    expect(amazon.world.challengeTheme?.key).toBe("encontro_das_aguas");
    expect(caatinga.world.challengeTheme?.key).toBe("pomares_do_sao_francisco");
    expect(amazon.world.challengeTheme?.decorations).toEqual(["river", "boat"]);
    const preferred = amazon.world.challengeTheme?.preferredObstacle;
    expect(amazon.world.chooseObstacleKind(0.1)).toBe(preferred);
    expect(amazon.world.chooseObstacleKind(0.99)).not.toBe(preferred);
    expect(sessionRun({ seed }).world.challengeTheme).toBeNull();
  });

  it("o método da hitbox bate com o auxiliar de física", () => {
    const entity = new Entity(500.0, -1, "waste", 36.0, "papel");
    expect(entity.hitbox()).toEqual(entityHitbox(entity));
  });

  it("a semente é registrada com rng injetado sem mudar a sequência do rng", () => {
    const leftRng = createRng(441);
    const rightRng = createRng(441);
    const left = sessionRun({ rng: leftRng });
    const right = sessionRun({ rng: rightRng });
    expect(left.seed).toBe(right.seed);
    expect(leftRng.getState()).toBe(441); // o rng injetado não avança
    const signature = (run: FlightRun): unknown[] => run.world.entities.map((e) => [e.z, e.x, e.kind]);
    expect(signature(left)).toEqual(signature(right));
    expect(signature(sessionRun({ seed: left.seed }))).toEqual(signature(left));
  });

  it("sem semente nem rng, voos diferentes recebem sementes de 32 bits", () => {
    const a = sessionRun();
    const b = sessionRun();
    for (const run of [a, b]) {
      expect(Number.isInteger(run.seed)).toBe(true);
      expect(run.seed).toBeGreaterThanOrEqual(0);
      expect(run.seed).toBeLessThan(2 ** 32);
    }
    expect(a.seed).not.toBe(b.seed);
  });

  it("uma sessão curta termina como resultado parcial, não como eliminação", () => {
    const run = sessionRun({ seed: 9, sessionLimitS: 120, exploration: true });
    run.invincible = true;
    // Reduz o relógio só para o teste exercitar a borda sem simular dois minutos.
    run.sessionLimitS = 1;
    for (let i = 0; i < 24; i++) {
      run.update(0.05);
      if (run.finished) break;
    }
    expect(run.finished && run.timeout).toBe(true);
    expect(run.interrupted).toBe(true);
    expect(run.complete || run.gameOver).toBe(false);
    expect(run.flightTime).toBeCloseTo(1.0, 9);
    expect(run.summary()["tempo_esgotado"]).toBe(1);
  });

  it("limites de sessão fora da lista são ignorados", () => {
    expect(sessionRun({ sessionLimitS: 120 }).sessionLimitS).toBe(120);
    expect(sessionRun({ sessionLimitS: 100 }).sessionLimitS).toBe(0);
  });

  it("a exploração rearma depois do último coração e continua contando erros", () => {
    const run = sessionRun({ seed: 15, exploration: true });
    run.lives = 1;
    run.takeHit();
    expect(run.hits).toBe(1);
    expect(run.lives).toBe(run.maxLives);
    expect(run.finished || run.gameOver).toBe(false);
    expect(run.events).toContainEqual(["exploration_continue", 1]);
  });

  it("o contador de coletas não conta os recursos de recompensa de meta", () => {
    const run = sessionRun({ seed: 73 });
    run.collectWaste(new Entity(500.0, 0, "waste", 36.0, "papel"));
    expect(run.wasteCollected).toBe(1);
    expect(run.resources["papel"]).toBe(4);
    expect(run.summary()["coletas"]).toBe(1);
  });

  it("a assistência previsível é fixada na decolagem e aparece no resumo", () => {
    const regular = sessionRun({ seed: 18 });
    const assisted = sessionRun({ seed: 18, predictableAssistance: true });
    expect(regular.maxLives).toBe(3);
    expect(assisted.maxLives).toBe(5);
    assisted.takeHit();
    expect(assisted.lives).toBe(4);
    expect(assisted.invulnerableTimer).toBe(2.0);
    expect(assisted.summary()["assistencia_previsivel"]).toBe(1);
  });

  it("o material preferido da meta só vale em desafio comunitário", () => {
    expect(
      sessionRun({ seed: 20261025, communityChallenge: true, missionPreferredWaste: "metal" }).missionPreferredWaste,
    ).toBe("metal");
    expect(sessionRun({ seed: 1, missionPreferredWaste: "metal" }).missionPreferredWaste).toBeNull();
    expect(
      sessionRun({ seed: 20261025, communityChallenge: true, missionPreferredWaste: "ouro" }).missionPreferredWaste,
    ).toBeNull();
  });
});
