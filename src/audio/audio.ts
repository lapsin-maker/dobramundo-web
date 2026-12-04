/**
 * Motor de som do Dobramundo (Web Audio), equivalente a `dobramundo/audio.py`.
 *
 * - AudioContext criado só no primeiro uso e liberado no primeiro gesto (`unlock`).
 * - Volumes geral, de música e de efeitos, mais silêncio (hipersensibilidade auditiva).
 * - Efeitos com cache de buffers e limite de vozes; fanfarras importantes substituem as menores.
 * - Música com laço e fade cruzado.
 * - Sem suporte a Ogg (ou falha ao decodificar): segue em silêncio, com um único aviso no console.
 */

import { SFX_GAIN } from "./events";

export const MUSIC_FADE_S = 1.6;
export const MAX_SFX_VOICES = 8;

/** Prioridade das fanfarras (igual ao Python); os demais efeitos têm prioridade 0. */
export const CELEBRATION_PRIORITY: Readonly<Record<string, number>> = {
  sfx_powerup: 1,
  sfx_compra: 2,
  sfx_estrela: 3,
  sfx_estagio: 4,
  sfx_fim_fase: 5,
  sfx_game_over: 5,
};

export interface Volumes {
  geral: number;
  musica: number;
  efeitos: number;
  silencio: boolean;
}

export const DEFAULT_VOLUMES: Readonly<Volumes> = { geral: 0.8, musica: 0.6, efeitos: 0.8, silencio: false };

/* Subconjunto mínimo da Web Audio API usado aqui (permite um contexto falso nos testes). */
export interface AudioParamLike {
  value: number;
  cancelScheduledValues(time: number): void;
  setValueAtTime(value: number, time: number): void;
  linearRampToValueAtTime(value: number, time: number): void;
}
export interface AudioNodeLike {
  connect(destination: unknown): unknown;
  disconnect(): void;
}
export interface GainNodeLike extends AudioNodeLike {
  readonly gain: AudioParamLike;
}
export interface SourceNodeLike extends AudioNodeLike {
  buffer: unknown;
  loop: boolean;
  onended: (() => void) | null;
  start(when?: number): void;
  stop(when?: number): void;
}
export interface AudioContextLike {
  readonly currentTime: number;
  readonly destination: unknown;
  readonly state: string;
  createGain(): GainNodeLike;
  createBufferSource(): SourceNodeLike;
  decodeAudioData(data: ArrayBuffer): Promise<unknown>;
  resume(): Promise<void>;
  suspend(): Promise<void>;
}

export interface AudioEngineOptions {
  createContext?: () => AudioContextLike;
  fetchBytes?: (url: string) => Promise<ArrayBuffer>;
  /** Prefixo dos arquivos; padrão: `${BASE_URL}audio/`. */
  baseUrl?: string;
  /** Resultado de `canPlayType('audio/ogg; codecs="vorbis"')`; padrão: pergunta ao navegador. */
  oggSupport?: boolean;
  /** Resultado de `canPlayType('audio/mp4; codecs="mp4a.40.2"')` (AAC em M4A); padrão: pergunta ao navegador. */
  m4aSupport?: boolean;
  maxVoices?: number;
  warn?: (message: string) => void;
}

interface Voice {
  source: SourceNodeLike;
  gain: GainNodeLike;
  priority: number;
}

interface MusicLayer {
  source: SourceNodeLike;
  gain: GainNodeLike;
}

function browserSupports(type: string): boolean {
  if (typeof document === "undefined") return false;
  return document.createElement("audio").canPlayType(type) !== "";
}

/**
 * Formato dos arquivos de som: OGG (o original, mais leve) quando o navegador toca; senão M4A (AAC), a cópia
 * para o Safari antigo; null se nenhum dos dois toca.
 */
export function audioExtension(ogg: boolean, m4a: boolean): "ogg" | "m4a" | null {
  if (ogg) return "ogg";
  return m4a ? "m4a" : null;
}

function defaultBaseUrl(): string {
  return `${import.meta.env.BASE_URL}audio/`;
}

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

export class AudioEngine {
  private readonly createContext: () => AudioContextLike;
  private readonly fetchBytes: (url: string) => Promise<ArrayBuffer>;
  private readonly baseUrl: string;
  private readonly extension: "ogg" | "m4a" | null;
  private readonly maxVoices: number;
  private readonly warnFn: (message: string) => void;

  private ctx: AudioContextLike | null = null;
  private master: GainNodeLike | null = null;
  private musicBus: GainNodeLike | null = null;
  private sfxBus: GainNodeLike | null = null;

  private readonly buffers = new Map<string, Promise<unknown>>();
  private voices: Voice[] = [];
  private layers: MusicLayer[] = [];
  private wantedMusic: string | null = null;
  private musicToken = 0;
  private volumes: Volumes = { ...DEFAULT_VOLUMES };
  private paused = false;
  private broken = false;
  private warned = false;

  constructor(options: AudioEngineOptions = {}) {
    this.createContext =
      options.createContext ??
      ((): AudioContextLike => {
        const g = globalThis as {
          AudioContext?: new () => AudioContextLike;
          webkitAudioContext?: new () => AudioContextLike;
        };
        const Ctor = g.AudioContext ?? g.webkitAudioContext;
        if (!Ctor) throw new Error("sem Web Audio");
        return new Ctor();
      });
    this.fetchBytes =
      options.fetchBytes ??
      (async (url: string): Promise<ArrayBuffer> => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.arrayBuffer();
      });
    this.baseUrl = options.baseUrl ?? defaultBaseUrl();
    this.maxVoices = options.maxVoices ?? MAX_SFX_VOICES;
    this.warnFn = options.warn ?? ((m: string): void => console.warn(m));
    this.extension = audioExtension(
      options.oggSupport ?? browserSupports('audio/ogg; codecs="vorbis"'),
      options.m4aSupport ?? browserSupports('audio/mp4; codecs="mp4a.40.2"'),
    );
    if (this.extension === null) this.fail("este navegador não toca Ogg Vorbis nem AAC");
  }

  /** O som está funcionando (sem falha de suporte ou de decodificação). */
  get available(): boolean {
    return !this.broken;
  }

  get currentMusic(): string | null {
    return this.wantedMusic;
  }

  get activeVoices(): number {
    return this.voices.length;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  getVolumes(): Volumes {
    return { ...this.volumes };
  }

  /** Cria o contexto (se preciso) e o libera. Chame no primeiro gesto do jogador (clique, tecla, toque). */
  async unlock(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx || this.paused) return;
    if (ctx.state !== "running") {
      try {
        await ctx.resume();
      } catch {
        /* sem gesto ainda: tenta de novo no próximo */
      }
    }
  }

  setVolumes(volumes: Partial<Volumes>): void {
    const next = { ...this.volumes, ...volumes };
    this.volumes = {
      geral: clamp01(next.geral),
      musica: clamp01(next.musica),
      efeitos: clamp01(next.efeitos),
      silencio: next.silencio,
    };
    this.applyVolumes();
    if (this.volumes.silencio) this.stopVoices();
  }

  /** Toca um efeito; devolve true se foi aceito. Nunca lança erro. */
  playSfx(name: string, volume = 1): boolean {
    if (this.broken || this.volumes.silencio) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    const priority = CELEBRATION_PRIORITY[name] ?? 0;
    const top = Math.max(0, ...this.voices.map((v) => v.priority));
    if (priority > 0) {
      if (priority < top) return false;
    } else if (name.startsWith("sfx_coleta_") && top > 0) {
      return false; // a coleta segue sinalizada na tela durante a festa
    }
    void this.loadBuffer(name).then((buffer) => {
      if (buffer === null || this.broken || this.volumes.silencio) return;
      this.startVoice(ctx, name, buffer, priority, volume);
    });
    return true;
  }

  /** Troca a trilha com fade cruzado. `null` para o fundo. Repetir a mesma trilha não faz nada. */
  playMusic(track: string | null): void {
    if (track === this.wantedMusic) return;
    this.wantedMusic = track;
    const token = ++this.musicToken;
    if (this.ctx) this.fadeOutLayers(this.ctx);
    if (track === null || this.broken) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    void this.loadBuffer(track).then((buffer) => {
      if (buffer === null || token !== this.musicToken || this.broken) return;
      this.startLayer(ctx, buffer);
    });
  }

  stopMusic(): void {
    this.playMusic(null);
  }

  /** Para tudo (efeitos e música). */
  stopAll(): void {
    this.stopVoices();
    this.stopMusic();
  }

  /** Jogo pausado ou aba escondida. */
  async pause(): Promise<void> {
    this.paused = true;
    if (this.ctx && this.ctx.state === "running") {
      try {
        await this.ctx.suspend();
      } catch {
        /* ignora */
      }
    }
  }

  async resume(): Promise<void> {
    this.paused = false;
    if (this.ctx && this.ctx.state !== "running") {
      try {
        await this.ctx.resume();
      } catch {
        /* ignora */
      }
    }
  }

  /** Liga pausa/retomada automática à visibilidade da aba. Devolve a função que desliga. */
  watchVisibility(doc: Document = document): () => void {
    const handler = (): void => {
      void (doc.hidden ? this.pause() : this.resume());
    };
    doc.addEventListener("visibilitychange", handler);
    return () => doc.removeEventListener("visibilitychange", handler);
  }

  private fail(reason: string): void {
    this.broken = true;
    if (this.warned) return;
    this.warned = true;
    this.warnFn(`Som desativado: ${reason}. O jogo segue em silêncio.`);
  }

  private ensureContext(): AudioContextLike | null {
    if (this.broken) return null;
    if (this.ctx) return this.ctx;
    try {
      const ctx = this.createContext();
      const master = ctx.createGain();
      const musicBus = ctx.createGain();
      const sfxBus = ctx.createGain();
      musicBus.connect(master);
      sfxBus.connect(master);
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
      this.musicBus = musicBus;
      this.sfxBus = sfxBus;
      this.applyVolumes();
      return ctx;
    } catch {
      this.fail("Web Audio indisponível");
      return null;
    }
  }

  private applyVolumes(): void {
    if (!this.master || !this.musicBus || !this.sfxBus) return;
    const v = this.volumes;
    this.master.gain.value = v.silencio ? 0 : v.geral;
    this.musicBus.gain.value = v.musica;
    this.sfxBus.gain.value = v.efeitos;
  }

  private loadBuffer(name: string): Promise<unknown> {
    const cached = this.buffers.get(name);
    if (cached) return cached;
    const ctx = this.ctx;
    const promise = (async (): Promise<unknown> => {
      if (!ctx || this.broken) return null;
      try {
        const bytes = await this.fetchBytes(`${this.baseUrl}${name}.${this.extension ?? "ogg"}`);
        return await ctx.decodeAudioData(bytes);
      } catch {
        this.fail(`não foi possível carregar ou decodificar ${name}.${this.extension ?? "ogg"}`);
        return null;
      }
    })();
    this.buffers.set(name, promise);
    return promise;
  }

  private startVoice(ctx: AudioContextLike, name: string, buffer: unknown, priority: number, volume: number): void {
    if (!this.sfxBus) return;
    if (priority > 0) {
      // Uma conquista importante substitui as menores.
      for (const v of [...this.voices]) if (v.priority < priority) this.dropVoice(v, 0.07);
    }
    while (this.voices.length >= this.maxVoices) {
      const oldest = this.voices[0];
      if (!oldest) break;
      this.dropVoice(oldest, 0.02);
    }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = false;
    gain.gain.value = clamp01(volume * (SFX_GAIN[name] ?? 1));
    source.connect(gain);
    gain.connect(this.sfxBus);
    const voice: Voice = { source, gain, priority };
    source.onended = (): void => this.releaseVoice(voice);
    this.voices.push(voice);
    source.start();
  }

  private releaseVoice(voice: Voice): void {
    this.voices = this.voices.filter((v) => v !== voice);
    voice.source.disconnect();
    voice.gain.disconnect();
  }

  private dropVoice(voice: Voice, fadeS: number): void {
    this.voices = this.voices.filter((v) => v !== voice);
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    voice.gain.gain.cancelScheduledValues(t);
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, t);
    voice.gain.gain.linearRampToValueAtTime(0, t + fadeS);
    voice.source.stop(t + fadeS);
  }

  private stopVoices(): void {
    for (const v of [...this.voices]) this.dropVoice(v, 0.02);
  }

  private startLayer(ctx: AudioContextLike, buffer: unknown): void {
    if (!this.musicBus) return;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + MUSIC_FADE_S);
    source.connect(gain);
    gain.connect(this.musicBus);
    this.layers.push({ source, gain });
    source.start();
  }

  private fadeOutLayers(ctx: AudioContextLike): void {
    const t = ctx.currentTime;
    for (const layer of this.layers) {
      layer.gain.gain.cancelScheduledValues(t);
      layer.gain.gain.setValueAtTime(layer.gain.gain.value, t);
      layer.gain.gain.linearRampToValueAtTime(0, t + MUSIC_FADE_S);
      layer.source.stop(t + MUSIC_FADE_S);
      layer.source.onended = (): void => {
        this.layers = this.layers.filter((l) => l !== layer);
        layer.source.disconnect();
        layer.gain.disconnect();
      };
    }
  }
}
