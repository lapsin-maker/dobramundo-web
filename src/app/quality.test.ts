import { describe, expect, it } from "vitest";
import { QualityGovernor } from "./quality";

describe("QualityGovernor", () => {
  it("mantém a qualidade quando o aparelho acompanha", () => {
    const governor = new QualityGovernor(10);
    const results = Array.from({ length: 30 }, () => governor.sample(1 / 60));
    expect(results.every((r) => r === null)).toBe(true);
  });

  it("baixa a qualidade uma única vez quando os quadros são lentos", () => {
    const governor = new QualityGovernor(10);
    const results = Array.from({ length: 30 }, () => governor.sample(1 / 15));
    expect(results.filter((r) => r === "baixa")).toHaveLength(1);
    expect(results[9]).toBe("baixa");
  });

  it("ignora amostras inválidas", () => {
    const governor = new QualityGovernor(2);
    expect(governor.sample(0)).toBeNull();
    expect(governor.sample(Number.NaN)).toBeNull();
    expect(governor.sample(1)).toBeNull();
    expect(governor.sample(1)).toBe("baixa");
  });
});
