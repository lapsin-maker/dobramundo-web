import { describe, expect, it } from "vitest";
import { VILLAGE_UPGRADES } from "../content";
import { VILLAGE_SLOTS } from "./village";
import { VILLAGE_FRAME, neighbors, propBox, sceneItems, slotOf, toPercent } from "./villageScene";

describe("obras na cena da vila", () => {
  it("sem obras prontas e sem destaque não desenha nada", () => {
    expect(sceneItems([])).toEqual([]);
  });

  it("obra pronta aparece; as demais ficam de fora", () => {
    const items = sceneItems(["horta", "paineis"]);
    expect(items.map((i) => i.key).sort()).toEqual(["horta", "paineis"]);
    expect(items.every((i) => i.kind === "obra")).toBe(true);
    expect(items[0]?.label).toContain("pronta");
  });

  it("a obra em destaque ainda não construída vira fantasma; se já está pronta, continua obra", () => {
    const fantasma = sceneItems(["horta"], "cisterna").find((i) => i.key === "cisterna");
    expect(fantasma?.kind).toBe("fantasma");
    expect(fantasma?.label).toContain("ainda não construída");
    expect(sceneItems(["horta"], "horta").find((i) => i.key === "horta")?.kind).toBe("obra");
  });

  it("ordena do fundo para a frente pela base", () => {
    const todas = sceneItems(VILLAGE_UPGRADES.map((u) => u.key));
    expect(todas).toHaveLength(VILLAGE_UPGRADES.length);
    const bases = todas.map((i) => i.baseY);
    expect(bases).toEqual([...bases].sort((a, b) => a - b));
  });

  it("caixa da obra segue a conta do Python (horta: 450, 520, 72)", () => {
    // altura = max(112, int(72*1.55)) = 111 -> 112; largura = min(168, max(120, 2*450-8)) = 168
    const box = propBox([450, 520, 72]);
    expect(box).toEqual({ x: 366, y: 408, width: 168, height: 112 });
    const pct = toPercent(box);
    expect(pct.left).toBeCloseTo((366 / VILLAGE_FRAME.width) * 100);
    expect(pct.top).toBeCloseTo((408 / VILLAGE_FRAME.height) * 100);
  });

  it("obra perto da borda tem a largura limitada (telhado verde em x=100)", () => {
    // altura = int(90*1.55) = 139; largura = min(208, max(120, 2*100-8=192)) = 192
    const box = propBox([100, 430, 90]);
    expect(box.height).toBe(139);
    expect(box.width).toBe(192);
    expect(box.x).toBe(4);
  });

  it("todas as obras ficam dentro do quadro de 1100x650", () => {
    for (const upgrade of VILLAGE_UPGRADES) {
      const slot = slotOf(upgrade.key);
      expect(slot).not.toBeNull();
      const pct = toPercent(propBox(slot ?? [0, 0, 0]));
      expect(pct.left).toBeGreaterThanOrEqual(0);
      expect(pct.top).toBeGreaterThanOrEqual(0);
      expect(pct.left + pct.width).toBeLessThanOrEqual(100.0001);
      expect(pct.top + pct.height).toBeLessThanOrEqual(100.0001);
    }
  });

  it("usa a tabela de posições da vila", () => {
    expect(slotOf("horta")).toBe(VILLAGE_SLOTS["horta"]);
    expect(slotOf("inexistente")).toBeNull();
  });
});

describe("moradores com pedido", () => {
  it("sem pedidos registrados: três moradores com pedido em aberto, nas três posições", () => {
    const list = neighbors({});
    expect(list).toHaveLength(3);
    expect(list.every((n) => n.state === "solicitada" && n.pose === "pedido")).toBe(true);
    expect(list.map((n) => n.key)).toEqual(VILLAGE_UPGRADES.slice(0, 3).map((u) => u.key));
    expect(list.map((n) => n.person)).toEqual([0, 1, 2]);
    // primeiro morador: pés em (280, 516), caixa 68x90; balão 132 px acima
    expect(list[0]?.resident.left).toBeCloseTo(((280 - 34) / 1100) * 100);
    expect(list[0]?.resident.top).toBeCloseTo(((516 - 90) / 650) * 100);
    expect(list[0]?.bubble.top).toBeCloseTo(((516 - 132) / 650) * 100);
  });

  it("ao entregar uma obra, os pedidos avançam sem trocar os moradores de lugar", () => {
    const antes = neighbors({});
    const depois = neighbors({ ponto_troca: "concluida" });
    expect(depois.map((n) => n.key)).toEqual(VILLAGE_UPGRADES.slice(1, 4).map((u) => u.key));
    expect(depois.map(({ person, resident }) => ({ person, resident }))).toEqual(
      antes.map(({ person, resident }) => ({ person, resident })),
    );
  });

  it("pedidos atendidos só completam a vaga quando faltam pedidos em aberto", () => {
    const keys = VILLAGE_UPGRADES.map((u) => u.key);
    const todos = Object.fromEntries(keys.map((k) => [k, "concluida"]));
    const todosFelizes = neighbors(todos);
    expect(todosFelizes.map((n) => n.person)).toEqual([0, 1, 2]);
    expect(todosFelizes.every((n) => n.state === "concluida" && n.pose === "feliz")).toBe(true);

    const quase = { ...todos, [keys[5] ?? ""]: "solicitada" };
    const misto = neighbors(quase);
    expect(misto.map((n) => n.person)).toEqual([0, 1, 2]);
    expect(misto.map((n) => n.pose)).toEqual(["pedido", "feliz", "feliz"]);
    expect(misto[0]?.key).toBe(keys[5]);
    expect(misto[0]?.state).toBe("solicitada");
    expect(misto.slice(1).every((n) => n.state === "concluida")).toBe(true);
  });

  it("o rótulo para leitor de tela traz o pedido", () => {
    expect(neighbors({})[0]?.label).toContain("Podemos separar os materiais?");
  });
});
