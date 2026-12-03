import { flightKey, isPauseKey } from "../input/keys";
import type { FlightRun } from "../rules";
import { hudModel } from "../ui/hud";
import { resultModel } from "../ui/result";
import { HudView, PauseView, ResultView } from "../ui/screens";
import type { TestParams } from "./params";
import { QualityGovernor } from "./quality";
import { FlightSession, biome } from "./session";
import { STEP_S } from "./stepper";
import type { SceneView, ViewFactory } from "./view";

export type GameState = "inicio" | "voo" | "pausa" | "resultado";

/** O que a página de testes (?teste=1) enxerga em window.__dobramundo. */
export interface TestHook {
  readonly run: FlightRun;
  readonly estado: GameState;
  /** Avança o voo em passos fixos, sem esperar o relógio. Devolve o estado ao final. */
  acelerar(segundos: number): GameState;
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
  /** Onde entram o HUD, a pausa e o resultado. */
  ui: HTMLElement;
}

/** Laço do jogo: tela inicial, voo, pausa e resultado, sobre o canvas da cena. */
export class Game {
  state: GameState = "inicio";
  private view: SceneView | null = null;
  private session: FlightSession;
  private readonly hud: HudView;
  private readonly pauseView: PauseView;
  private readonly resultView: ResultView;
  private readonly governor = new QualityGovernor();
  private last = 0;
  private tremor = 0;

  constructor(
    private readonly el: GameElements,
    private readonly createView: ViewFactory,
    private readonly params: TestParams,
  ) {
    this.session = this.makeSession();
    this.hud = new HudView(() => this.pause(), biome().city);
    this.pauseView = new PauseView(
      () => this.resume(),
      () => this.quit(),
    );
    this.resultView = new ResultView(
      () => this.startFlight(),
      () => this.goHome(),
    );
    el.ui.append(this.hud.el, this.pauseView.el, this.resultView.el);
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
    this.el.startButton.addEventListener("click", () => this.startFlight());
    if (this.params.teste) this.exposeTestHook();
    requestAnimationFrame((t) => {
      this.last = t;
      requestAnimationFrame((time) => this.frame(time));
    });
  }

  private exposeTestHook(): void {
    const hook = {
      acelerar: (segundos: number) => this.accelerate(segundos),
    } as TestHook;
    Object.defineProperties(hook, {
      run: { get: () => this.session.run, enumerable: true },
      estado: { get: () => this.state, enumerable: true },
    });
    window.__dobramundo = hook;
  }

  /** Voo novo (ou a vitrine da tela inicial). O mouse consulta a cena que existir no momento. */
  private makeSession(): FlightSession {
    return new FlightSession(
      { screenToPlayerPlane: (x, y) => this.view?.screenToPlayerPlane(x, y) ?? null },
      this.params.semente,
    );
  }

  // ------------------------------------------------------------ estados
  startFlight(): void {
    if (this.view === null) return;
    this.session = this.makeSession();
    this.hud.reset();
    this.el.start.hidden = true;
    this.pauseView.show(false);
    this.resultView.show(false);
    this.hud.show(true);
    this.state = "voo";
    this.el.canvas.focus();
  }

  pause(): void {
    if (this.state !== "voo" || !this.session.pause()) return;
    this.state = "pausa";
    this.pauseView.show(true);
  }

  resume(): void {
    if (this.state !== "pausa") return;
    this.session.resume();
    this.state = "voo";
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
    this.hud.show(false);
    this.el.start.hidden = false;
    this.state = "inicio";
    this.session = this.makeSession();
    this.el.startButton.focus();
  }

  private endFlight(): void {
    this.state = "resultado";
    this.session.keys.clear();
    this.hud.show(false);
    this.hud.reset();
    this.resultView.render(resultModel(this.session.run));
    this.resultView.show(true);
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
    if (this.state === "voo") {
      this.session.frame(dt);
      const quality = this.governor.sample(dt);
      if (quality !== null) view.setQuality(quality);
      this.afterStep(dt);
    } else if (this.state === "pausa") {
      this.session.frame(dt);
    }
    view.render(this.session.run, this.state === "pausa" ? 0 : dt);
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
