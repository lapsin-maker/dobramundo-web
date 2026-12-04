import { describe, expect, it } from "vitest";
import { NEAR_CLIP_Z } from "../rules/config";
import { cameraSetup } from "./coords";
import { backdropScale, backdropShift, PAINTING_HEIGHT, PAINTING_WIDTH } from "./paintedBackdrop";
import { bankPieceName, bankX, nearFade } from "./paintedBanks";
import { GROUND_CELL_Z, groundOffset, riverSeam } from "./paintedGround";

describe("paisagem pintada", () => {
  it("a pintura cobre a tela inteira com o horizonte no lugar, em qualquer proporção", () => {
    for (const [w, h] of [
      [1100, 650],
      [1280, 720],
      [1920, 1080],
      [800, 1000],
      [2560, 900],
    ] as const) {
      const setup = cameraSetup(w, h);
      const k = backdropScale(setup);
      // topo da pintura acima do topo da tela; laterais (sem a folga) além das bordas
      expect(setup.horizonPx - 215 * k).toBeLessThanOrEqual(0.001);
      expect(((PAINTING_WIDTH - 32) * k) / 2).toBeGreaterThanOrEqual(w / 2 - 0.001);
      expect(PAINTING_HEIGHT).toBe(650);
    }
  });

  it("o deslize da pintura é limitado e some com movimento reduzido", () => {
    expect(backdropShift(10_000, 0, false)).toBe(14);
    expect(backdropShift(-10_000, 0, false)).toBe(-14);
    expect(backdropShift(100, 900, true)).toBe(0);
    expect(Math.abs(backdropShift(0, 1800, false))).toBeLessThanOrEqual(8);
  });

  it("as peças das margens ficam à mesma distância da borda da pista que no Python", () => {
    // Python: pista de meia largura 380, peça em 530 (150 além da borda)
    expect(bankX(530, 380)).toBe(530);
    expect(bankX(-530, 380)).toBe(-530);
    expect(bankX(530, 640)).toBe(790);
    expect(bankX(-1030, 640)).toBe(-1290);
  });

  it("as peças somem devagar perto da câmera", () => {
    expect(nearFade(NEAR_CLIP_Z)).toBe(0);
    expect(nearFade(NEAR_CLIP_Z + 55)).toBe(1);
    expect(nearFade(NEAR_CLIP_Z + 27.5)).toBeCloseTo(0.5, 5);
  });

  it("nomes dos arquivos das peças", () => {
    expect(bankPieceName("amazonia", 0)).toBe("margem_amazonia_00");
    expect(bankPieceName("caatinga", 11)).toBe("margem_caatinga_11");
  });

  it("o chão rola num período de duas células (a textura é espelhada)", () => {
    expect(groundOffset(0)).toBe(0);
    expect(groundOffset(GROUND_CELL_Z)).toBeCloseTo(1, 9);
    expect(groundOffset(2 * GROUND_CELL_Z)).toBeCloseTo(0, 9);
    expect(groundOffset(-GROUND_CELL_Z / 2)).toBeCloseTo(1.5, 9);
  });

  it("a emenda entre o Negro e o Solimões ondula sem sair do meio do rio", () => {
    let low = Infinity;
    let high = -Infinity;
    for (let s = 0; s < 20_000; s += 7) {
      const x = riverSeam(s);
      low = Math.min(low, x);
      high = Math.max(high, x);
    }
    expect(high - low).toBeGreaterThan(100);
    expect(Math.max(Math.abs(low), Math.abs(high))).toBeLessThanOrEqual(105);
  });
});
