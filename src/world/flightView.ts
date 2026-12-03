/**
 * Desenho 3D do voo: recebe o estado de um FlightRun e o pinta (câmera equivalente à do Python,
 * céu, pista, margens, objetos e avião). Não decide nada do jogo e não guarda regras.
 */

import { DirectionalLight, Fog, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import type { Biome } from "../content";
import { FOG_END, FOG_START, PLAYER_Z } from "../rules/config";
import type { FlightRun } from "../rules/run";
import { applyCamera, cameraSetup, unprojectToPlane } from "./coords";
import type { CameraSetup } from "./coords";
import { EntityLayer } from "./entityLayer";
import { computePalette, createPalette } from "./palette";
import { PlaneActor } from "./planeActor";
import { toonGradient } from "./shapes";
import { SkyBackdrop } from "./sky";
import { Track } from "./track";

export type Quality = "alta" | "baixa";

export class FlightView {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera();
  private readonly palette = createPalette();
  private readonly fog = new Fog(0xffffff, FOG_START, FOG_END);
  private readonly hemi = new HemisphereLight(0xffffff, 0x888888, 1.5);
  private readonly sun = new DirectionalLight(0xffffff, 1.9);
  private readonly sky: SkyBackdrop;
  private readonly track: Track;
  private readonly entities: EntityLayer;
  private readonly plane: PlaneActor;
  private readonly gradient = toonGradient();
  private setup: CameraSetup;
  private pixelRatio = 1;
  private quality: Quality = "alta";
  private time = 0;
  private camX = 0;
  private readonly hit = { x: 0, y: 0 };
  private readonly biome: Biome;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    biome: Biome,
  ) {
    this.biome = biome;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setClearColor(0x000000, 1);
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    const anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.scene.fog = this.fog;
    this.sun.position.set(-400, 900, 500);
    this.scene.add(this.hemi, this.sun);

    this.sky = new SkyBackdrop();
    this.track = new Track(biome, this.gradient, anisotropy);
    this.entities = new EntityLayer(this.gradient);
    this.plane = new PlaneActor(this.gradient);
    this.scene.add(this.sky.group, this.track.group, this.entities.group, this.plane.group, this.plane.shadow);

    const w = canvas.clientWidth || canvas.width || 1100;
    const h = canvas.clientHeight || canvas.height || 650;
    this.setup = cameraSetup(w, h);
    this.resize(w, h, window.devicePixelRatio || 1);
  }

  /** Desenha o estado atual; dtSeconds é o tempo real desde o último quadro (para animações visuais). */
  render(run: FlightRun, dtSeconds: number): void {
    this.time += Math.min(Math.max(dtSeconds, 0), 0.25);
    const world = run.world;
    const [a, b, mix] = world.visualStagePair();
    const p = computePalette(this.palette, a, b, mix, world.visual, this.biome.pollutedHaze);

    this.fog.color.copy(p.fog);
    this.hemi.color.copy(p.hemiSky);
    this.hemi.groundColor.copy(p.hemiGround);
    this.sun.color.copy(p.light);

    this.camX = run.player.camX;
    applyCamera(this.camera, this.setup, this.camX);

    this.sky.update(p, this.camX, this.time, world.greenShare(), world.solarShare());
    this.track.update(p, world, this.time);
    this.entities.update(run, this.time);
    this.plane.update(run, this.time);
    this.renderer.render(this.scene, this.camera);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.setup = cameraSetup(width, height);
    this.pixelRatio = Math.min(Math.max(pixelRatio, 1), this.quality === "alta" ? 2 : 1);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.setup.width, this.setup.height, false);
    applyCamera(this.camera, this.setup, this.camX);
  }

  /** Converte um ponto da tela (relativo ao canvas) no ponto do plano do avião, ou null se fora. */
  screenToPlayerPlane(canvasX: number, canvasY: number): { x: number; y: number } | null {
    if (canvasX < 0 || canvasY < 0 || canvasX > this.setup.width || canvasY > this.setup.height) return null;
    const point = unprojectToPlane(this.setup, this.camX, canvasX, canvasY, PLAYER_Z, this.hit);
    return { x: point.x, y: point.y };
  }

  /** Desliga o que pesa: pixel ratio acima de 1, contornos, nuvens, margens e balanço. */
  setQuality(level: Quality): void {
    this.quality = level;
    const low = level === "baixa";
    this.entities.setOutlinesVisible(!low);
    this.sky.setCloudsVisible(!low);
    this.track.setPropsVisible(!low);
    this.plane.setCalm(low);
    this.resize(this.setup.width, this.setup.height, window.devicePixelRatio || 1);
  }

  dispose(): void {
    this.sky.dispose();
    this.track.dispose();
    this.entities.dispose();
    this.gradient.dispose();
    this.renderer.dispose();
  }
}
