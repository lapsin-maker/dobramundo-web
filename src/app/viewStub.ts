import type { Biome } from "../content";
import { MAX_ALTITUDE, MAX_PLAYER_X, MIN_ALTITUDE } from "../rules";
import type { SceneView } from "./view";

/** Cena falsa para testes e para rodar a interface sem a cena 3D: só guarda o tamanho. */
export class StubView implements SceneView {
  width = 1;
  height = 1;
  renders = 0;
  quality: "alta" | "baixa" = "alta";
  disposed = false;

  constructor(
    readonly canvas?: HTMLCanvasElement,
    readonly biome?: Biome,
  ) {}

  render(): void {
    this.renders += 1;
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
  }

  screenToPlayerPlane(canvasX: number, canvasY: number): { x: number; y: number } | null {
    const x = (canvasX / this.width) * 2 - 1;
    const y = 1 - canvasY / this.height;
    return { x: x * MAX_PLAYER_X, y: MIN_ALTITUDE + y * (MAX_ALTITUDE - MIN_ALTITUDE) };
  }

  setQuality(level: "alta" | "baixa"): void {
    this.quality = level;
  }

  dispose(): void {
    this.disposed = true;
  }
}
