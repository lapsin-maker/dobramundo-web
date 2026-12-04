import { describe, expect, it } from "vitest";
import { AUTO_PAUSE_S, RECENTER_S, RESUME_S, backInArea, outOfArea, presenceAction, presenceStatus } from "./presence";
import type { PresenceBody } from "./presence";

const body = (over: Partial<PresenceBody> = {}): PresenceBody => ({
  error: null,
  calibrated: true,
  visible: true,
  missingTime: 0,
  seenTime: 0,
  ...over,
});

describe("presença", () => {
  it("usa os tempos do Python", () => {
    expect([AUTO_PAUSE_S, RESUME_S, RECENTER_S]).toEqual([1.0, 1.2, 3.0]);
  });

  it("1,0 s fora pausa; antes disso, não", () => {
    expect(outOfArea(body({ visible: false, missingTime: 0.9 }))).toBe(false);
    expect(outOfArea(body({ visible: false, missingTime: 1.0 }))).toBe(true);
  });

  it("antes de calibrar a ausência não pausa", () => {
    expect(outOfArea(body({ calibrated: false, visible: false, missingTime: 5 }))).toBe(false);
  });

  it("falha da câmera pausa já, e nunca conta como volta", () => {
    expect(outOfArea(body({ error: "câmera desconectada" }))).toBe(true);
    expect(backInArea(body({ error: "câmera desconectada", seenTime: 5 }))).toBe(false);
  });

  it("1,2 s de volta libera a retomada", () => {
    expect(backInArea(body({ seenTime: 1.1 }))).toBe(false);
    expect(backInArea(body({ seenTime: 1.2 }))).toBe(true);
    expect(backInArea(body({ visible: false, seenTime: 2 }))).toBe(false);
    expect(backInArea(body({ calibrated: false, seenTime: 2 }))).toBe(false);
  });

  it("sem controle corporal, nada acontece", () => {
    expect(outOfArea(null)).toBe(false);
    expect(backInArea(null)).toBe(false);
    expect(presenceAction(null, "voo")).toBeNull();
  });

  it("a ação depende de onde o jogo está", () => {
    const away = body({ visible: false, missingTime: 2 });
    const back = body({ seenTime: 2 });
    expect(presenceAction(away, "voo")).toBe("pausar");
    expect(presenceAction(back, "voo")).toBeNull();
    expect(presenceAction(back, "pausa-ausencia")).toBe("retomar");
    expect(presenceAction(away, "pausa-ausencia")).toBeNull();
    expect(presenceAction(back, "outro")).toBeNull();
    expect(presenceAction(away, "outro")).toBeNull();
  });

  it("o indicador distingue calibrando, presente e ausente", () => {
    expect(presenceStatus(null)).toBe("calibrando");
    expect(presenceStatus(body({ calibrated: false }))).toBe("calibrando");
    expect(presenceStatus(body())).toBe("presente");
    expect(presenceStatus(body({ visible: false }))).toBe("ausente");
  });
});
