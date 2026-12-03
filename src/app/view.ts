import type { Biome } from "../content";
import type { FlightRun } from "../rules";

/** Contrato da cena 3D (implementado por FlightView em src/world/flightView.ts). */
export interface SceneView {
  render(run: FlightRun, dtSeconds: number): void;
  resize(width: number, height: number, pixelRatio: number): void;
  screenToPlayerPlane(canvasX: number, canvasY: number): { x: number; y: number } | null;
  setQuality(level: "alta" | "baixa"): void;
  dispose(): void;
}

export type ViewFactory = (canvas: HTMLCanvasElement, biome: Biome) => SceneView;
