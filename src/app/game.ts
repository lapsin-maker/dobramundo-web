import { DWELL_S, DwellMenu } from "../input/dwell";
import type { DwellButton } from "../input/dwell";
import { flightKey, isPauseKey } from "../input/keys";
import type { Landmark } from "../input/pose";
import { presenceAction, presenceStatus } from "../input/presence";
import type { PresenceMode } from "../input/presence";
import { SyntheticPoseSource } from "../input/syntheticPose";
import type { CameraSource } from "../input/webcam";
import type { FlightRun } from "../rules";
import { CameraMini, DwellCursorView } from "../ui/camera";
import { CalibrationView, ConsentView, ControlPicker } from "../ui/controle";
import { hudModel } from "../ui/hud";
import { resultModel } from "../ui/result";
import { HudView, PAUSE_HINT, PAUSE_HINT_BODY, PauseView, ResultView } from "../ui/screens";
import { BodyHub, KEYBOARD_CONTROL } from "./bodyHub";
import type { TestParams } from "./params";
import { QualityGovernor } from "./quality";
import { FlightSession, biome } from "./session";
import { STEP_S } from "./stepper";
import type { SceneView, ViewFactory } from "./view";

export type GameState = "inicio" | "consentimento" | "calibracao" | "voo" | "pausa" | "resultado";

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

/** O que a página de testes (?teste=1) enxerga em window.__dobramundo. */
export interface TestHook {
  readonly run: FlightRun;
  readonly estado: GameState;
  /** Motivo da pausa atual, ou null fora da pausa. */
  readonly pausaMotivo: PauseReason | null;
  /** Estado do controle corporal, ou null com teclado e mouse. */
  readonly corpo: BodyState | null;
  /** Avança o voo em passos fixos, sem esperar o relógio. Devolve o estado ao final. */
  acelerar(segundos: number): GameState;
  /** Com ?pose=sintetica: injeta os 33 pontos que a "câmera" vai ver (null = ninguém na imagem). */
  pose(landmarks: readonly Landmark[] | null): void;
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
  /** Onde aparece o erro da câmera na capa. */
  cameraError: HTMLElement;
  /** Onde entra a escolha de controle na capa. */
  controlSlot: HTMLElement;
  /** Onde entram o HUD, a pausa e o resultado. */
  ui: HTMLElement;
}

/** Cria a fonte de pontos (a webcam, ou a sintética dos testes). */
export type PoseSourceFactory = () => CameraSource;

/** Segundos que o "Pronto!" fica na tela antes de voar. */
const READY_HOLD_S = 0.6;
/** Com o mouse em uso nesse tempo, o cursor do corpo não compete com ele. */
const MOUSE_PRIORITY_S = 2;

/** Laço do jogo: tela inicial, voo, pausa e resultado, sobre o canvas da cena. */
export class Game {
  state: GameState = "inicio";
  pauseReason: PauseReason | null = null;
  private view: SceneView | null = null;
  private session: FlightSession;
  private readonly hud: HudView;
  private readonly pauseView: PauseView;
  private readonly resultView: ResultView;
  private readonly picker: ControlPicker;
  private readonly consentView: ConsentView;
  private readonly calibrationView: CalibrationView;
  private readonly cameraMini = new CameraMini();
  private readonly cursorView = new DwellCursorView();
  private readonly hub: BodyHub;
  private readonly dwell = new DwellMenu();
  private readonly governor = new QualityGovernor();
  private last = 0;
  private tremor = 0;
  /** Consentimento da câmera nesta visita à página (não é guardado em disco). */
  private consented = false;
  private cameraToken = 0;
  private readyFor = 0;
  private mouseMovedAt = Number.NEGATIVE_INFINITY;
  private dwellButtons: HTMLButtonElement[] = [];
  private dwellTarget: HTMLButtonElement | null = null;

  constructor(
    private readonly el: GameElements,
    private readonly createView: ViewFactory,
    private readonly params: TestParams,
    createPoseSource: PoseSourceFactory,
  ) {
    this.hub = new BodyHub(createPoseSource);
    this.session = this.makeSession();
    this.hud = new HudView(() => this.pause(), biome().city);
    this.pauseView = new PauseView(
      () => this.resume(),
      () => this.quit(),
    );
    this.resultView = new ResultView(
      () => this.chooseStart(),
      () => this.goHome(),
    );
    this.picker = new ControlPicker((key) => this.selectControl(key));
    this.consentView = new ConsentView(
      () => this.acceptConsent(),
      () => this.useKeyboard(),
    );
    this.calibrationView = new CalibrationView(() => this.useKeyboard());
    el.controlSlot.append(this.picker.el);
    el.ui.append(
      this.hud.el,
      this.pauseView.el,
      this.resultView.el,
      this.consentView.el,
      this.calibrationView.el,
      this.cameraMini.el,
    );
    document.body.append(this.cursorView.el);
  }

  /** Liga a cena, a entrada e o laço. */
  init(): void {
    try {
      this.view = this.createView(this.el.canvas, biome());
    } catch (error) {
      console.warn("Não foi possível iniciar a cena 3D", error);
      this.el.startError.hidden = false;
      this.el.startButton.disabled = true;
      return;
    }
    this.resize();
    window.addEventListener("resize", () => this.resize());
    window.addEventListener("keydown", (e) => this.onKeyDown(e));
    window.addEventListener("keyup", (e) => this.session.keys.up(e.code));
    window.addEventListener("blur", () => this.session.keys.clear());
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") this.mouseMovedAt = performance.now() / 1000;
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.pause();
    });
    const canvas = this.el.canvas;
    const toCanvas = (e: PointerEvent): [number, number] => {
      const rect = canvas.getBoundingClientRect();
      return [e.clientX - rect.left, e.clientY - rect.top];
    };
    canvas.addEventListener("pointermove", (e) => {
      if (this.state === "voo") this.session.pointer.move(...toCanvas(e));
    });
    canvas.addEventListener("pointerdown", (e) => {
      if (this.state === "voo") this.session.pointer.move(...toCanvas(e));
    });
    canvas.addEventListener("pointerleave", () => this.session.pointer.leave());
    canvas.addEventListener("pointerup", (e) => {
      if (e.pointerType !== "mouse") this.session.pointer.leave();
    });
    canvas.addEventListener("pointercancel", () => this.session.pointer.leave());
    this.el.startButton.addEventListener("click", () => this.chooseStart());
    if (this.params.teste) this.exposeTestHook();
    requestAnimationFrame((t) => {
      this.last = t;
      requestAnimationFrame((time) => this.frame(time));
    });
  }

  private exposeTestHook(): void {
    const hook = {
      acelerar: (segundos: number) => this.accelerate(segundos),
      pose: (landmarks: readonly Landmark[] | null) => this.injectPose(landmarks),
    } as TestHook;
    Object.defineProperties(hook, {
      run: { get: () => this.session.run, enumerable: true },
      estado: { get: () => this.state, enumerable: true },
      pausaMotivo: { get: () => this.pauseReason, enumerable: true },
      corpo: { get: () => this.bodyState(), enumerable: true },
    });
    window.__dobramundo = hook;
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

  /** Voo novo (ou a vitrine da tela inicial). O mouse consulta a cena que existir no momento. */
  private makeSession(): FlightSession {
    return new FlightSession(
      { screenToPlayerPlane: (x, y) => this.view?.screenToPlayerPlane(x, y) ?? null },
      this.params.semente,
      this.hub,
    );
  }

  // ------------------------------------------------------- escolha de controle
  private selectControl(key: string): void {
    this.hub.setControl(key);
    this.picker.select(this.hub.controlKey);
    this.el.cameraError.hidden = true;
  }

  /** Volta para teclado e mouse (a câmera desliga) e para a capa. */
  private useKeyboard(): void {
    this.cameraToken += 1;
    this.selectControl(KEYBOARD_CONTROL);
    this.showHome();
  }

  /** "Voar": teclado e mouse entram direto; o corpo passa pelo consentimento e pela calibração. */
  chooseStart(): void {
    if (this.view === null) return;
    this.el.cameraError.hidden = true;
    if (this.hub.segment === null || this.hub.ready) {
      this.startFlight();
    } else if (this.consented) {
      void this.beginCalibration();
    } else {
      this.state = "consentimento";
      this.hideScreens();
      this.el.start.hidden = true;
      this.consentView.show(true, this.hub.controlKey);
    }
  }

  private acceptConsent(): void {
    this.consented = true;
    void this.beginCalibration();
  }

  private async beginCalibration(): Promise<void> {
    const token = ++this.cameraToken;
    this.hideScreens();
    this.el.start.hidden = true;
    this.state = "calibracao";
    this.readyFor = 0;
    this.calibrationView.show(true);
    try {
      await this.hub.startCamera();
    } catch (error) {
      if (token !== this.cameraToken) return;
      this.failCamera(error instanceof Error ? error.message : "Não foi possível ligar a câmera.");
    }
  }

  /** A câmera não ligou ou parou: volta à capa com a mensagem e segue com teclado e mouse. */
  private failCamera(message: string): void {
    this.selectControl(KEYBOARD_CONTROL);
    this.showHome();
    setMessage(this.el.cameraError, message);
  }

  // ------------------------------------------------------------ estados
  private hideScreens(): void {
    this.pauseView.show(false);
    this.resultView.show(false);
    this.consentView.show(false);
    this.calibrationView.show(false);
  }

  private showHome(): void {
    this.hideScreens();
    this.hud.show(false);
    this.cameraMini.show(false);
    this.el.start.hidden = false;
    this.state = "inicio";
    this.pauseReason = null;
    this.session = this.makeSession();
    this.el.startButton.focus();
  }

  startFlight(): void {
    if (this.view === null) return;
    this.session = this.makeSession();
    this.hud.reset();
    this.el.start.hidden = true;
    this.hideScreens();
    this.hud.show(true);
    this.cameraMini.show(this.hub.usesBody);
    this.pauseReason = null;
    this.state = "voo";
    this.el.canvas.focus();
  }

  pause(reason: PauseReason = "manual"): void {
    if (this.state !== "voo" || !this.session.pause()) return;
    this.state = "pausa";
    this.pauseReason = reason;
    this.pauseView.setMessage(this.pauseText(reason), reason !== "manual");
    this.pauseView.show(true);
  }

  resume(): void {
    if (this.state !== "pausa") return;
    this.session.resume();
    this.state = "voo";
    this.pauseReason = null;
    this.pauseView.show(false);
  }

  quit(): void {
    if (this.state !== "pausa" && this.state !== "voo") return;
    this.session.quit();
    this.pauseView.show(false);
    this.endFlight();
  }

  goHome(): void {
    this.resultView.show(false);
    this.showHome();
  }

  private endFlight(): void {
    this.state = "resultado";
    this.pauseReason = null;
    this.session.keys.clear();
    this.hud.show(false);
    this.hud.reset();
    this.cameraMini.show(false);
    this.resultView.render(resultModel(this.session.run));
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
      const quality = this.governor.sample(dt);
      if (quality !== null) view.setQuality(quality);
      this.afterStep(dt);
    } else if (this.state === "pausa") {
      this.session.frame(dt);
    }
    this.updateDwell(dt);
    view.render(this.session.run, this.state === "pausa" ? 0 : dt);
  }

  /** Lê a câmera e reage: erro, calibração, pausa por ausência, retomada e miniatura. */
  private updateBody(dt: number): void {
    const hub = this.hub;
    hub.update(dt);
    const body = hub.body;
    if (body === null) {
      const segment = hub.segment;
      if (this.state === "calibracao" && segment !== null) {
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
      const phase = body.calibrated ? "pronto" : "calibrando";
      this.calibrationView.update({
        segment: body.segment,
        phase,
        progress: body.progress,
        visible: body.visible,
        landmarks: body.landmarks,
        video: hub.source?.video ?? null,
      });
      if (body.calibrated) {
        this.readyFor += dt;
        if (this.readyFor >= READY_HOLD_S) this.startFlight();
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
    if (this.state === "voo" || this.state === "pausa") {
      this.cameraMini.update(hub.source?.video ?? null, body.landmarks, body.segment, presenceStatus(body));
    }
  }

  private absenceText(): string {
    const body = this.hub.body;
    if (body === null || body.calibrated || !body.visible) return "Volte para a frente da câmera";
    return `Fique parado para calibrar de novo (${Math.round(body.progress * 100)}%)`;
  }

  /** A câmera parou (cabo, permissão retirada): segue com teclado e mouse. */
  private cameraLost(message: string): void {
    const state = this.state;
    this.cameraToken += 1;
    this.selectControl(KEYBOARD_CONTROL);
    this.cameraMini.show(false);
    if (state === "calibracao" || state === "consentimento") {
      this.failCamera(message);
    } else if (state === "voo") {
      this.pause("camera");
    } else if (state === "pausa") {
      this.pauseReason = "camera";
      this.pauseView.setMessage(this.pauseText("camera"), true);
    } else {
      setMessage(this.el.cameraError, message);
    }
  }

  // ----------------------------------------------------------- permanência
  /** Telas em que o cursor do corpo seleciona botões por permanência. */
  private dwellScope(): HTMLElement | null {
    if (this.state === "pausa") return this.pauseView.el;
    if (this.state === "resultado") return this.resultView.el;
    if (this.state === "inicio") return this.el.start;
    return null;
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
    const buttons: DwellButton[] = [];
    this.dwellButtons = [];
    for (const button of scope.querySelectorAll("button")) {
      const rect = button.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      buttons.push({
        key: String(this.dwellButtons.length),
        rect: { x: rect.left, y: rect.top, w: rect.width, h: rect.height },
        enabled: !button.disabled,
      });
      this.dwellButtons.push(button);
    }
    const hit = this.dwell.update(dt, pointer, buttons, DWELL_S);
    const hover = this.dwell.hover === null ? null : (this.dwellButtons[Number(this.dwell.hover)] ?? null);
    this.setDwellTarget(this.dwell.armed ? hover : null);
    this.cursorView.update(pointer, this.dwell.progress(DWELL_S));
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
    if (session.takeHits() > 0) {
      this.hud.hitFlash();
      this.tremor = 0.28;
      this.el.canvas.classList.add("tremor");
    }
    if (this.tremor > 0) {
      this.tremor -= dt;
      if (this.tremor <= 0) this.el.canvas.classList.remove("tremor");
    }
    this.hud.update(hudModel(session.run));
    this.hud.syncBanners(session.banners.items);
    if (session.run.finished) this.endFlight();
  }

  private accelerate(seconds: number): GameState {
    if (this.state !== "voo") return this.state;
    const steps = Math.round(seconds / STEP_S);
    for (let i = 0; i < steps && !this.session.run.finished; i++) this.session.step(STEP_S);
    this.afterStep(0);
    return this.state;
  }
}

function setMessage(el: HTMLElement, message: string): void {
  el.textContent = message;
  el.hidden = false;
}
