// Paridade exata com o Python: compara o fixture exportado por
// tools/exportar_conteudo.py com os valores do módulo TS, campo a campo.
import { describe, expect, it } from "vitest";
import * as content from "./index";
import fixtureJson from "./__fixtures__/conteudo-python.json";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
const fixture = fixtureJson as unknown as Record<string, Record<string, Json>>;

/** snake_case -> camelCase (campos de NamedTuple viram campos camelCase no TS). */
function camel(name: string): string {
  return name.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

/**
 * Compara recursivamente. Chaves de dados (ex.: "cor_cabelo") existem iguais no TS;
 * só os nomes de campos de dataclass/NamedTuple são convertidos para camelCase.
 */
function compare(py: Json, ts: unknown, path: string, tolerance: number | null): void {
  if (Array.isArray(py)) {
    const lista = ts instanceof Set ? [...(ts as Set<unknown>)].sort() : ts;
    expect(Array.isArray(lista), `${path}: esperava lista`).toBe(true);
    const arr = lista as unknown[];
    expect(arr.length, `${path}: tamanho`).toBe(py.length);
    py.forEach((item, i) => compare(item, arr[i], `${path}[${i}]`, tolerance));
  } else if (py !== null && typeof py === "object") {
    expect(ts !== null && typeof ts === "object", `${path}: esperava objeto`).toBe(true);
    const obj = ts as Record<string, unknown>;
    expect(Object.keys(obj).length, `${path}: número de chaves`).toBe(Object.keys(py).length);
    for (const [key, value] of Object.entries(py)) {
      const tsKey = key in obj ? key : camel(key);
      expect(tsKey in obj, `${path}.${key}: faltando no TS (${tsKey})`).toBe(true);
      compare(value, obj[tsKey], `${path}.${key}`, tolerance);
    }
  } else if (typeof py === "number" && tolerance !== null) {
    expect(Math.abs((ts as number) - py), `${path}: ${String(ts)} != ${py}`).toBeLessThanOrEqual(tolerance);
  } else {
    expect(ts, path).toBe(py);
  }
}

// Tabelas que não são exportações com o mesmo nome no TS.
const derivadas: Record<string, () => unknown> = {
  PLANE_STATS_PADRAO: () => content.planeStats({}),
  SPRITES_POR_BIOMA: () =>
    Object.fromEntries(Object.entries(content.BIOMES).map(([k, b]) => [k, content.biomeSpriteNames(b)])),
};
// As curvas de reserva usam seno/cosseno: aceita diferença de arredondamento da libm.
const tolerancias: Record<string, number> = { BUILTIN_MANEUVERS: 1e-12 };

// config.py tem o próprio teste de paridade, em src/rules/config.test.ts.
const modulosDeConteudo = Object.entries(fixture).filter(([modulo]) => modulo !== "config");
const tabelas = modulosDeConteudo.flatMap(([modulo, nomes]) => Object.keys(nomes).map((nome) => [modulo, nome]));

describe("paridade com o Python", () => {
  it("o fixture cobre todos os módulos de conteúdo", () => {
    expect(modulosDeConteudo.map(([modulo]) => modulo)).toEqual([
      "items",
      "planes",
      "progress",
      "biomes",
      "story",
      "pilot",
    ]);
    expect(tabelas.length).toBeGreaterThan(50);
  });

  it.each(tabelas)("%s.%s", (modulo, nome) => {
    const py = (fixture[modulo as string] as Record<string, Json>)[nome as string] as Json;
    const derivada = derivadas[nome as string];
    const ts = derivada ? derivada() : (content as Record<string, unknown>)[nome as string];
    expect(ts, `${nome} não exportado pelo TS`).toBeDefined();
    compare(py, ts, nome as string, tolerancias[nome as string] ?? null);
  });
});

describe("normalizePilot", () => {
  it("completa com o padrão e prioriza a cadeira", () => {
    expect(content.normalizePilot(null)).toEqual(content.DEFAULT_PILOT);
    const r = content.normalizePilot({ cadeira: "sim", andador: "sim", pele: "sem_escolha", oculos: "xx" });
    expect(r["andador"]).toBe("nao");
    expect(r["oculos"]).toBe("nenhum");
    expect(r["pele"]).toBe("sem_escolha");
  });

  it("findOption cai na primeira opção", () => {
    expect(content.findOption(content.GLASSES, "nada").key).toBe("nenhum");
  });
});
