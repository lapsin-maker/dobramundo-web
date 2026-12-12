/**
 * Desenho 3D do voo: recebe o estado de um FlightRun e o pinta (câmera equivalente à do Python,
 * céu, pista, margens, objetos e avião). Não decide nada do jogo e não guarda regras. A cena se
 * reconfigura (bioma, avião, piloto, acessibilidade) por `configure`, sem recriar o renderizador.
 *
 * Com as aquarelas do voo carregadas, a paisagem é pintada como na versão Python: a pintura do
 * estágio no fundo, chão pintado e as peças em aquarela nas margens. Céu, horizonte e margens
 * desenhados no código ficam só como reserva enquanto as pinturas não chegam (ou se falham).
 */

import { DirectionalLight, Fog, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import type { ScreenPoint } from "../app/tutorialCue";
import type { Biome } from "../content";
import { FOG_END, FOG_START, PLAYER_Z } from "../rules/config";
import type { FlightRun } from "../rules/run";
import { contrastLook } from "./contrast";
import type { ContrastLook } from "./contrast";
import { applyCamera, cameraSetup, projectWorld, unprojectToPlane } from "./coords";
import type { CameraSetup } from "./coords";
import { CutoutLibrary } from "./cutoutLibrary";
import { cutoutsForBiome, isCutout, obstacleCutouts } from "./cutouts";
import { EntityLayer } from "./entityLayer";
import { FaunaLayer } from "./faunaLayer";
import { ModelLibrary } from "./modelLibrary";
import { computePalette, createPalette, farThemeFor } from "./palette";
import { PaintedBackdrop } from "./paintedBackdrop";
import { PaintedBanks } from "./paintedBanks";
import { PaintedEntities } from "./paintedEntities";
import { PaintedGround } from "./paintedGround";
import { PencilPost } from "./pencilPost";
import { faunaFramesFor } from "./regionalLife";
import { PaintedPlaneArt } from "./paintedPlaneArt";
import { PlaneActor } from "./planeActor";
import { pilotModels } from "./pilotLook";
import { DEFAULT_ACCESSIBILITY } from "./sceneConfig";
import type { AccessibilityLook, SceneConfig, SceneQuality } from "./sceneConfig";
import { modelsForBiome } from "./sceneryPlan";
import { toonGradient } from "./shapes";
import { SkyBackdrop } from "./sky";
import { SkyCutoutLayer } from "./skyCutoutLayer";
import { SkylineLayer } from "./skylineLayer";
import { Track } from "./track";

export type Quality = SceneQuality;

/** Neblina das aquarelas (a do Python), na cor do papel ao longe. */
const PAINTED_FOG: Readonly<Record<string, number>> = { amazonia: 0xe2dcbf, caatinga: 0xf0deb9 };
const PAINTED_FOG_DEFAULT = 0xe8dcc0;

/** Com post-processamento o pixel ratio fica em 1,5 (o passe lê a tela inteira). */
const POST_MAX_PIXEL_RATIO = 1.5;

export class FlightView {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera();
  private readonly palette = createPalette();
  private readonly fog = new Fog(0xffffff, FOG_START, FOG_END);
  private readonly hemi = new HemisphereLight(0xffffff, 0x888888, 1.5);
  private readonly sun = new DirectionalLight(0xffffff, 1.9);
  private readonly sky: SkyBackdrop;
  private track: Track;
  private readonly entities: EntityLayer;
  private readonly plane: PlaneActor;
  private readonly gradient = toonGradient();
  private readonly library = new ModelLibrary();
  private readonly cutouts: CutoutLibrary;
  private readonly skyCutouts: SkyCutoutLayer;
  private readonly faunaDrawings: CutoutLibrary;
  private readonly fauna: FaunaLayer;
  private readonly skyline: SkylineLayer;
  private readonly backdrop = new PaintedBackdrop();
  private readonly paintedBanks: PaintedBanks;
  private readonly paintedGround: PaintedGround;
  private readonly paintedEntities: PaintedEntities;
  /** Resíduos, power-ups e obstáculos em aquarela (todos os desenhos chegaram). */
  private paintedObjects = false;
  private readonly planeArt = new PaintedPlaneArt();
  private planeArtKey = "";
  /** A paisagem pintada está em uso (todas as pinturas do bioma chegaram). */
  private painted = false;
  private extraModels: readonly string[] = [];
  private readonly post: PencilPost | null;
  private readonly anisotropy: number;
  private setup: CameraSetup;
  private pixelRatio = 1;
  private quality: Quality = "alta";
  private access: AccessibilityLook = DEFAULT_ACCESSIBILITY;
  private readonly motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly motionChanged = (): void => this.applyFlags();
  private reduced = false;
  private contrast: ContrastLook = contrastLook(false, 1);
  private time = 0;
  private camX = 0;
  private readonly hit = { x: 0, y: 0 };
  private biome: Biome;
  private loading: Promise<void> = Promise.resolve();
  private planeArtLoading: Promise<void> = Promise.resolve();
  private disposed = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    biome: Biome,
  ) {
    this.biome = biome;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setClearColor(0x000000, 1);
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.scene.fog = this.fog;
    this.sun.position.set(-400, 900, 500);
    this.scene.add(this.hemi, this.sun);

    this.cutouts = new CutoutLibrary(this.anisotropy);
    this.sky = new SkyBackdrop();
    this.faunaDrawings = new CutoutLibrary(this.anisotropy, `${import.meta.env.BASE_URL}art/fauna/`);
    this.fauna = new FaunaLayer(this.faunaDrawings);
    this.skyCutouts = new SkyCutoutLayer(this.cutouts, biome, this.library);
    this.skyline = new SkylineLayer(this.cutouts, this.library, biome);
    this.track = new Track(biome, this.gradient, this.anisotropy, this.library, this.cutouts);
    this.paintedBanks = new PaintedBanks(this.anisotropy);
    this.paintedGround = new PaintedGround(this.anisotropy);
    this.paintedEntities = new PaintedEntities(this.anisotropy);
    this.entities = new EntityLayer(this.gradient, this.library, this.cutouts);
    this.plane = new PlaneActor(this.gradient, this.library);
    this.scene.add(
      this.backdrop.mesh,
      this.paintedBanks.group,
      this.paintedEntities.group,
      this.sky.group,
      this.skyline.group,
      this.skyCutouts.group,
      this.fauna.group,
      this.track.group,
      this.entities.group,
      this.plane.group,
      this.plane.shadow,
    );

    this.post = FlightView.makePost(this.renderer);

    const w = canvas.clientWidth || canvas.width || 1100;
    const h = canvas.clientHeight || canvas.height || 650;
    this.setup = cameraSetup(w, h);
    this.resize(w, h, window.devicePixelRatio || 1);
    this.motionQuery.addEventListener("change", this.motionChanged);
    this.applyFlags();
    this.requestModels();
  }

  /** O passe a lápis, ou null se o aparelho não o aceita (a cena segue em desenho direto). */
  private static makePost(renderer: WebGLRenderer): PencilPost | null {
    try {
      return new PencilPost(renderer);
    } catch (error) {
      console.warn("Acabamento a lápis indisponível; sigo em desenho direto.", error);
      return null;
    }
  }

  /** Bioma, avião, piloto e acessibilidade do voo; só refaz o que mudou. */
  configure(config: SceneConfig): void {
    if (config.biome.key !== this.biome.key) {
      this.scene.remove(this.track.group);
      this.track.dispose();
      this.biome = config.biome;
      this.track = new Track(config.biome, this.gradient, this.anisotropy, this.library, this.cutouts);
      this.skyCutouts.setBiome(config.biome);
      this.skyline.setBiome(config.biome);
      this.scene.add(this.track.group);
      this.painted = false; // a pista nova começa no chão desenhado; o próximo quadro reavalia
    }
    this.access = config.accessibility;
    this.contrast = contrastLook(config.accessibility.altoContraste, config.accessibility.escalaContraste);
    this.plane.setLook(config.plane, config.pilot);
    this.requestPlaneArt(config);
    this.requestModels(pilotModels(config.pilot));
    this.applyFlags();
  }

  /** Avião em aquarela com o piloto (como no Python); até chegar, e se faltar algum desenho, fica o 3D. */
  private requestPlaneArt(config: SceneConfig): void {
    const key = JSON.stringify([config.plane, config.pilot]);
    if (key === this.planeArtKey) return;
    this.planeArtKey = key;
    this.plane.setPaintedSprite(null);
    const art = this.planeArt
      .compose(config.plane, config.pilot)
      .then((canvas) => {
        if (key === this.planeArtKey && !this.disposed) this.plane.setPaintedSprite(canvas);
      })
      .catch((error: unknown) => console.warn("Avião em aquarela indisponível; fica o 3D.", error));
    this.planeArtLoading = art;
  }

  /** Resolve quando os modelos do bioma e do piloto em uso terminaram de carregar (ou falharam). */
  whenReady(): Promise<void> {
    return Promise.all([this.loading, this.planeArtLoading]).then(() => undefined);
  }

  /** Modelos do bioma e do piloto; os desenhos da era final só vêm fora da qualidade baixa (que não mostra margens). */
  private requestModels(extra: readonly string[] = this.extraModels): void {
    this.extraModels = extra;
    // na qualidade baixa só os obstáculos da era final (são o que o jogo pede para desviar)
    const drawings = this.quality === "baixa" ? obstacleCutouts(this.biome) : cutoutsForBiome(this.biome);
    // o veículo do horizonte é modelo 3D (barco) ou desenho (bonde, já pedido com os desenhos)
    const vehicle = this.biome.horizonVehicle[0];
    const vehicleModel = isCutout(vehicle) ? [] : [vehicle];
    const fauna = this.quality === "baixa" ? [] : faunaFramesFor(this.biome.river);
    this.loading = Promise.all([
      this.backdrop.ensure(this.biome.key),
      this.paintedBanks.ensure(this.biome.key),
      this.paintedGround.ensure(),
      this.paintedEntities.ensure(),
      this.library.ensure([...modelsForBiome(this.biome), ...vehicleModel, ...extra]),
      this.cutouts.ensure(drawings),
      this.faunaDrawings.ensure(fauna),
    ]).then(() => undefined);
  }

  /** Aplica o que depende da qualidade e das opções de acessibilidade. */
  private applyFlags(): void {
    const low = this.quality === "baixa";
    const reduced = this.access.reduzirMovimento || this.motionQuery.matches;
    this.reduced = reduced;
    const postOn = this.postActive();
    // com o passe a lápis ligado o contorno vem dele; sem ele, o casco invertido dos objetos pequenos
    this.entities.setOutlinesVisible(!postOn && (!low || this.contrast.enabled));
    this.entities.setEffects(low || reduced, this.access.efeitosFortes);
    this.entities.setContrast(this.contrast);
    const painted = this.painted;
    this.sky.group.visible = !painted;
    this.paintedBanks.setVisible(painted);
    this.sky.setCloudsVisible(!low);
    this.sky.setReducedMotion(reduced);
    this.track.setPropsVisible(!low && !painted);
    this.track.setReducedMotion(reduced);
    // alto contraste sem o passe a lápis: contorno de placa escura nos recortes (com o passe, o contorno é dele)
    this.track.setCutoutOutline(this.contrast.enabled && !postOn, this.contrast.edgeColor);
    this.skyCutouts.setVisible(!low && !painted);
    this.fauna.setVisible(!low);
    this.fauna.setReducedMotion(reduced);
    this.fauna.setOutline(this.contrast.enabled, this.contrast.edgeColor);
    this.skyline.setVisible(!low && !painted);
    this.entities.setCutoutOutline(this.contrast.enabled && !postOn, this.contrast.edgeColor);
    this.paintedEntities.setOutline(this.contrast.enabled && !postOn, this.contrast.edgeColor);
    this.plane.setCalm(low || reduced);
    this.plane.setStrongEffects(this.access.efeitosFortes);
    this.plane.setContrast(this.contrast);
    this.post?.setLook({
      edgeStrength: this.contrast.edgeStrength,
      edgeWidth: this.contrast.edgeWidth,
      edgeColor: this.contrast.edgeColor,
    });
  }

  /** Liga a paisagem pintada assim que as pinturas do bioma chegam (e o chão pintado na pista atual). */
  private syncPainted(): void {
    const objects = this.paintedEntities.ready();
    if (objects !== this.paintedObjects) {
      this.paintedObjects = objects;
      this.entities.setPainted(objects ? this.paintedEntities : null);
    }
    const key = this.biome.key;
    const set = this.paintedGround.set();
    const ready = set !== null && this.backdrop.ready(key) && this.paintedBanks.ready(key);
    if (ready === this.painted) return;
    this.painted = ready;
    this.track.setPaintedGround(ready ? set : null);
    if (!ready) this.backdrop.hide();
    this.applyFlags();
  }

  private postActive(): boolean {
    return this.post !== null && this.quality === "alta";
  }

  /** Desenha o estado atual; dtSeconds é o tempo real desde o último quadro (para animações visuais). */
  render(run: FlightRun, dtSeconds: number): void {
    this.time += Math.min(Math.max(dtSeconds, 0), 0.25);
    const world = run.world;
    const [a, b, mix] = world.visualStagePair();
    const p = computePalette(
      this.palette,
      a,
      b,
      mix,
      world.visual,
      this.biome.pollutedHaze,
      farThemeFor(this.biome.key),
    );

    this.syncPainted();
    if (this.painted) this.fog.color.setHex(PAINTED_FOG[this.biome.key] ?? PAINTED_FOG_DEFAULT);
    else this.fog.color.copy(p.fog);
    this.hemi.color.copy(p.hemiSky);
    this.hemi.groundColor.copy(p.hemiGround);
    this.sun.color.copy(p.light);

    this.camX = run.player.camX;
    applyCamera(this.camera, this.setup, this.camX);

    if (this.painted) {
      this.backdrop.update(this.setup, this.biome.key, world.visual, this.camX, world.distance, this.reduced);
      this.paintedBanks.update(
        this.biome.key,
        world.distance,
        world.visual,
        this.track.halfWidth,
        this.quality === "baixa",
      );
    }
    this.sky.update(p, this.camX, this.time, world.greenShare(), world.solarShare());
    this.track.update(p, world, this.time);
    this.skyline.update(p, this.camX, world.distance, world.greenShare(), world.solarShare());
    this.skyCutouts.update(
      p,
      this.camX,
      this.reduced ? 0 : this.time,
      world.solarShare(),
      world.challengeTheme?.decorations,
    );
    this.fauna.update(world);
    // O relógio da pista também para no ensaio pausado.
    this.entities.update(run, world.elapsed);
    this.plane.update(run, world.elapsed);
    if (this.post !== null && this.postActive()) {
      this.post.render(this.scene, this.camera);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.setup = cameraSetup(width, height);
    const cap = this.quality === "alta" ? (this.postActive() ? POST_MAX_PIXEL_RATIO : 2) : 1;
    this.pixelRatio = Math.min(Math.max(pixelRatio, 1), cap);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.setup.width, this.setup.height, false);
    this.post?.sync();
    applyCamera(this.camera, this.setup, this.camX);
  }

  /** Converte um ponto da tela (relativo ao canvas) no ponto do plano do avião, ou null se fora. */
  screenToPlayerPlane(canvasX: number, canvasY: number): { x: number; y: number } | null {
    if (canvasX < 0 || canvasY < 0 || canvasX > this.setup.width || canvasY > this.setup.height) return null;
    const point = unprojectToPlane(this.setup, this.camX, canvasX, canvasY, PLAYER_Z, this.hit);
    return { x: point.x, y: point.y };
  }

  /** Centro e escala do avião desenhado, incluindo a manobra e a aproximação junto à água. */
  planeToScreen(): ScreenPoint | null {
    const { position, scale } = this.plane.group;
    const point = this.worldToScreen(position.x, position.y, -position.z);
    if (point !== null) point.scale *= scale.x;
    return point;
  }

  /** Ponto do mundo na tela (relativo ao canvas) e a escala da projeção; null se fora do quadro. */
  worldToScreen(x: number, y: number, z: number): ScreenPoint | null {
    if (z <= 0) return null;
    const p = projectWorld(this.setup, this.camX, x, y, z, this.hit);
    if (p.x < 0 || p.y < 0 || p.x > this.setup.width || p.y > this.setup.height) return null;
    return { x: p.x, y: p.y, scale: this.setup.focalPx / z, ui: this.setup.scale };
  }

  /**
   * Alta: acabamento a lápis e papel (passe único). Média: sem o passe, só o desenho direto.
   * Baixa: também sem pixel ratio acima de 1, nuvens, margens e balanço.
   */
  setQuality(level: Quality): void {
    this.quality = level;
    this.applyFlags();
    this.requestModels();
    this.resize(this.setup.width, this.setup.height, window.devicePixelRatio || 1);
  }

  dispose(): void {
    this.disposed = true;
    this.motionQuery.removeEventListener("change", this.motionChanged);
    this.backdrop.dispose();
    this.paintedBanks.dispose();
    this.paintedGround.dispose();
    this.paintedEntities.dispose();
    this.sky.dispose();
    this.track.dispose();
    this.skyline.dispose();
    this.skyCutouts.dispose();
    this.fauna.dispose();
    this.faunaDrawings.dispose();
    this.cutouts.dispose();
    this.entities.dispose();
    this.plane.dispose();
    this.post?.dispose();
    this.library.dispose();
    this.gradient.dispose();
    this.renderer.dispose();
  }
}
