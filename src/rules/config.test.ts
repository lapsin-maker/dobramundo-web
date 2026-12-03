import { describe, expect, it } from "vitest";
import fixture from "../content/__fixtures__/conteudo-python.json";
import * as config from "./config";

// Paridade com config.py: o fixture é gerado por tools/exportar_conteudo.py a partir do repo Python.
const python = fixture.config as Record<string, unknown>;
const typescript = config as Record<string, unknown>;

function plain(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value)) as unknown;
}

describe("config.ts × config.py", () => {
  it("exporta as mesmas constantes", () => {
    expect(Object.keys(typescript).sort()).toEqual(Object.keys(python).sort());
  });

  // Números com tolerância de 1e-12: seno e cosseno do JS e do Python podem diferir na última casa.
  function expectSame(actual: unknown, expected: unknown): void {
    if (typeof expected === "number") {
      expect(typeof actual).toBe("number");
      expect(actual as number).toBeCloseTo(expected, 12);
    } else if (Array.isArray(expected)) {
      expect(Array.isArray(actual)).toBe(true);
      expect((actual as unknown[]).length).toBe(expected.length);
      expected.forEach((item, index) => expectSame((actual as unknown[])[index], item));
    } else {
      expect(actual).toEqual(expected);
    }
  }

  it.each(Object.keys(python))("%s tem o mesmo valor", (name) => {
    expectSame(plain(typescript[name]), python[name]);
  });
});
