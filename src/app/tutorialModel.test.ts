import { describe, expect, it } from "vitest";
import { BIOMES } from "../content";
import { PLAYER_Z, REST_ALTITUDE } from "../rules/config";
import { FlightRun } from "../rules";
import { createRng } from "../rules/rng";
import {
  DOWN_TARGET,
  MOVE_DISTANCE,
  OBSTACLE_APPROACH_Z,
  PRACTICE_STEPS,
  Rehearsal,
  SIDE_TARGET,
  SUCCESS_S,
  UP_TARGET,
  prepareRehearsalRun,
  targetReached,
  trialAction,
} from "./tutorialModel";
import type { TrialEntity } from "./tutorialModel";

const DT = 1 / 60;
const ORIGIN: [number, number] = [0, REST_ALTITUDE];
const plane = (x: number, y: number) => ({ x, y });
const trial = (over: Partial<TrialEntity> = {}): TrialEntity => ({
  z: 300,
  collected: false,
  hit: false,
  passed: false,
  ...over,
});

function makeRehearsal(): { run: FlightRun; rehearsal: Rehearsal } {
  const biome = BIOMES["amazonia"];
  if (biome === undefined) throw new Error("sem Amazônia");
  const run = new FlightRun(biome, "normal", { rng: createRng(1), spawnEnabled: false, focus: false });
  prepareRehearsalRun(run);
  return { run, rehearsal: new Rehearsal(run, biome) };
}

/** Voa com as setas até o passo ser cumprido (ou estourar o tempo). */
function flyUntilSuccess(run: FlightRun, rehearsal: Rehearsal, ix: number, iy: number, seconds = 20): boolean {
  for (let t = 0; t < seconds; t += DT) {
    run.update(DT, ix, iy);
    if (rehearsal.check()) return true;
  }
  return false;
}

describe("limiares do Python", () => {
  it("tem os cinco passos, na ordem", () => {
    expect(PRACTICE_STEPS.map((s) => s.kind)).toEqual(["move", "collect", "up", "down", "side"]);
    expect([MOVE_DISTANCE, UP_TARGET, DOWN_TARGET, SIDE_TARGET, SUCCESS_S]).toEqual([36, 120, 60, 112, 0.65]);
  });

  it("mover: 36 unidades em x ou em y", () => {
    expect(targetReached("move", plane(35, REST_ALTITUDE), ORIGIN, null)).toBe(false);
    expect(targetReached("move", plane(36, REST_ALTITUDE), ORIGIN, null)).toBe(true);
    expect(targetReached("move", plane(0, REST_ALTITUDE - 36), ORIGIN, null)).toBe(true);
  });

  it("pegar o papel: só depois de coletado", () => {
    expect(targetReached("collect", plane(0, 0), ORIGIN, trial())).toBe(false);
    expect(targetReached("collect", plane(0, 0), ORIGIN, trial({ collected: true }))).toBe(true);
    expect(targetReached("collect", plane(0, 0), ORIGIN, null)).toBe(false);
  });

  it("por cima, por baixo e de lado: só se passou sem bater e na altura ou posição certa", () => {
    const passed = trial({ passed: true });
    expect(targetReached("up", plane(0, UP_TARGET), ORIGIN, passed)).toBe(true);
    expect(targetReached("up", plane(0, UP_TARGET - 1), ORIGIN, passed)).toBe(false);
    expect(targetReached("down", plane(0, DOWN_TARGET), ORIGIN, passed)).toBe(true);
    expect(targetReached("down", plane(0, DOWN_TARGET + 1), ORIGIN, passed)).toBe(false);
    expect(targetReached("side", plane(-SIDE_TARGET, 0), ORIGIN, passed)).toBe(true);
    expect(targetReached("side", plane(SIDE_TARGET - 1, 0), ORIGIN, passed)).toBe(false);
    expect(targetReached("up", plane(0, 150), ORIGIN, trial({ passed: true, hit: true }))).toBe(false);
    expect(targetReached("up", plane(0, 150), ORIGIN, trial())).toBe(false);
  });

  it("tentar de novo: papel que passou, obstáculo que passou ou que bateu", () => {
    expect(trialAction("collect", plane(0, 0), ORIGIN, trial({ z: PLAYER_Z + 9 }))).toBe("replace");
    expect(trialAction("collect", plane(0, 0), ORIGIN, trial({ z: PLAYER_Z + 50 }))).toBe("none");
    expect(trialAction("up", plane(0, 60), ORIGIN, trial({ passed: true }))).toBe("replace");
    expect(trialAction("up", plane(0, 60), ORIGIN, trial({ z: PLAYER_Z - 31, passed: true, hit: true }))).toBe(
      "replace",
    );
    expect(trialAction("up", plane(0, 60), ORIGIN, trial({ z: PLAYER_Z + 100 }))).toBe("none");
    expect(trialAction("up", plane(0, UP_TARGET), ORIGIN, trial({ passed: true }))).toBe("success");
  });
});

describe("ensaio sobre o voo das regras", () => {
  it("começa parado no meio, sem objetos, e sem vidas em jogo", () => {
    const { run, rehearsal } = makeRehearsal();
    expect(run.invincible).toBe(true);
    expect(run.world.entities).toHaveLength(0);
    expect(run.player.y).toBe(REST_ALTITUDE);
    expect(rehearsal.step.kind).toBe("move");
  });

  it("percorre os cinco passos voando", () => {
    const { run, rehearsal } = makeRehearsal();
    // 1. mover
    expect(flyUntilSuccess(run, rehearsal, 1, 0)).toBe(true);
    expect(rehearsal.tick(SUCCESS_S + 0.01)).toBe(true);
    expect(rehearsal.advance()).toBe(true);
    // 2. papel (na faixa da direita)
    expect(rehearsal.step.kind).toBe("collect");
    expect(rehearsal.trial?.x).toBeGreaterThan(0);
    expect(flyUntilSuccess(run, rehearsal, 1, 0)).toBe(true);
    expect(rehearsal.advance()).toBe(true);
    // 3. por cima
    expect(rehearsal.step.kind).toBe("up");
    expect(rehearsal.trial?.z).toBe(PLAYER_Z + OBSTACLE_APPROACH_Z);
    expect(flyUntilSuccess(run, rehearsal, 0, 1)).toBe(true);
    expect(run.world.entities).toHaveLength(0);
    expect(rehearsal.advance()).toBe(true);
    // 4. por baixo
    expect(rehearsal.step.kind).toBe("down");
    expect(flyUntilSuccess(run, rehearsal, 0, -1)).toBe(true);
    expect(rehearsal.advance()).toBe(true);
    // 5. de lado
    expect(rehearsal.step.kind).toBe("side");
    expect(flyUntilSuccess(run, rehearsal, 1, 0)).toBe(true);
    expect(rehearsal.advance()).toBe(false);
    expect(run.lives).toBe(run.maxLives);
    expect(run.hits).toBe(0);
  });

  it("errar não custa vida: o obstáculo volta ao começo e dá para tentar de novo", () => {
    const { run, rehearsal } = makeRehearsal();
    expect(rehearsal.advance()).toBe(true);
    expect(rehearsal.advance()).toBe(true);
    expect(rehearsal.step.kind).toBe("up");
    const entity = rehearsal.trial;
    expect(entity).not.toBeNull();
    // parado no meio, o avião (altura de repouso) bate no obstáculo baixo e ele é reposto
    let replaced = false;
    for (let t = 0; t < 20 && !replaced; t += DT) {
      run.update(DT, 0, 0);
      expect(rehearsal.check()).toBe(false);
      if ((entity?.z ?? 0) > PLAYER_Z + OBSTACLE_APPROACH_Z - 20 && t > 1) replaced = true;
    }
    expect(replaced).toBe(true);
    expect(run.lives).toBe(run.maxLives);
    expect(run.gameOver).toBe(false);
    // na segunda tentativa, subindo, passa
    expect(flyUntilSuccess(run, rehearsal, 0, 1)).toBe(true);
  });

  it("o retorno visual não se repete enquanto dura", () => {
    const { run, rehearsal } = makeRehearsal();
    expect(flyUntilSuccess(run, rehearsal, 1, 0)).toBe(true);
    expect(rehearsal.check()).toBe(false);
    expect(rehearsal.tick(SUCCESS_S / 2)).toBe(false);
    expect(rehearsal.tick(SUCCESS_S)).toBe(true);
    expect(rehearsal.tick(1)).toBe(false);
  });
});
