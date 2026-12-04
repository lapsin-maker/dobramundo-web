import { describe, expect, it } from "vitest";
import { QualityGovernor } from "./quality";

describe("QualityGovernor", () => {
  it("mantém a qualidade quando o aparelho acompanha", () => {
    const governor = new QualityGovernor(10, 1 / 30, 0);
    const results = Array.from({ length: 30 }, () => governor.sample(1 / 60));
    expect(results.every((r) => r === null)).toBe(true);
    expect(governor.level).toBe("alta");
  });

  it("primeiro desliga o acabamento a lápis (média) e, se ainda for lento, baixa de vez", () => {
    const governor = new QualityGovernor(10, 1 / 30, 0);
    const results = Array.from({ length: 40 }, () => governor.sample(1 / 15));
    expect(results.filter((r) => r !== null)).toEqual(["media", "baixa"]);
    expect(results[9]).toBe("media");
    expect(results[19]).toBe("baixa");
    expect(governor.level).toBe("baixa");
  });

  it("para na média se o aparelho passa a acompanhar sem o acabamento", () => {
    const governor = new QualityGovernor(10, 1 / 30, 0);
    for (let i = 0; i < 10; i++) governor.sample(1 / 15);
    expect(governor.level).toBe("media");
    const results = Array.from({ length: 30 }, () => governor.sample(1 / 60));
    expect(results.every((r) => r === null)).toBe(true);
    expect(governor.level).toBe("media");
  });

  it("ignora os quadros de aquecimento (compilação de shaders e carga de modelos)", () => {
    const governor = new QualityGovernor(10, 1 / 30, 20);
    const warm = Array.from({ length: 20 }, () => governor.sample(0.2));
    expect(warm.every((r) => r === null)).toBe(true);
    const after = Array.from({ length: 10 }, () => governor.sample(1 / 60));
    expect(after.every((r) => r === null)).toBe(true);
  });

  it("ignora amostras inválidas", () => {
    const governor = new QualityGovernor(2, 1 / 30, 0);
    expect(governor.sample(0)).toBeNull();
    expect(governor.sample(Number.NaN)).toBeNull();
    expect(governor.sample(1)).toBeNull();
    expect(governor.sample(1)).toBe("media");
  });
});
