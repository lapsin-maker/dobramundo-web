import type { Biome } from "../content";
import type { FlightRun } from "../rules";
import type { SceneConfig, SceneQuality } from "../world/sceneConfig";
import type { ScreenPoint } from "./tutorialCue";

/** Contrato da cena 3D (implementado por FlightView em src/world/flightView.ts). */
export interface SceneView {
  render(run: FlightRun, dtSeconds: number): void;
  resize(width: number, height: number, pixelRatio: number): void;
  screenToPlayerPlane(canvasX: number, canvasY: number): { x: number; y: number } | null;
  /**
   * Ponto do mundo (x lateral, y altura, z à frente) na tela, relativo ao canvas, com a escala da projeção
   * (`project` de engine/sprites.py); null se fora do quadro ou atrás da câmera.
   */
  worldToScreen(x: number, y: number, z: number): ScreenPoint | null;
  /** Centro do avião desenhado no último quadro, inclusive ao inclinar junto à água. */
  planeToScreen(): ScreenPoint | null;
  setQuality(level: SceneQuality): void;
  /** Bioma, avião e piloto do perfil e acessibilidade; só refaz o que mudou. */
  configure(config: SceneConfig): void;
  /** Resolve quando os modelos em uso terminaram de carregar. */
  whenReady(): Promise<void>;
  dispose(): void;
}

export type ViewFactory = (canvas: HTMLCanvasElement, biome: Biome) => SceneView;
