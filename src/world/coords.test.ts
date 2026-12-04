import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { CAMERA_HEIGHT, FOV, HORIZON_Y, WIDTH } from "../rules/config";
import { applyCamera, cameraSetup, projectWorld, unprojectToPlane } from "./coords";

/** Fórmula literal de dobramundo/engine/sprites.py. */
function pythonProject(x: number, y: number, z: number, cam: number): [number, number] {
  const scale = FOV / z;
  return [WIDTH / 2 + (x - cam) * scale, HORIZON_Y + (CAMERA_HEIGHT - y) * scale];
}

function threeProject(camera: PerspectiveCamera, w: number, h: number, x: number, y: number, z: number) {
  const p = new Vector3(x, y, -z).project(camera);
  return [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h] as const;
}

describe("câmera equivalente à do Python", () => {
  it("projeta no mesmo pixel (1100x650, tolerância de 1 px)", () => {
    const setup = cameraSetup(1100, 650);
    const camera = new PerspectiveCamera();
    const points: [number, number, number, number][] = [
      [0, 60, 190, 0],
      [220, 155, 190, 77],
      [-220, 22, 190, -77],
      [300, 0, 600, 40],
      [-480, 88, 1500, -30],
      [0, 0, 2450, 0],
      [120, 400, 80, 10],
    ];
    for (const [x, y, z, cam] of points) {
      applyCamera(camera, setup, cam);
      const [px, py] = threeProject(camera, 1100, 650, x, y, z);
      const [ex, ey] = pythonProject(x, y, z, cam);
      expect(Math.abs(px - ex)).toBeLessThan(1);
      expect(Math.abs(py - ey)).toBeLessThan(1);
    }
  });

  it("o horizonte fica em y=215 e o avião a 190 cai onde o Python o põe", () => {
    const setup = cameraSetup(1100, 650);
    expect(setup.horizonPx).toBeCloseTo(215, 6);
    expect(projectWorld(setup, 0, 0, CAMERA_HEIGHT, 5000).y).toBeCloseTo(215, 6);
    const p = projectWorld(setup, 0, 0, 60, 190);
    expect(p.y).toBeCloseTo(215 + (155 - 60) * (360 / 190), 6);
  });

  it("largura manda: o dobro da largura dobra a escala", () => {
    const a = cameraSetup(1100, 650);
    const b = cameraSetup(2200, 1300);
    expect(b.focalPx).toBeCloseTo(a.focalPx * 2, 6);
    const camera = new PerspectiveCamera();
    applyCamera(camera, b, 10);
    const [px, py] = threeProject(camera, 2200, 1300, 100, 50, 400);
    const e = projectWorld(b, 10, 100, 50, 400);
    expect(Math.abs(px - e.x)).toBeLessThan(1);
    expect(Math.abs(py - e.y)).toBeLessThan(1);
  });

  it("janela baixa: a altura limita a escala", () => {
    const s = cameraSetup(1600, 650);
    expect(s.scale).toBeCloseTo(1, 6);
  });

  it("unproject desfaz project", () => {
    const setup = cameraSetup(1100, 650);
    const p = projectWorld(setup, 12, -90, 70, 190);
    const q = unprojectToPlane(setup, 12, p.x, p.y, 190);
    expect(q.x).toBeCloseTo(-90, 6);
    expect(q.y).toBeCloseTo(70, 6);
  });
});
