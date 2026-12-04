import type { Biome } from "../content";
import type { FlightRun } from "../rules";
import type { SceneConfig, SceneQuality } from "../world/sceneConfig";

/** Contrato da cena 3D (implementado por FlightView em src/world/flightView.ts). */
export interface SceneView {
  render(run: FlightRun, dtSeconds: number): void;
  resize(width: number, height: number, pixelRatio: number): void;
  screenToPlayerPlane(canvasX: number, canvasY: number): { x: number; y: number } | null;
  setQuality(level: SceneQuality): void;
  /** Bioma, avião e piloto do perfil e acessibilidade; só refaz o que mudou. */
  configure(config: SceneConfig): void;
  /** Resolve quando os modelos em uso terminaram de carregar. */
  whenReady(): Promise<void>;
  dispose(): void;
}

export type ViewFactory = (canvas: HTMLCanvasElement, biome: Biome) => SceneView;
