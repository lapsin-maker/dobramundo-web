/** Auxiliares compartilhados pelos testes das regras (equivalente ao conftest.py). */

import { BIOMES } from "../content";
import type { Biome } from "../content";
import { createRng } from "./rng";
import { FlightRun } from "./run";
import type { FlightRunOptions } from "./run";

export const DT = 1.0 / 60.0;

/** Voo determinístico; com clear=true, sem objetos (os testes os inserem à mão). */
export function makeRun(
  biome = "amazonia",
  mode = "dificil",
  options: FlightRunOptions & { clear?: boolean } = {},
): FlightRun {
  const { clear = true, ...rest } = options;
  const run = new FlightRun(BIOMES[biome] as Biome, mode, { rng: createRng(1), ...rest });
  run.player.maneuver = null;
  if (clear) {
    run.world.entities.length = 0;
    run.world.spawnPattern = () => {};
  }
  return run;
}

export function advance(run: FlightRun, seconds: number, ix = 0.0, iy = 0.0): void {
  const frames = Math.round(seconds / DT);
  for (let i = 0; i < frames; i++) run.update(DT, ix, iy);
}
