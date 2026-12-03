/** Assentamento do voo no perfil (parte pura; a persistência em disco fica fora). */

import { describe, expect, it } from "vitest";
import * as C from "./config";
import { applyRun } from "./settlement";
import type { SettlementProfile } from "./settlement";
import { makeRun } from "./testHelpers";

function profile(): SettlementProfile {
  return {
    recursos: { papel: 0, plastico: 0, metal: 0, vidro: 0 },
    pontos: 0,
    voos: 0,
    voosFase: {},
    transformacaoCidades: {},
    historico: [],
    controle: "tronco_pe",
    estrelas: {},
    recordes: {},
  };
}

describe("applyRun", () => {
  it("a recuperação passiva é gravada só como progresso da cidade", () => {
    const p = profile();
    const run = makeRun("amazonia", "dificil", { clear: false });
    run.addActiveRecovery(20.0);
    const before = { ...run.resources };

    applyRun(p, run);

    expect(p.transformacaoCidades["amazonia"]).toBe(run.restoration);
    expect(p.recursos).toEqual(before);
    expect(p.pontos).toBe(0);
  });

  it("o assentamento parcial guarda a cidade e é idempotente", () => {
    const p = profile();
    const run = makeRun();
    run.interrupted = true;
    run.resources["papel"] = 3;
    run.addRestoration(12);

    const first = applyRun(p, run);
    const again = applyRun(p, run);

    expect(first).toEqual(again);
    expect(p.transformacaoCidades["amazonia"]).toBe(run.restoration);
    expect(p.voos).toBe(1);
    expect(p.recursos["papel"]).toBe(3);
    expect(p.estrelas["amazonia"] ?? 0).toBe(run.stars);
    expect(p.historico[p.historico.length - 1]?.["interrompida"]).toBe(1);
  });

  it("conclusão normal e colisão final não viram interrupção", () => {
    const p = profile();
    const complete = makeRun();
    complete.addRestoration(100);
    applyRun(p, complete);
    expect(p.historico[0]?.["concluida"]).toBe(1);
    expect(p.historico[0]?.["interrompida"]).toBe(0);

    const collided = makeRun();
    for (let i = 0; i < 3; i++) {
      collided.invulnerableTimer = 0;
      collided.takeHit();
    }
    expect(collided.gameOver && collided.finished).toBe(true);
    applyRun(p, collided);
    expect(p.historico[1]?.["concluida"]).toBe(0);
    expect(p.historico[1]?.["interrompida"]).toBe(0);
    expect(p.voos).toBe(2);
  });

  it("conta a fase e grava o histórico", () => {
    const p = profile();
    applyRun(p, makeRun("amazonia", "normal"));
    expect(p.voosFase).toEqual({ amazonia: 1 });
    expect(p.historico).toHaveLength(1);
    const entry = p.historico[0] ?? {};
    expect(entry["fase"]).toBe("amazonia");
    expect(entry["controle"]).toBe("tronco_pe");
    expect(String(entry["data"])).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
    applyRun(p, makeRun("amazonia", "normal"));
    expect(p.voosFase).toEqual({ amazonia: 2 });
    expect(p.historico).toHaveLength(2);
  });

  it("o histórico fica limitado aos voos mais recentes", () => {
    const p = profile();
    for (let i = 0; i < C.HISTORY_LIMIT + 5; i++) applyRun(p, makeRun());
    expect(p.historico).toHaveLength(C.HISTORY_LIMIT);
  });

  it("registra recorde e estrelas novas", () => {
    const p = profile();
    const run = makeRun();
    run.score = 500;
    run.addRestoration(40);
    expect(applyRun(p, run)).toEqual({ newStars: 1, newRecord: true });
    expect(p.recordes["amazonia:dificil"]).toBe(500);
    const worse = makeRun();
    worse.score = 100;
    expect(applyRun(p, worse)).toEqual({ newStars: 0, newRecord: false });
  });
});
