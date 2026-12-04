import { describe, expect, it } from "vitest";
import { DwellMenu, axesToPointer } from "./dwell";
import type { DwellButton, Pointer } from "./dwell";

const button = (key: string, x = 0, y = 0, enabled = true): DwellButton => ({
  key,
  rect: { x, y, w: 100, h: 60 },
  enabled,
});

function run(menu: DwellMenu, ticks: number, pointer: Pointer | null, buttons: DwellButton[], dwell = 1.2): string[] {
  const hits: string[] = [];
  for (let i = 0; i < ticks; i++) {
    const hit = menu.update(0.05, pointer, buttons, dwell);
    if (hit !== null) hits.push(hit);
  }
  return hits;
}

describe("permanência (tests/test_controle.py)", () => {
  it("aciona uma vez por entrada", () => {
    const menu = new DwellMenu();
    const buttons = [button("a")];
    expect(run(menu, 30, [50, 30], buttons)).toEqual(["a"]); // 1,5 s parado: um acionamento só
    run(menu, 12, [500, 500], buttons); // sai por 0,6 s (mais que a tolerância): rearma
    expect(run(menu, 30, [50, 30], buttons)).toEqual(["a"]);
  });

  it("tolera tremor e saída breve", () => {
    const menu = new DwellMenu();
    const buttons = [button("a")];
    const hits: string[] = [];
    hits.push(...run(menu, 12, [50, 30], buttons)); // 0,6 s dentro
    hits.push(...run(menu, 6, [120, 30], buttons)); // 20 px fora da borda: ainda vale (margem do botão em seleção)
    hits.push(...run(menu, 4, [500, 500], buttons)); // 0,2 s fora: a contagem espera
    hits.push(...run(menu, 6, [50, 30], buttons));
    expect(hits).toEqual(["a"]); // 0,6 + 0,3 + 0,3 = 1,2 s de permanência
  });

  it("botão desabilitado não aciona", () => {
    const menu = new DwellMenu();
    expect(run(menu, 40, [50, 30], [button("a", 0, 0, false)], 1)).toEqual([]);
  });

  it("sair por mais que a tolerância zera a contagem", () => {
    const menu = new DwellMenu();
    const buttons = [button("a")];
    run(menu, 20, [50, 30], buttons); // 1,0 s
    run(menu, 12, [500, 500], buttons); // 0,6 s fora
    expect(run(menu, 10, [50, 30], buttons)).toEqual([]); // recomeça do zero: 0,5 s
  });

  it("sem rastreamento (ponteiro nulo) a contagem espera e depois zera", () => {
    const menu = new DwellMenu();
    const buttons = [button("a")];
    run(menu, 20, [50, 30], buttons);
    run(menu, 6, null, buttons); // 0,3 s sem ponteiro: espera
    expect(menu.hover).toBe("a");
    run(menu, 10, null, buttons); // passa da tolerância: zera
    expect(menu.hover).toBeNull();
    expect(menu.dwell).toBe(0);
  });

  it("o progresso do anel vai de 0 a 1 enquanto a permanência corre", () => {
    const menu = new DwellMenu();
    const buttons = [button("a")];
    run(menu, 10, [50, 30], buttons, 2); // 0,5 s de 2 s
    expect(menu.progress(2)).toBeCloseTo(0.25, 1);
    run(menu, 40, [50, 30], buttons, 2);
    expect(menu.progress(2)).toBe(0); // acionou: o anel zera até sair do botão
  });

  it("ir direto a outro botão começa a contar o novo", () => {
    const menu = new DwellMenu();
    const buttons = [button("a", 0, 0), button("b", 300, 0)];
    expect(run(menu, 30, [50, 30], buttons)).toEqual(["a"]);
    expect(run(menu, 30, [350, 30], buttons)).toEqual(["b"]);
  });
});

describe("cursor corporal", () => {
  it("o centro dos eixos é o centro da janela e os extremos chegam às bordas", () => {
    expect(axesToPointer(0, 0, 1280, 720)).toEqual([640, 360]);
    expect(axesToPointer(1, 0, 1280, 720)).toEqual([1279, 360]);
    expect(axesToPointer(-1, 0, 1280, 720)).toEqual([0, 360]);
    expect(axesToPointer(0, 1, 1280, 720)).toEqual([640, 0]);
    expect(axesToPointer(0, -1, 1280, 720)).toEqual([640, 719]);
  });
});
