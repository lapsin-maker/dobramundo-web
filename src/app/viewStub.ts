import type { Biome } from "../content";
import type { FlightRun } from "../rules";
import { MAX_ALTITUDE, MAX_PLAYER_X, MIN_ALTITUDE, PLAYER_Z } from "../rules";
import type { SceneConfig, SceneQuality } from "../world/sceneConfig";
import { cameraSetup, projectWorld } from "../world/coords";
import type { ScreenPoint } from "./tutorialCue";
import type { SceneView } from "./view";

/** Cena falsa para testes e para rodar a interface sem a cena 3D: só guarda o tamanho. */
export class StubView implements SceneView {
  width = 1;
  height = 1;
  renders = 0;
  camX = 0;
  private planeX = 0;
  private planeY = 0;
  quality: SceneQuality = "alta";
  config: SceneConfig | null = null;
  disposed = false;

  constructor(
    readonly canvas?: HTMLCanvasElement,
    readonly biome?: Biome,
  ) {}

  render(run?: FlightRun): void {
    this.renders += 1;
    if (run) {
      this.camX = run.player.camX;
      this.planeX = run.player.x;
      this.planeY = run.player.y;
    }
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

  worldToScreen(x: number, y: number, z: number): ScreenPoint | null {
    if (z <= 0) return null;
    const setup = cameraSetup(this.width, this.height);
    const p = projectWorld(setup, this.camX, x, y, z);
    if (p.x < 0 || p.y < 0 || p.x > setup.width || p.y > setup.height) return null;
    return { x: p.x, y: p.y, scale: setup.focalPx / z, ui: setup.scale };
  }

  planeToScreen(): ScreenPoint | null {
    return this.worldToScreen(this.planeX, this.planeY, PLAYER_Z);
  }

  setQuality(level: SceneQuality): void {
    this.quality = level;
  }

  configure(config: SceneConfig): void {
    this.config = config;
  }

  whenReady(): Promise<void> {
    return Promise.resolve();
  }

  dispose(): void {
    this.disposed = true;
  }
}
