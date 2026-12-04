import { describe, expect, it } from "vitest";
import { MAX_DT } from "../rules";
import { FixedStepper, STEP_S } from "./stepper";

describe("FixedStepper", () => {
  it("o passo é 1/60 s", () => {
    expect(STEP_S).toBeCloseTo(1 / 60, 12);
  });

  it("a 60 Hz dá um passo por quadro, sem acumular erro", () => {
    const stepper = new FixedStepper();
    let total = 0;
    for (let i = 0; i < 600; i++) total += stepper.advance(1 / 60);
    expect(total).toBe(600);
  });

  it("a 144 Hz dá no máximo um passo por quadro e a média fecha em 60 por segundo", () => {
    const stepper = new FixedStepper();
    let total = 0;
    for (let i = 0; i < 1440; i++) {
      const steps = stepper.advance(1 / 144);
      expect(steps).toBeLessThanOrEqual(1);
      total += steps;
    }
    expect(Math.abs(total - 600)).toBeLessThanOrEqual(1);
  });

  it("a 30 Hz dá dois passos por quadro", () => {
    const stepper = new FixedStepper();
    expect(stepper.advance(1 / 30)).toBe(2);
  });

  it("limita o quadro a MAX_DT (aba parada não dá salto)", () => {
    const stepper = new FixedStepper();
    const steps = stepper.advance(10);
    expect(steps).toBe(Math.floor(MAX_DT / STEP_S + 1e-9));
    expect(steps * STEP_S).toBeLessThanOrEqual(MAX_DT + 1e-9);
  });

  it("ignora tempo negativo, zero ou inválido", () => {
    const stepper = new FixedStepper();
    expect(stepper.advance(-1)).toBe(0);
    expect(stepper.advance(0)).toBe(0);
    expect(stepper.advance(Number.NaN)).toBe(0);
  });

  it("reset descarta o que sobrou", () => {
    const stepper = new FixedStepper();
    stepper.advance(0.01);
    expect(stepper.remainder).toBeGreaterThan(0);
    stepper.reset();
    expect(stepper.remainder).toBe(0);
  });
});
