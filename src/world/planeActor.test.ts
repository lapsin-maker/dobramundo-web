import { Box3, DataTexture, LineSegments, Mesh } from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MANEUVERS, MANEUVER_STYLES, PLANE_KEYS, START_MANEUVER } from "../content";
import { MAX_ALTITUDE, MAX_ROLL_DEG, MAX_VERTICAL_SPEED, MIN_ALTITUDE, PLAYER_Z } from "../rules/config";
import { makeRun } from "../rules/testHelpers";
import { cameraSetup, projectWorld } from "./coords";
import { PlaneActor } from "./planeActor";
import { DEFAULT_PLANE_LOOK } from "./sceneConfig";

const setup = cameraSetup(1100, 650);
const nadir = Math.PI / 2; // ponto mais baixo do balanço

/** Mede os vértices visíveis do avião, sem o rastro nem o escudo translúcido. */
function checkClearance(actor: PlaneActor): void {
  actor.group.updateMatrixWorld(true);
  const box = new Box3();
  actor.group.traverseVisible((part) => {
    if (!(part instanceof Mesh || part instanceof LineSegments) || part.material.transparent) return;
    expect(part.material.depthTest).toBe(true);
    box.expandByObject(part, true);
  });
  expect(box.isEmpty()).toBe(false);
  expect(box.min.y).toBeGreaterThan(actor.shadow.position.y);
}

describe("voo rasante", () => {
  let gradient: DataTexture;
  let actor: PlaneActor;

  beforeEach(() => {
    gradient = new DataTexture();
    actor = new PlaneActor(gradient);
  });

  afterEach(() => {
    actor.dispose();
    gradient.dispose();
  });

  it("mantém as duas asas da aquarela fora da água sem deslocar nem encolher o alvo na tela", () => {
    const run = makeRun();
    const p = run.player;
    p.x = -170;
    p.camX = -54;
    p.y = MIN_ALTITUDE;
    for (const height of [300, 600, 840]) {
      actor.setPaintedSprite({ width: 650, height } as HTMLCanvasElement);
      for (const calm of [false, true]) {
        actor.setCalm(calm);
        for (const roll of [-MAX_ROLL_DEG, 0, MAX_ROLL_DEG]) {
          for (const vy of [-MAX_VERTICAL_SPEED, MAX_VERTICAL_SPEED]) {
            p.roll = roll;
            p.vy = vy;
            actor.update(run, nadir);
            checkClearance(actor);
            const { position, scale } = actor.group;
            const center = projectWorld(setup, p.camX, position.x, position.y, -position.z);
            const expected = projectWorld(setup, p.camX, p.x, MIN_ALTITUDE - (calm ? 0 : 3), PLAYER_Z);
            expect(center.x).toBeCloseTo(expected.x);
            expect(center.y).toBeCloseTo(expected.y);
            expect(scale.x / -position.z).toBeCloseTo(1 / PLAYER_Z, 8);
            expect(actor.shadow.position.x).toBe(p.x);
            expect(p.y).toBe(MIN_ALTITUDE);
          }
        }
      }
    }
    p.y = MAX_ALTITUDE;
    actor.update(run, nadir);
    expect(actor.group.position.z).toBe(-PLAYER_Z);
    expect(actor.group.scale.x).toBe(1);
  });

  it("protege asas, quilha e piloto de todas as dobraduras em curva e na saída do mergulho", () => {
    const run = makeRun();
    run.player.y = MIN_ALTITUDE;
    for (const model of PLANE_KEYS) {
      actor.setLook({ ...DEFAULT_PLANE_LOOK, model }, {});
      for (const roll of [-MAX_ROLL_DEG, MAX_ROLL_DEG]) {
        run.player.roll = roll;
        for (const vy of [-MAX_VERTICAL_SPEED, MAX_VERTICAL_SPEED]) {
          run.player.vy = vy;
          actor.update(run, nadir);
          checkClearance(actor);
        }
      }
    }
  });

  it.each(["aquarela", "dobradura"])("não mergulha na decolagem nem nas manobras (%s)", (kind) => {
    if (kind === "aquarela") actor.setPaintedSprite({ width: 640, height: 500 } as HTMLCanvasElement);
    const run = makeRun("amazonia", "normal", { maneuvers: MANEUVERS });
    const p = run.player;
    p.y = MIN_ALTITUDE;
    p.roll = MAX_ROLL_DEG;
    for (const [name, style] of Object.entries(MANEUVER_STYLES)) {
      p.startManeuver(name);
      for (const phase of [0, 0.125, 0.25, 0.5, 0.75, 0.875]) {
        p.maneuverTime = phase * style.duration;
        actor.update(run, nadir);
        checkClearance(actor);
        if (name === START_MANEUVER && phase === 0) expect(-actor.shadow.position.z).toBeLessThan(PLAYER_Z);
      }
    }
  });
});
