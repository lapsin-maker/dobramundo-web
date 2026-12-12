import { BIOMES } from "../content";
import type { Biome } from "../content";
import { MANEUVERS } from "../content";
import { FlightRun } from "../rules";
import type { FlightRunOptions } from "../rules";
import { KeyboardControl } from "../input/keys";
import { PointerControl } from "../input/pointer";
import type { Command } from "../input/pointer";
import { BannerList, bannerFor, departureBanner } from "../ui/banners";
import { FixedStepper } from "./stepper";
import type { SceneView } from "./view";

/**
 * O corpo (webcam) como fonte de comando: alvo de posição (-1..1) ou null se não está controlando; no
 * controle por velocidade, `velocity()` dá os eixos (-1..1), como em `InputHub.flight_command` do Python.
 */
export interface BodyTarget {
  target(): Command | null;
  velocity?(): Command | null;
}

/** Bioma de abertura (a vitrine dos menus e o primeiro destino). */
export const BIOME_KEY = "amazonia";
/** Biomas jogáveis: Amazônia (Manaus) e Caatinga (Petrolina). */
export const PLAYABLE_BIOMES: readonly string[] = [BIOME_KEY, "caatinga"];

export function biome(key: string = BIOME_KEY): Biome {
  const found = BIOMES[key];
  if (found === undefined) throw new Error(`bioma ${key} não encontrado`);
  return found;
}

/** Bioma pedido, se for jogável; senão o de abertura. */
export function playableBiomeKey(key: string | undefined): string {
  return key !== undefined && PLAYABLE_BIOMES.includes(key) ? key : BIOME_KEY;
}

/** O que muda o voo: modo e opções do FlightRun (vêm do perfil) e o aviso de cada acontecimento. */
export interface SessionSetup {
  /** Bioma do voo (padrão: Amazônia). */
  biomeKey?: string;
  mode?: string;
  run?: FlightRunOptions;
  onEvent?: (name: string, data: unknown) => void;
  /** Chamado depois de cada passo fixo das regras (o ensaio confere o passo aqui). */
  onStep?: () => void;
}

/** Cria o voo do bioma: sem opções, modo Normal com abertura didática, como no Python. */
export function newRun(seed: number | null, setup: SessionSetup = {}): FlightRun {
  const options: FlightRunOptions = setup.run ?? { intro: true, maneuvers: MANEUVERS };
  return new FlightRun(biome(playableBiomeKey(setup.biomeKey)), setup.mode ?? "normal", { ...options, seed });
}

/** Um voo em andamento: junta as regras, a entrada, o passo fixo e os banners (sem DOM). */
export class FlightSession {
  run: FlightRun;
  readonly keys = new KeyboardControl();
  readonly pointer = new PointerControl();
  readonly stepper = new FixedStepper();
  readonly banners = new BannerList();
  paused = false;
  started = false;
  /** Contagem de batidas desde o último `takeHits()`. */
  private hits = 0;
  /** Comando do passo atual (ver `resolveCommand`). */
  private cmdIx = 0;
  private cmdIy = 0;
  private cmdTarget: [number, number] | null = null;
  private readonly toPlayerPlane = (x: number, y: number): { x: number; y: number } | null =>
    this.view.screenToPlayerPlane(x, y);

  constructor(
    private readonly view: Pick<SceneView, "screenToPlayerPlane">,
    seed: number | null = null,
    private readonly body: BodyTarget | null = null,
    private readonly setup: SessionSetup = {},
  ) {
    this.run = newRun(seed, setup);
  }

  /**
   * Comando do quadro, por prioridade: teclado (velocidade; o do supervisor sempre vence), corpo
   * (posição ou velocidade, só com o segmento à vista e calibrado) e mouse (posição).
   */
  command(): { ix: number; iy: number; target: [number, number] | null } {
    this.resolveCommand();
    return { ix: this.cmdIx, iy: this.cmdIy, target: this.cmdTarget };
  }

  /** Grava o comando do quadro em `cmdIx`/`cmdIy`/`cmdTarget`, sem alocar o resultado. */
  private resolveCommand(): void {
    this.cmdIx = 0;
    this.cmdIy = 0;
    this.cmdTarget = null;
    if (this.keys.held) {
      this.pointer.yieldToKeyboard();
      const [ix, iy] = this.keys.axes();
      this.cmdIx = ix;
      this.cmdIy = iy;
      return;
    }
    const bodyTarget = this.body?.target() ?? null;
    if (bodyTarget !== null) {
      this.cmdTarget = bodyTarget;
      return;
    }
    const bodyVelocity = this.body?.velocity?.() ?? null;
    if (bodyVelocity !== null) {
      this.cmdIx = bodyVelocity[0];
      this.cmdIy = bodyVelocity[1];
      return;
    }
    this.cmdTarget = this.pointer.target(this.toPlayerPlane);
  }

  /** Um passo fixo das regras. */
  step(seconds: number): void {
    if (this.run.finished || this.paused) return;
    if (!this.started) {
      this.started = true;
      const theme = this.run.world.challengeTheme;
      const challenge = theme === null ? null : { title: theme.title, seed: this.run.seed };
      this.banners.push(departureBanner(this.run.biome, challenge));
    }
    this.resolveCommand();
    this.run.update(seconds, this.cmdIx, this.cmdIy, this.cmdTarget);
    this.handleEvents();
    this.setup.onStep?.();
  }

  /** Quadro de tela: converte o tempo real em passos fixos. */
  frame(frameSeconds: number): void {
    if (this.paused) {
      this.run.pauseDurationS += Math.max(0, frameSeconds);
      return;
    }
    const steps = this.stepper.advance(frameSeconds);
    for (let i = 0; i < steps; i++) this.step(this.stepper.step);
    this.banners.tick(Math.min(frameSeconds, this.stepper.maxFrame));
  }

  private handleEvents(): void {
    const events = this.run.takeEvents();
    if (events.length === 0) return;
    const context = { biome: this.run.biome, parts: this.run.parts };
    for (const [name, data] of events) {
      if (name === "hit") this.hits += 1;
      this.setup.onEvent?.(name, data);
      const banner = bannerFor(name, data, context);
      if (banner !== null) this.banners.push(banner);
    }
  }

  takeHits(): number {
    const hits = this.hits;
    this.hits = 0;
    return hits;
  }

  pause(): boolean {
    if (this.paused || this.run.finished) return false;
    this.paused = true;
    this.run.pauseCount += 1;
    this.keys.clear();
    this.pointer.leave();
    return true;
  }

  resume(): void {
    this.paused = false;
    this.stepper.reset();
    this.keys.clear();
  }

  /** Encerra por vontade do jogador: guarda o que coletou, mas não conclui a fase. */
  quit(): void {
    if (!this.run.complete && !this.run.gameOver) this.run.interrupted = true;
    this.run.finished = true;
    this.paused = false;
  }
}
