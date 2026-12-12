import { MUSIC_VILA, SCREEN_SFX, SFX_GAIN, musicFor, sfxForEvent } from "../audio/events";
import type { AudioEngine } from "../audio/audio";
import { DWELL_S, DwellMenu } from "../input/dwell";
import type { DwellButton } from "../input/dwell";
import { flightKey, isPauseKey } from "../input/keys";
import type { Landmark } from "../input/pose";
import { presenceAction, presenceStatus } from "../input/presence";
import type { PresenceMode } from "../input/presence";
import { SyntheticPoseSource } from "../input/syntheticPose";
import type { CameraSource } from "../input/webcam";
import type { FlightRun } from "../rules";
import { applyRun } from "../rules/settlement";
import { CONTROL_SEGMENTS, record as recordOf } from "../save/profile";
import type { Profile } from "../save/profile";
import type { ProfileRepository } from "../save/store";
import { CameraMini, DwellCursorView } from "../ui/camera";
import { CalibrationView, ConsentView } from "../ui/controle";
import { h } from "../ui/dom";
import { IntroView } from "../ui/menus/abertura";
import { NoticeView } from "../ui/menus/aviso";
import type { MenuHost, MenuView, NoticeTone } from "../ui/menus/base";
import { HangarView } from "../ui/menus/hangar";
import { MapView } from "../ui/menus/mapa";
import { OptionsView } from "../ui/menus/opcoes";
import { ProfilesView } from "../ui/menus/perfis";
import { PilotView } from "../ui/menus/piloto";
import { PreparationView } from "../ui/menus/preparacao";
import { AimPracticeView } from "../ui/menus/treinoMira";
import { VillageView } from "../ui/menus/vila";
import { emptyHudModel, hudModel } from "../ui/hud";
import type { HudModel } from "../ui/hud";
import { resultModel } from "../ui/result";
import type { ResultExtra } from "../ui/result";
import { HudView, PAUSE_HINT, PAUSE_HINT_BODY, PauseView, ResultView } from "../ui/screens";
import { TutorialView } from "../ui/tutorial";
import { BodyHub, KEYBOARD_CONTROL } from "./bodyHub";
import { flightSetup } from "./flightSetup";
import { nextEntryScreen } from "./flow";
import type { MenuScreen } from "./flow";
import { bodySettingsFor, dwellFor, volumesFor } from "./optionsModel";
import type { TestParams } from "./params";
import { QualityGovernor } from "./quality";
import { sceneConfigFor } from "./sceneConfig";
import { BIOME_KEY, FlightSession, biome, playableBiomeKey } from "./session";
import { STEP_S } from "./stepper";
import { Rehearsal, prepareRehearsalRun } from "./tutorialModel";
import { ensureVillageRequests, nextBuildHint } from "./village";
import type { SceneView, ViewFactory } from "./view";

/** "inicio" é a capa; "menu" cobre as telas de piloto, vila, mapa, hangar e opções. */
export type GameState =
  "inicio" | "menu" | "preparacao" | "consentimento" | "calibracao" | "voo" | "pausa" | "resultado" | "treino";

/** Por que o voo está pausado: pedido de quem joga, ausência diante da câmera ou câmera que parou. */
export type PauseReason = "manual" | "ausencia" | "camera";

/** Estado do controle corporal, para os testes. */
export interface BodyState {
  segmento: string;
  calibrado: boolean;
  visivel: boolean;
  progresso: number;
  eixos: [number, number];
}

/** Ensaio de voo em andamento, para os testes. */
export interface RehearsalState {
  /** Tipo do passo atual: move, collect, up, down ou side. */
  passo: string;
  /** Posição do passo (0 a 4). */
  indice: number;
  total: number;
  /** "Muito bem!" na tela. */
  sucesso: boolean;
  pausado: boolean;
  /** Para onde o ensaio vai ao terminar: "voo" (decola) ou uma tela de menu. */
  depois: string;
}

/** O que a página de testes (?teste=1) enxerga em window.__dobramundo. */
export interface TestHook {
  readonly run: FlightRun;
  readonly estado: GameState;
  /** Tela de menu aberta (ou null fora dos menus). */
  readonly tela: MenuScreen | null;
  /** Piloto aberto (o objeto vivo, para os testes darem recursos), ou null. */
  readonly perfil: Profile | null;
  /** Motivo da pausa atual, ou null fora da pausa. */
  readonly pausaMotivo: PauseReason | null;
  /** Estado do controle corporal, ou null com teclado e mouse. */
  readonly corpo: BodyState | null;
  /** Ensaio de voo em andamento (estado "treino"), ou null. */
  readonly treino: RehearsalState | null;
  /** Bioma do voo escolhido no mapa (amazonia ou caatinga). */
  readonly bioma: string;
  /** Resolve quando os modelos 3D em uso terminaram de carregar. */
  carregado(): Promise<void>;
  /** Avança o voo em passos fixos, sem esperar o relógio. Devolve o estado ao final. */
  acelerar(segundos: number): GameState;
  /** Com ?pose=sintetica: injeta os 33 pontos que a "câmera" vai ver (null = ninguém na imagem). */
  pose(landmarks: readonly Landmark[] | null): void;
  /** Grava o piloto aberto (depois de mudá-lo pelo hook). */
  salvar(): void;
  /** Resolve quando as gravações pendentes terminam. */
  salvo(): Promise<void>;
}

declare global {
  interface Window {
    __dobramundo?: TestHook;
  }
}

export interface GameElements {
  canvas: HTMLCanvasElement;
  /** Tela inicial (capa) que já está no HTML. */
  start: HTMLElement;
  startButton: HTMLButtonElement;
  startError: HTMLElement;
  /** Onde entram o HUD, as telas de menu, a pausa e o resultado. */
  ui: HTMLElement;
}

/** O que o jogo usa de fora: onde guardar os pilotos e o motor de som. */
export interface GameServices {
  repo: ProfileRepository;
  audio: AudioEngine;
}

/** Cria a fonte de pontos (a webcam, ou a sintética dos testes). */
export type PoseSourceFactory = () => CameraSource;

/** Segundos que o "Pronto!" fica na tela antes de voar. */
const READY_HOLD_S = 0.6;
/** Com o mouse em uso nesse tempo, o cursor do corpo não compete com ele. */
const MOUSE_PRIORITY_S = 2;
/** Tempo que o aviso curto fica à mostra. */
const TOAST_MS = 3500;

/** Laço do jogo: capa, menus, voo, pausa e resultado, sobre o canvas da cena. */
export class Game implements MenuHost {
  state: GameState = "inicio";
  pauseReason: PauseReason | null = null;
  private screen: MenuScreen | null = null;
  private view: SceneView | null = null;
  private session: FlightSession;
  private readonly hud: HudView;
  private readonly pauseView: PauseView;
  private readonly resultView: ResultView;
  private readonly consentView: ConsentView;
  private readonly calibrationView: CalibrationView;
  private readonly cameraMini = new CameraMini();
  private readonly cursorView = new DwellCursorView();
  private readonly hub: BodyHub;
  private readonly dwell = new DwellMenu();
  private readonly hudModels: [HudModel, HudModel] = [emptyHudModel(), emptyHudModel()];
  private hudFlip = false;
  private readonly governor = new QualityGovernor();
  private readonly toast = h("div", { class: "aviso-global", role: "status", "aria-live": "polite", hidden: true });
  private readonly profilesView: ProfilesView;
  private readonly preparationView: PreparationView;
  private readonly optionsView: OptionsView;
  private readonly aimView: AimPracticeView;
  private readonly tutorialView: TutorialView;
  /** Ensaio de voo em andamento e o que vem depois dele ("voo" ou uma tela de menu). */
  private rehearsal: Rehearsal | null = null;
  private rehearsalNext: "voo" | MenuScreen = "voo";
  /** "Rever voo": o próximo voo do menu é um ensaio que volta a esta tela (com ou sem tutorialVisto). */
  private forcedRehearsal: MenuScreen | null = null;
  private mousePos: [number, number] | null = null;
  private readonly menus: ReadonlyMap<MenuScreen, MenuView>;
  private current: { id: string; profile: Profile } | null = null;
  private saveChain: Promise<void> = Promise.resolve();
  private toastTimer = 0;
  private cameraMsg = "";
  private unlocked = false;
  private music: string | null = null;
  private last = 0;
  private tremor = 0;
  /** Consentimento da câmera nesta visita à página (não é guardado em disco). */
  private consented = false;
  private cameraToken = 0;
  private readyFor = 0;
  private mouseMovedAt = Number.NEGATIVE_INFINITY;
  private readonly dwellButtons: HTMLButtonElement[] = [];
  private readonly dwellRects: DwellButton[] = [];
  /** Texto da pausa por ausência e as entradas que o geraram. */
  private absenceKey = Number.NaN;
  private absenceCache = "";
  private dwellTarget: HTMLButtonElement | null = null;
  /** Bioma do voo e da vitrine: o escolhido no mapa (começa na Amazônia). */
  biomeKey: string = BIOME_KEY;

  constructor(
    private readonly el: GameElements,
    private readonly createView: ViewFactory,
    private readonly params: TestParams,
    createPoseSource: PoseSourceFactory,
    private readonly services: GameServices,
  ) {
    this.hub = new BodyHub(createPoseSource);
    this.session = this.makeSession();
    this.hud = new HudView(() => this.pause(), biome().city);
    this.pauseView = new PauseView(
      () => this.resume(),
      () => this.quit(),
      () => this.openPauseOptions(),
    );
    this.resultView = new ResultView(
      () => this.takeOff(),
      () => this.goVillage(),
    );
    this.consentView = new ConsentView(
      () => this.acceptConsent(),
      () => this.useKeyboard(),
    );
    this.calibrationView = new CalibrationView(() => this.useKeyboard());

    this.profilesView = new ProfilesView(this);
    this.preparationView = new PreparationView(this);
    this.optionsView = new OptionsView(this);
    this.aimView = new AimPracticeView(this);
    this.tutorialView = new TutorialView({
      onNext: () => this.advanceRehearsal(),
      onSkip: () => this.finishRehearsal(),
      onBack: () => this.leaveRehearsal(),
      onResume: () => this.setRehearsalPaused(false),
    });
    const views: MenuView[] = [
      this.profilesView,
      new NoticeView(this),
      new PilotView(this),
      new IntroView(this),
      new VillageView(this),
      new MapView(this),
      new HangarView(this),
      this.optionsView,
      this.preparationView,
      this.aimView,
    ];
    this.menus = new Map(views.map((view) => [view.name, view]));

    el.ui.append(
      ...views.map((view) => view.el),
      this.hud.el,
      this.tutorialView.el,
      this.pauseView.el,
      this.resultView.el,
      this.consentView.el,
      this.calibrationView.el,
      this.cameraMini.el,
      this.toast,
    );
    document.body.append(this.cursorView.el);
  }

  // ----------------------------------------------------------- MenuHost
  get profile(): Profile {
    if (this.current === null) throw new Error("nenhum piloto aberto");
    return this.current.profile;
  }

  get profileId(): string | null {
    return this.current?.id ?? null;
  }

  get repo(): ProfileRepository {
    return this.services.repo;
  }

  get controlKey(): string {
    return this.hub.controlKey;
  }

  get cameraMessage(): string {
    return this.cameraMsg;
  }

  go(screen: MenuScreen): void {
    if (screen === "inicio") this.showHome();
    else this.showMenu(screen);
  }

  save(): void {
    const current = this.current;
    if (current === null) return;
    this.saveChain = this.saveChain
      .then(() => this.services.repo.save(current.id, current.profile))
      .catch((error: unknown) => {
        this.notify(error instanceof Error ? error.message : "Não consegui salvar o piloto.", "aviso");
      });
  }

  optionsChanged(): void {
    this.applyOptions();
    this.save();
  }

  sfx(name: string): void {
    this.services.audio.playSfx(name, SFX_GAIN[name] ?? 1);
  }

  notify(text: string, tone: NoticeTone = "ok"): void {
    this.toast.textContent = text;
    this.toast.className = tone === "aviso" ? "aviso-global aviso-global--aviso" : "aviso-global";
    this.toast.hidden = false;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast.hidden = true;
    }, TOAST_MS);
  }

  async openProfile(id: string): Promise<void> {
    try {
      const loaded = await this.services.repo.loadWithNotice(id);
      this.adopt(id, loaded.profile);
      if (loaded.notice !== null) this.notify(loaded.notice, "aviso");
      void this.services.repo.setLastUsed(id);
      this.go(nextEntryScreen(loaded.profile));
    } catch (error) {
      this.profilesView.message(error instanceof Error ? error.message : "Não consegui abrir o piloto.");
    }
  }

  async createProfile(): Promise<void> {
    try {
      const created = await this.services.repo.create();
      await this.openProfile(created.id);
    } catch (error) {
      this.profilesView.message(error instanceof Error ? error.message : "Não consegui criar o piloto.");
    }
  }

  async removeProfile(id: string): Promise<void> {
    try {
      await this.services.repo.remove(id);
      if (this.current?.id === id) this.current = null;
    } catch (error) {
      this.profilesView.message(error instanceof Error ? error.message : "Não consegui apagar o piloto.");
    }
    await this.profilesView.reload();
  }

  async importProfile(text: string): Promise<void> {
    try {
      const imported = await this.services.repo.importJson(text);
      await this.openProfile(imported.id);
    } catch (error) {
      this.profilesView.message(error instanceof Error ? error.message : "Não consegui importar o piloto.");
    }
  }

  async exportProfile(id: string): Promise<void> {
    try {
      if (this.current?.id === id) {
        this.save();
        await this.saveChain;
      }
      const text = await this.services.repo.exportJson(id);
      const link = h("a", {
        href: URL.createObjectURL(new Blob([text], { type: "application/json" })),
        download: `dobramundo-piloto-${id.slice(0, 8)}.json`,
      });
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      this.notify("Piloto exportado.");
    } catch (error) {
      this.notify(error instanceof Error ? error.message : "Não consegui exportar o piloto.", "aviso");
    }
  }

  acceptNotice(): void {
    this.profile.consentimento = true;
    this.profile.consentimentoEm = new Date().toISOString();
    this.save();
    this.go(nextEntryScreen(this.profile));
  }

  finishPilot(): void {
    this.profile.pilotoMontado = true;
    this.save();
    this.go(nextEntryScreen(this.profile));
  }

  finishIntro(): void {
    this.profile.aberturaVista = true;
    this.save();
    this.go("vila");
  }

  chooseBiome(key: string): void {
    this.biomeKey = playableBiomeKey(key);
    this.hud.setCity(biome(this.biomeKey).city);
    this.session = this.makeSession();
    this.syncScene();
    this.go("preparacao");
  }

  chooseMode(mode: string): void {
    this.profile.modo = mode;
    this.save();
    this.preparationView.refresh();
  }

  selectControl(key: string): void {
    this.hub.setControl(key);
    this.cameraMsg = "";
    this.preparationView.setError("");
    if (this.state === "pausa" && this.screen === "opcoes") {
      if (this.hub.segment !== null && !this.hub.ready) {
        this.requestCamera();
      } else {
        this.saveControl();
        this.showPause("manual");
      }
      return;
    }
    this.saveControl();
    this.preparationView.refresh();
    this.optionsView.refresh();
  }

  private saveControl(): void {
    if (this.current === null || this.profile.controle === this.hub.controlKey) return;
    this.profile.controle = this.hub.controlKey;
    this.save();
  }

  practiceAim(back: MenuScreen): void {
    this.aimView.open(back);
  }

  practiceFlight(back: MenuScreen): void {
    this.forcedRehearsal = back;
    this.takeOff();
  }

  /** Cursor do jogador: o do corpo, ou o do mouse se ele se mexeu há pouco (ou não há corpo). */
  pointer(): [number, number] | null {
    const mouseBusy = performance.now() / 1000 - this.mouseMovedAt <= MOUSE_PRIORITY_S;
    const body = mouseBusy ? null : this.hub.pointer(window.innerWidth, window.innerHeight);
    return body ?? this.mousePos;
  }

  setFullscreen(on: boolean): void {
    const root = document.documentElement;
    const request = on
      ? root.requestFullscreen()
      : document.fullscreenElement
        ? document.exitFullscreen()
        : Promise.resolve();
    request.catch(() => this.notify("O navegador não deixou usar a tela cheia.", "aviso"));
  }

  // ---------------------------------------------------------------- início
  /** Liga a cena, a entrada e o laço. */
  init(): void {
    try {
      this.view = this.createView(this.el.canvas, biome(this.biomeKey));
    } catch (error) {
      console.warn("Não foi possível iniciar a cena 3D", error);
      this.el.startError.hidden = false;
      this.el.startButton.disabled = true;
      return;
    }
    this.resize();
    this.syncScene();
    if (this.params.qualidade !== null) this.view.setQuality(this.params.qualidade);
    window.addEventListener("resize", () => this.resize());
    window.addEventListener("keydown", (e) => this.onKeyDown(e));
    window.addEventListener("keyup", (e) => this.session.keys.up(e.code));
    window.addEventListener("blur", () => this.session.keys.clear());
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") {
        this.mouseMovedAt = performance.now() / 1000;
        this.mousePos = [e.clientX, e.clientY];
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.pause();
        this.setRehearsalPaused(true);
      }
    });
    document.addEventListener("fullscreenchange", () => this.onFullscreenChange());
    const unlock = (): void => this.unlockAudio();
    document.addEventListener("pointerdown", unlock, true);
    document.addEventListener("keydown", unlock, true);
    document.addEventListener(
      "click",
      (e) => {
        const button = e.target instanceof Element ? e.target.closest("button") : null;
        if (button !== null && !button.disabled && !button.hasAttribute("data-sem-som")) this.sfx(SCREEN_SFX.selecao);
      },
      true,
    );
    const canvas = this.el.canvas;
    const toCanvas = (e: PointerEvent): [number, number] => {
      const rect = canvas.getBoundingClientRect();
      return [e.clientX - rect.left, e.clientY - rect.top];
    };
    canvas.addEventListener("pointermove", (e) => {
      if (this.state === "voo" || this.state === "treino") this.session.pointer.move(...toCanvas(e));
    });
    canvas.addEventListener("pointerdown", (e) => {
      if (this.state === "voo" || this.state === "treino") this.session.pointer.move(...toCanvas(e));
    });
    canvas.addEventListener("pointerleave", () => this.session.pointer.leave());
    canvas.addEventListener("pointerup", (e) => {
      if (e.pointerType !== "mouse") this.session.pointer.leave();
    });
    canvas.addEventListener("pointercancel", () => this.session.pointer.leave());
    this.el.startButton.addEventListener("click", () => void this.play());
    if (this.params.teste) this.exposeTestHook();
    requestAnimationFrame((t) => {
      this.last = t;
      requestAnimationFrame((time) => this.frame(time));
    });
  }

  /** "Jogar": escolha do piloto (nos testes com ?perfil=pronto, um piloto já montado, direto na vila). */
  private async play(): Promise<void> {
    if (this.view === null) return;
    if (this.params.perfilPronto) {
      if (this.current === null) {
        const created = await this.services.repo.create();
        created.profile.consentimento = true;
        created.profile.pilotoMontado = true;
        created.profile.aberturaVista = true;
        created.profile.tutorialVisto = true; // atalho dos testes: o ensaio de voo tem seus próprios testes
        await this.services.repo.save(created.id, created.profile);
        this.adopt(created.id, created.profile);
      }
      this.go("vila");
      return;
    }
    this.go("perfis");
  }

  /** Passa a usar o piloto: controle, opções e som seguem o que está salvo. */
  private adopt(id: string, profile: Profile): void {
    this.current = { id, profile };
    this.hub.setControl(CONTROL_SEGMENTS.includes(profile.controle) ? profile.controle : KEYBOARD_CONTROL);
    this.applyOptions();
  }

  /** Aplica as opções do piloto: som, controle do corpo, contraste e movimento. */
  private applyOptions(): void {
    if (this.current === null) return;
    const o = this.profile.opcoes;
    this.services.audio.setVolumes(volumesFor(o));
    this.hub.configure(bodySettingsFor(o));
    const root = document.documentElement;
    root.classList.toggle("alto-contraste", o.altoContraste);
    root.classList.toggle("reduzir-movimento", o.reduzirMovimento);
    this.syncScene();
  }

  /** Passa à cena o bioma, o avião e o piloto do perfil e as opções de acessibilidade. */
  private syncScene(): void {
    this.view?.configure(sceneConfigFor(this.current?.profile ?? null, biome(this.biomeKey)));
  }

  private onFullscreenChange(): void {
    if (this.current === null) return;
    const on = document.fullscreenElement !== null;
    if (this.profile.opcoes.telaCheia === on) return;
    this.profile.opcoes.telaCheia = on;
    this.save();
    this.optionsView.refresh();
  }

  private unlockAudio(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    this.services.audio.unlock().then(
      () => {
        this.music = null;
      },
      () => {
        this.unlocked = false;
      },
    );
  }

  /** Música da vila nos menus e a do bioma e da etapa no voo. */
  private syncMusic(): void {
    if (!this.unlocked) return;
    const flying = this.state === "voo" || this.pauseReason !== null;
    const wanted = flying ? musicFor(this.biomeKey, this.session.run.stage) : MUSIC_VILA;
    if (wanted === this.music) return;
    this.music = wanted;
    this.services.audio.playMusic(wanted);
  }

  private exposeTestHook(): void {
    const hook = {
      carregado: () => this.view?.whenReady() ?? Promise.resolve(),
      acelerar: (segundos: number) => this.accelerate(segundos),
      pose: (landmarks: readonly Landmark[] | null) => this.injectPose(landmarks),
      salvar: () => this.save(),
      salvo: () => this.saveChain,
    } as TestHook;
    Object.defineProperties(hook, {
      run: { get: () => this.session.run, enumerable: true },
      bioma: { get: () => this.biomeKey, enumerable: true },
      estado: { get: () => this.state, enumerable: true },
      tela: { get: () => this.screen, enumerable: true },
      perfil: { get: () => this.current?.profile ?? null, enumerable: true },
      pausaMotivo: { get: () => this.pauseReason, enumerable: true },
      corpo: { get: () => this.bodyState(), enumerable: true },
      treino: { get: () => this.rehearsalState(), enumerable: true },
    });
    window.__dobramundo = hook;
  }

  private rehearsalState(): RehearsalState | null {
    const rehearsal = this.rehearsal;
    if (this.state !== "treino" || rehearsal === null) return null;
    return {
      passo: rehearsal.step.kind,
      indice: rehearsal.stepIndex,
      total: rehearsal.total,
      sucesso: rehearsal.feedback > 0,
      pausado: this.session.paused,
      depois: this.rehearsalNext,
    };
  }

  private bodyState(): BodyState | null {
    const body = this.hub.body;
    if (body === null) return null;
    return {
      segmento: body.segment.key,
      calibrado: body.calibrated,
      visivel: body.visible,
      progresso: body.progress,
      eixos: body.axes(),
    };
  }

  private injectPose(landmarks: readonly Landmark[] | null): void {
    if (!this.params.poseSintetica) throw new Error("pose() só funciona com ?teste=1&pose=sintetica");
    const source = this.hub.preparedSource();
    if (!(source instanceof SyntheticPoseSource)) throw new Error("a fonte de pose não é a sintética");
    source.inject(landmarks);
  }

  /** Voo novo (ou a vitrine dos menus). O mouse consulta a cena que existir no momento. */
  private makeSession(withProfile = false): FlightSession {
    const screen = { screenToPlayerPlane: (x: number, y: number) => this.view?.screenToPlayerPlane(x, y) ?? null };
    if (!withProfile || this.current === null) {
      return new FlightSession(screen, this.params.semente, this.hub, { biomeKey: this.biomeKey });
    }
    const setup = flightSetup(this.profile, this.biomeKey, this.params.semente);
    return new FlightSession(screen, setup.options.seed ?? null, this.hub, {
      biomeKey: this.biomeKey,
      mode: setup.mode,
      run: setup.options,
      onEvent: (name, data) => {
        const sound = sfxForEvent(name, data);
        if (sound !== null) this.sfx(sound);
      },
    });
  }

  // ------------------------------------------------------------ preparação e câmera
  /** Cancelar ou perder a câmera não descarta o voo que estava pausado. */
  private useKeyboard(message = ""): void {
    this.cameraToken += 1;
    this.hub.setControl(KEYBOARD_CONTROL);
    this.saveControl();
    this.cameraMini.show(false);
    if (this.pauseReason !== null) {
      this.showPause(message ? "camera" : "manual", message);
      return;
    }
    this.cameraMsg = message;
    this.showMenu("preparacao");
    this.preparationView.setError(message);
  }

  /** "Decolar": teclado e mouse entram direto; o corpo passa pelo consentimento e pela calibração. */
  takeOff(): void {
    if (this.view === null || this.current === null) return;
    this.cameraMsg = "";
    this.preparationView.setError("");
    this.sfx(SCREEN_SFX.decolagem);
    if (this.hub.segment === null || this.hub.ready) this.startFlight();
    else this.requestCamera();
  }

  private requestCamera(): void {
    if (this.consented) {
      void this.beginCalibration();
    } else {
      this.state = "consentimento";
      this.hideAll();
      this.consentView.show(true, this.hub.controlKey);
    }
  }

  private acceptConsent(): void {
    this.consented = true;
    void this.beginCalibration();
  }

  private async beginCalibration(): Promise<void> {
    const token = ++this.cameraToken;
    this.hideAll();
    this.state = "calibracao";
    this.readyFor = 0;
    this.calibrationView.show(true);
    try {
      await this.hub.startCamera();
    } catch (error) {
      if (token !== this.cameraToken) return;
      this.useKeyboard(error instanceof Error ? error.message : "Não foi possível ligar a câmera.");
    }
  }

  // ------------------------------------------------------------ estados
  private hideScreens(): void {
    this.tutorialView.show(false);
    this.rehearsal = null;
    this.pauseView.show(false);
    this.resultView.show(false);
    this.consentView.show(false);
    this.calibrationView.show(false);
  }

  /** Esconde capa, menus e telas de voo (antes de consentimento, calibração e voo). */
  private hideAll(): void {
    this.hideScreens();
    this.el.start.hidden = true;
    for (const view of this.menus.values()) view.show(false);
    this.screen = null;
  }

  private showHome(): void {
    this.hideAll();
    this.hud.show(false);
    this.cameraMini.show(false);
    this.el.start.hidden = false;
    this.forcedRehearsal = null;
    this.state = "inicio";
    this.pauseReason = null;
    this.session = this.makeSession();
    this.el.startButton.focus();
  }

  private showMenu(screen: MenuScreen): void {
    if (screen === "vila" && this.current !== null && ensureVillageRequests(this.profile)) this.save();
    this.hideScreens();
    this.hud.show(false);
    this.cameraMini.show(false);
    this.forcedRehearsal = null;
    this.el.start.hidden = true;
    for (const [name, view] of this.menus) view.show(name === screen);
    this.screen = screen;
    this.state = screen === "preparacao" ? "preparacao" : "menu";
    this.pauseReason = null;
  }

  /** Depois do consentimento e da calibração: o ensaio de voo (1ª vez ou "Rever voo") ou o voo de verdade. */
  startFlight(): void {
    if (this.view === null) return;
    const forced = this.forcedRehearsal;
    if (this.current !== null && (forced !== null || !this.profile.tutorialVisto)) {
      this.startRehearsal(forced ?? "voo");
      return;
    }
    this.launchFlight();
  }

  private launchFlight(): void {
    if (this.view === null) return;
    this.syncScene();
    this.session = this.makeSession(true);
    this.hud.reset();
    this.hideAll();
    this.hud.show(true);
    this.cameraMini.show(this.hub.usesBody);
    this.pauseReason = null;
    this.state = "voo";
    this.el.canvas.focus();
  }

  // ------------------------------------------------------------ ensaio de voo
  /**
   * Treino sem vidas e sem pontuação (TutorialScene do Python): voo sem sorteio de objetos, avião
   * invencível. Ao terminar ou pular, grava `tutorialVisto` e segue para `next` (o voo, ou a tela de origem).
   */
  private startRehearsal(next: "voo" | MenuScreen): void {
    if (this.view === null || this.current === null) return;
    const setup = flightSetup(this.profile, this.biomeKey, this.params.semente);
    this.syncScene();
    const screen = { screenToPlayerPlane: (x: number, y: number) => this.view?.screenToPlayerPlane(x, y) ?? null };
    this.session = new FlightSession(screen, this.params.semente, this.hub, {
      biomeKey: this.biomeKey,
      mode: setup.mode,
      run: { ...setup.options, intro: false, spawnEnabled: false, sessionLimitS: 0, exploration: false },
      onStep: () => this.rehearsalStep(),
    });
    prepareRehearsalRun(this.session.run);
    this.hideAll();
    this.forcedRehearsal = null;
    this.hud.show(false);
    this.cameraMini.show(this.hub.usesBody);
    this.rehearsal = new Rehearsal(this.session.run, biome(this.biomeKey));
    this.rehearsalNext = next;
    this.pauseReason = null;
    this.state = "treino";
    this.tutorialView.show(true);
    this.showRehearsalStep();
    this.el.canvas.focus();
  }

  private showRehearsalStep(): void {
    const rehearsal = this.rehearsal;
    if (rehearsal === null) return;
    this.tutorialView.setStep(
      rehearsal.step,
      rehearsal.stepIndex,
      rehearsal.total,
      this.rehearsalNext === "voo" ? "Voltar ao mapa" : "Voltar às opções",
    );
    this.tutorialView.setSuccess(false);
  }

  /** Depois de cada passo das regras: o passo foi cumprido? */
  private rehearsalStep(): void {
    if (this.state !== "treino" || this.rehearsal === null) return;
    if (this.rehearsal.check()) {
      this.tutorialView.setSuccess(true);
      this.services.audio.playSfx("sfx_estrela", 0.65);
    }
  }

  /** Passa o tempo do "Muito bem!" e segue sozinho para o próximo passo. */
  private afterRehearsal(dt: number): void {
    if (this.rehearsal === null || this.session.paused) return;
    if (this.rehearsal.tick(dt)) this.advanceRehearsal();
  }

  private advanceRehearsal(): void {
    const rehearsal = this.rehearsal;
    if (this.state !== "treino" || rehearsal === null) return;
    if (!rehearsal.advance()) {
      this.finishRehearsal();
      return;
    }
    this.session.keys.clear(); // a seta mantida ao concluir um passo não pilota o próximo às cegas
    this.showRehearsalStep();
  }

  /** Terminou ou pulou: o piloto já viu o ensaio e o jogo segue (voo, ou a tela de onde veio). */
  private finishRehearsal(): void {
    if (this.state !== "treino" || this.current === null) return;
    const next = this.rehearsalNext;
    this.profile.tutorialVisto = true;
    this.save();
    this.session.keys.clear();
    if (next === "voo") {
      this.launchFlight();
    } else {
      this.session = this.makeSession();
      this.showMenu(next);
    }
  }

  /** Saiu sem terminar (Esc, "Voltar ao mapa"): não marca o ensaio como visto. */
  private leaveRehearsal(): void {
    if (this.state !== "treino") return;
    const next = this.rehearsalNext;
    this.session.keys.clear();
    this.session = this.makeSession();
    this.showMenu(next === "voo" ? "mapa" : next);
  }

  private setRehearsalPaused(paused: boolean): void {
    if (this.state !== "treino" || this.session.paused === paused) return;
    if (paused) {
      if (!this.session.pause()) return;
    } else {
      this.session.resume();
    }
    this.tutorialView.setPaused(paused);
  }

  pause(reason: PauseReason = "manual"): void {
    if (this.state !== "voo" || !this.session.pause()) return;
    this.showPause(reason);
  }

  private showPause(reason: PauseReason, message = ""): void {
    this.optionsView.show(false);
    this.screen = null;
    this.consentView.show(false);
    this.calibrationView.show(false);
    this.state = "pausa";
    this.pauseReason = reason;
    this.hud.show(true);
    this.cameraMini.show(this.hub.usesBody);
    this.dwell.reset();
    this.pauseView.setMessage(message || this.pauseText(reason), reason !== "manual");
    this.pauseView.show(true);
  }

  private openPauseOptions(): void {
    if (this.state !== "pausa") return;
    // Ao abrir as opções, voltar à frente da câmera não deve retomar o voo sozinho.
    this.pauseReason = "manual";
    this.pauseView.show(false);
    this.hud.show(false);
    this.cameraMini.show(false);
    this.screen = "opcoes";
    this.dwell.reset();
    this.optionsView.openPaused(() => this.showPause("manual"));
  }

  resume(): void {
    if (this.state !== "pausa" || this.screen !== null) return;
    this.session.resume();
    this.state = "voo";
    this.pauseReason = null;
    this.pauseView.show(false);
    this.el.canvas.focus();
  }

  quit(): void {
    if (this.state !== "pausa" && this.state !== "voo") return;
    this.session.quit();
    this.pauseView.show(false);
    this.endFlight();
  }

  /** Do resultado de volta à vila. */
  goVillage(): void {
    this.resultView.show(false);
    this.session = this.makeSession();
    this.showMenu("vila");
  }

  private endFlight(): void {
    this.state = "resultado";
    this.pauseReason = null;
    this.session.keys.clear();
    this.hud.show(false);
    this.hud.reset();
    this.cameraMini.show(false);
    const run = this.session.run;
    let extra: ResultExtra | null = null;
    let next: string | null = null;
    if (this.current !== null) {
      const settled = applyRun(this.profile, run);
      ensureVillageRequests(this.profile);
      this.save();
      extra = {
        newStars: settled.newStars,
        newRecord: settled.newRecord,
        record: recordOf(this.profile, run.biome.key, run.mode),
      };
      const hint = nextBuildHint(this.profile);
      next = hint === null ? null : `${hint.label}: ${hint.upgrade.name}`;
    }
    this.resultView.render(resultModel(run, extra), next);
    this.resultView.show(true);
  }

  private pauseText(reason: PauseReason): string {
    if (reason === "camera") return "A câmera parou. Você pode continuar com teclado e mouse.";
    if (reason === "ausencia") return "Volte para a frente da câmera";
    return this.hub.usesBody ? PAUSE_HINT_BODY : PAUSE_HINT;
  }

  // --------------------------------------------------------------- laço
  private onKeyDown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((this.state === "menu" || this.state === "preparacao") && e.code === "Escape") {
      e.preventDefault();
      const view = this.screen === null ? undefined : this.menus.get(this.screen);
      view?.back();
      return;
    }
    if (this.pauseReason !== null && e.code === "Escape" && (this.screen === "opcoes" || this.state !== "pausa")) {
      e.preventDefault();
      if (!e.repeat) {
        if (this.screen === "opcoes") this.optionsView.back();
        else this.useKeyboard();
      }
      return;
    }
    if (this.state === "treino") {
      // Esc e Backspace saem do ensaio, P pausa e retoma (como no Python); as setas pilotam.
      if (e.code === "Escape" || e.code === "Backspace") {
        e.preventDefault();
        this.leaveRehearsal();
      } else if (e.code === "KeyP") {
        e.preventDefault();
        if (!e.repeat) this.setRehearsalPaused(!this.session.paused);
      } else if (flightKey(e.code) !== null && !this.session.paused) {
        e.preventDefault();
        this.session.keys.down(e.code);
      }
      return;
    }
    if (isPauseKey(e.code)) {
      if (e.repeat) return;
      if (this.state === "voo") {
        e.preventDefault();
        this.pause();
      } else if (this.state === "pausa") {
        e.preventDefault();
        this.resume();
      }
      return;
    }
    if (this.state === "voo" && flightKey(e.code) !== null) {
      e.preventDefault();
      this.session.keys.down(e.code);
    }
  }

  private resize(): void {
    this.view?.resize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio || 1, 2));
  }

  private frame(time: number): void {
    requestAnimationFrame((t) => this.frame(t));
    const dt = Math.max(0, (time - this.last) / 1000);
    this.last = time;
    const view = this.view;
    if (view === null) return;
    this.updateBody(dt);
    if (this.state === "voo") {
      this.session.frame(dt);
      const quality = this.params.qualidade === null ? this.governor.sample(dt) : null;
      if (quality !== null) view.setQuality(quality);
      this.afterStep(dt);
    } else if (this.pauseReason !== null) {
      this.session.frame(dt);
    } else if (this.state === "treino") {
      this.session.frame(dt);
      this.afterRehearsal(dt);
    } else if (this.screen !== null) {
      this.menus.get(this.screen)?.update(dt);
    }
    this.updateDwell(dt);
    this.syncMusic();
    if (this.state === "inicio" || this.screen !== null) return;
    view.render(this.session.run, this.pauseReason !== null ? 0 : dt);
    if (this.state === "treino") this.updateRehearsalCue(view);
  }

  /** Só a seta de coleta aponta para um objeto. As demais indicam a direção da manobra. */
  private updateRehearsalCue(view: SceneView): void {
    const rehearsal = this.rehearsal;
    if (rehearsal === null) return;
    const plane = view.planeToScreen();
    const kind = rehearsal.step.kind;
    const trial = kind === "collect" ? rehearsal.trial : null;
    const target = plane && trial ? view.worldToScreen(trial.x, trial.y, trial.z) : null;
    this.tutorialView.setCue(plane === null ? null : { kind, plane, target });
  }

  /** Lê a câmera e reage: erro, calibração, pausa por ausência, retomada e miniatura. */
  private updateBody(dt: number): void {
    const hub = this.hub;
    hub.update(dt);
    const body = hub.body;
    if (body === null) {
      const segment = hub.segment;
      if (this.state === "calibracao" && segment !== null) {
        if (hub.source?.error) {
          this.cameraLost(hub.source.error);
          return;
        }
        this.calibrationView.update({
          segment,
          phase: "abrindo",
          progress: 0,
          visible: false,
          landmarks: null,
          video: null,
        });
      }
      return;
    }
    if (body.error !== null) {
      this.cameraLost(body.error);
      return;
    }
    if (this.state === "calibracao") {
      const phase = hub.ready ? "pronto" : "calibrando";
      this.calibrationView.update({
        segment: body.segment,
        phase,
        progress: body.progress,
        visible: body.visible,
        landmarks: body.landmarks,
        video: hub.source?.video ?? null,
      });
      if (hub.ready) {
        this.readyFor += dt;
        if (this.readyFor >= READY_HOLD_S) {
          if (this.pauseReason !== null) {
            this.saveControl();
            this.showPause("manual");
          } else {
            this.startFlight();
          }
        }
      } else {
        this.readyFor = 0;
      }
      return;
    }
    const mode: PresenceMode =
      this.state === "voo"
        ? "voo"
        : this.state === "pausa" && this.pauseReason === "ausencia"
          ? "pausa-ausencia"
          : "outro";
    const action = presenceAction(body, mode);
    if (action === "pausar") this.pause("ausencia");
    else if (action === "retomar") this.resume();
    if (this.state === "pausa" && this.pauseReason === "ausencia") {
      this.pauseView.setMessage(this.absenceText(), true);
    }
    if (!this.cameraMini.el.hidden) {
      this.cameraMini.update(hub.source?.video ?? null, body.landmarks, body.segment, presenceStatus(body));
    }
  }

  private absenceText(): string {
    const body = this.hub.body;
    if (body === null || body.calibrated || !body.visible) return "Volte para a frente da câmera";
    const percent = Math.round(body.progress * 100);
    if (percent !== this.absenceKey) {
      this.absenceKey = percent;
      this.absenceCache = `Fique parado para calibrar de novo (${percent}%)`;
    }
    return this.absenceCache;
  }

  /** A câmera parou (cabo, permissão retirada): segue com teclado e mouse. */
  private cameraLost(message: string): void {
    if (this.state === "calibracao" || this.state === "consentimento" || this.state === "pausa") {
      this.useKeyboard(message);
      return;
    }
    this.hub.setControl(KEYBOARD_CONTROL);
    this.saveControl();
    this.cameraMini.show(false);
    if (this.state === "voo") {
      this.pause("camera");
    } else {
      this.cameraMsg = message;
      this.preparationView.setError(message);
    }
  }

  // ----------------------------------------------------------- permanência
  /** Telas em que o cursor do corpo seleciona botões por permanência. */
  private dwellScope(): HTMLElement | null {
    if (this.state === "pausa") return this.screen === "opcoes" ? this.optionsView.el : this.pauseView.el;
    if (this.state === "resultado") return this.resultView.el;
    if (this.state === "treino") return this.tutorialView.el;
    if (this.state === "inicio") return this.el.start;
    if ((this.state === "menu" || this.state === "preparacao") && this.screen !== null) {
      return this.menus.get(this.screen)?.el ?? null;
    }
    return null;
  }

  /** Permanência do botão: a do piloto (mais lenta nos editores) ou a padrão antes de haver piloto. */
  private dwellSeconds(): number {
    if (this.current === null) return DWELL_S;
    const view = this.screen === null ? undefined : this.menus.get(this.screen);
    return dwellFor(this.profile.opcoes, view?.editor === true && this.state === "menu");
  }

  private updateDwell(dt: number): void {
    const scope = this.dwellScope();
    const mouseBusy = performance.now() / 1000 - this.mouseMovedAt <= MOUSE_PRIORITY_S;
    const pointer = scope === null || mouseBusy ? null : this.hub.pointer(window.innerWidth, window.innerHeight);
    if (scope === null || (pointer === null && !this.hub.usesBody)) {
      this.cursorView.update(null, 0);
      this.setDwellTarget(null);
      this.dwell.reset();
      return;
    }
    const seconds = this.dwellSeconds();
    // Retângulos lidos a cada quadro (botões se movem nas animações); objetos e chaves reaproveitados.
    const buttons = this.dwellRects;
    const elements = this.dwellButtons;
    let count = 0;
    for (const button of scope.getElementsByTagName("button")) {
      const rect = button.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      let entry = buttons[count];
      if (entry === undefined) {
        entry = { key: String(count), rect: { x: 0, y: 0, w: 0, h: 0 }, enabled: true };
        buttons.push(entry);
      }
      entry.rect.x = rect.left;
      entry.rect.y = rect.top;
      entry.rect.w = rect.width;
      entry.rect.h = rect.height;
      entry.enabled = !button.disabled;
      elements[count] = button;
      count += 1;
    }
    buttons.length = count;
    elements.length = count;
    const hit = this.dwell.update(dt, pointer, buttons, seconds);
    const hover = this.dwell.hover === null ? null : (this.dwellButtons[Number(this.dwell.hover)] ?? null);
    this.setDwellTarget(this.dwell.armed ? hover : null);
    this.cursorView.update(pointer, this.dwell.progress(seconds));
    if (hit !== null) this.dwellButtons[Number(hit)]?.click();
  }

  private setDwellTarget(button: HTMLButtonElement | null): void {
    if (button === this.dwellTarget) return;
    this.dwellTarget?.classList.remove("botao--alvo");
    button?.classList.add("botao--alvo");
    this.dwellTarget = button;
  }

  /** Atualiza o HUD e reage a batida e a fim de voo. */
  private afterStep(dt: number): void {
    const session = this.session;
    const options = this.current === null ? null : this.profile.opcoes;
    const strong = options === null || options.efeitosFortes;
    const calm = options !== null && options.reduzirMovimento;
    if (session.takeHits() > 0 && strong) {
      this.hud.hitFlash(); // clarão: só com efeitos fortes
      if (!calm) {
        this.tremor = 0.28; // tremor da tela: só com efeitos fortes e sem "reduzir movimento"
        this.el.canvas.classList.add("tremor");
      }
    }
    if (this.tremor > 0) {
      this.tremor -= dt;
      if (this.tremor <= 0) this.el.canvas.classList.remove("tremor");
    }
    // Dois modelos alternados: o HudView compara o novo com o anterior.
    this.hudFlip = !this.hudFlip;
    this.hud.update(hudModel(session.run, this.hudFlip ? this.hudModels[0] : this.hudModels[1]));
    this.hud.syncBanners(session.banners.items);
    if (session.run.finished) this.endFlight();
  }

  private accelerate(seconds: number): GameState {
    if (this.state === "treino") {
      const steps = Math.round(seconds / STEP_S);
      for (let i = 0; i < steps && this.state === "treino"; i++) {
        this.session.step(STEP_S);
        this.afterRehearsal(STEP_S);
      }
      return this.state;
    }
    if (this.state !== "voo") return this.state;
    const steps = Math.round(seconds / STEP_S);
    for (let i = 0; i < steps && !this.session.run.finished; i++) this.session.step(STEP_S);
    this.afterStep(0);
    return this.state;
  }
}
