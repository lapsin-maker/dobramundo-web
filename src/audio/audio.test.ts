import { describe, expect, it, vi } from "vitest";
import { AudioEngine, MAX_SFX_VOICES, audioExtension } from "./audio";
import type { AudioContextLike, AudioParamLike, GainNodeLike, SourceNodeLike } from "./audio";

class FakeParam implements AudioParamLike {
  value = 1;
  ramps: [number, number][] = [];
  cancelScheduledValues(): void {}
  setValueAtTime(value: number): void {
    this.value = value;
  }
  linearRampToValueAtTime(value: number, time: number): void {
    this.ramps.push([value, time]);
  }
}

class FakeGain implements GainNodeLike {
  gain = new FakeParam();
  connected: unknown[] = [];
  connect(d: unknown): unknown {
    this.connected.push(d);
    return d;
  }
  disconnect(): void {}
}

class FakeSource implements SourceNodeLike {
  buffer: unknown = null;
  loop = false;
  onended: (() => void) | null = null;
  started = false;
  stopped: number | undefined | null = null;
  connect(d: unknown): unknown {
    return d;
  }
  disconnect(): void {}
  start(): void {
    this.started = true;
  }
  stop(when?: number): void {
    this.stopped = when;
  }
}

class FakeContext implements AudioContextLike {
  currentTime = 0;
  destination = {};
  state = "suspended";
  gains: FakeGain[] = [];
  sources: FakeSource[] = [];
  decodeFails = false;
  decoded: string[] = [];
  createGain(): GainNodeLike {
    const g = new FakeGain();
    this.gains.push(g);
    return g;
  }
  createBufferSource(): SourceNodeLike {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
  decodeAudioData(data: ArrayBuffer): Promise<unknown> {
    if (this.decodeFails) return Promise.reject(new Error("decode"));
    this.decoded.push(`b${data.byteLength}`);
    return Promise.resolve({ id: this.decoded.length });
  }
  resume(): Promise<void> {
    this.state = "running";
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    this.state = "suspended";
    return Promise.resolve();
  }
}

function setup(opts: { oggSupport?: boolean; m4aSupport?: boolean; maxVoices?: number } = {}) {
  const ctx = new FakeContext();
  const warn = vi.fn();
  const fetchBytes = vi.fn((url: string) => Promise.resolve(new ArrayBuffer(url.length)));
  const createContext = vi.fn(() => ctx);
  const engine = new AudioEngine({
    createContext,
    fetchBytes,
    warn,
    baseUrl: "/x/audio/",
    oggSupport: opts.oggSupport ?? true,
    m4aSupport: opts.m4aSupport ?? false,
    ...(opts.maxVoices === undefined ? {} : { maxVoices: opts.maxVoices }),
  });
  return { ctx, warn, fetchBytes, createContext, engine };
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

// Ordem de criação dos ganhos no contexto: master, música, efeitos.
const busGains = (ctx: FakeContext): { master: number; music: number; sfx: number } => ({
  master: ctx.gains[0]?.gain.value ?? -1,
  music: ctx.gains[1]?.gain.value ?? -1,
  sfx: ctx.gains[2]?.gain.value ?? -1,
});

describe("AudioEngine: contexto e volumes", () => {
  it("não cria o AudioContext antes do primeiro uso", () => {
    const { createContext } = setup();
    expect(createContext).not.toHaveBeenCalled();
  });

  it("unlock cria o contexto uma vez e o retoma", async () => {
    const { engine, ctx, createContext } = setup();
    await engine.unlock();
    await engine.unlock();
    expect(createContext).toHaveBeenCalledTimes(1);
    expect(ctx.state).toBe("running");
  });

  it("volumes padrão iguais aos do Python", async () => {
    const { engine, ctx } = setup();
    expect(engine.getVolumes()).toEqual({ geral: 0.8, musica: 0.6, efeitos: 0.8, silencio: false });
    await engine.unlock();
    expect(busGains(ctx)).toEqual({ master: 0.8, music: 0.6, sfx: 0.8 });
  });

  it("setVolumes aplica, limita a 0..1 e o silêncio zera o geral", async () => {
    const { engine, ctx } = setup();
    await engine.unlock();
    engine.setVolumes({ geral: 0.5, musica: 2, efeitos: -1 });
    expect(busGains(ctx)).toEqual({ master: 0.5, music: 1, sfx: 0 });
    engine.setVolumes({ silencio: true });
    expect(ctx.gains[0]?.gain.value).toBe(0);
    engine.setVolumes({ silencio: false });
    expect(ctx.gains[0]?.gain.value).toBe(0.5);
  });

  it("volumes definidos antes do contexto valem quando ele nasce", async () => {
    const { engine, ctx } = setup();
    engine.setVolumes({ geral: 0.3, musica: 0.2, efeitos: 0.1, silencio: false });
    await engine.unlock();
    expect(busGains(ctx)).toEqual({ master: 0.3, music: 0.2, sfx: 0.1 });
  });
});

describe("AudioEngine: efeitos", () => {
  it("decodifica uma vez e reutiliza o buffer", async () => {
    const { engine, ctx, fetchBytes } = setup();
    expect(engine.playSfx("sfx_colisao")).toBe(true);
    engine.playSfx("sfx_colisao");
    await flush();
    expect(fetchBytes).toHaveBeenCalledTimes(1);
    expect(fetchBytes).toHaveBeenCalledWith("/x/audio/sfx_colisao.ogg");
    expect(ctx.decoded).toHaveLength(1);
    expect(ctx.sources.filter((s) => s.started)).toHaveLength(2);
  });

  it("silêncio não toca nada", async () => {
    const { engine, ctx } = setup();
    engine.setVolumes({ silencio: true });
    expect(engine.playSfx("sfx_colisao")).toBe(false);
    await flush();
    expect(ctx.sources).toHaveLength(0);
  });

  it("limita as vozes simultâneas cortando a mais antiga", async () => {
    const { engine, ctx } = setup({ maxVoices: 3 });
    for (let i = 0; i < 5; i++) engine.playSfx("sfx_selecao");
    await flush();
    expect(engine.activeVoices).toBe(3);
    expect(ctx.sources.filter((s) => s.stopped !== null)).toHaveLength(2);
    expect(MAX_SFX_VOICES).toBeGreaterThan(0);
  });

  it("voz que termina é liberada", async () => {
    const { engine, ctx } = setup();
    engine.playSfx("sfx_selecao");
    await flush();
    expect(engine.activeVoices).toBe(1);
    ctx.sources[0]?.onended?.();
    expect(engine.activeVoices).toBe(0);
  });

  it("fanfarra maior substitui a menor, e a menor é recusada depois da maior", async () => {
    const { engine } = setup();
    engine.playSfx("sfx_powerup");
    await flush();
    engine.playSfx("sfx_estagio");
    await flush();
    expect(engine.activeVoices).toBe(1);
    expect(engine.playSfx("sfx_estrela")).toBe(false);
    expect(engine.playSfx("sfx_coleta_papel")).toBe(false);
    expect(engine.playSfx("sfx_colisao")).toBe(true);
  });

  it("silenciar corta as vozes ativas", async () => {
    const { engine } = setup();
    engine.playSfx("sfx_selecao");
    await flush();
    engine.setVolumes({ silencio: true });
    expect(engine.activeVoices).toBe(0);
  });
});

describe("AudioEngine: música", () => {
  it("toca em laço com fade de entrada e ignora a mesma trilha", async () => {
    const { engine, ctx, fetchBytes } = setup();
    engine.playMusic("musica_vila");
    engine.playMusic("musica_vila");
    await flush();
    expect(fetchBytes).toHaveBeenCalledTimes(1);
    expect(ctx.sources).toHaveLength(1);
    expect(ctx.sources[0]?.loop).toBe(true);
    expect(ctx.sources[0]?.started).toBe(true);
    expect(engine.currentMusic).toBe("musica_vila");
  });

  it("crossfade: a trilha antiga sai e a nova entra", async () => {
    const { engine, ctx } = setup();
    engine.playMusic("musica_amazonia_1");
    await flush();
    ctx.currentTime = 10;
    engine.playMusic("musica_amazonia_2");
    await flush();
    expect(ctx.sources).toHaveLength(2);
    expect(ctx.sources[0]?.stopped).toBeCloseTo(11.6);
    expect(ctx.sources[1]?.started).toBe(true);
  });

  it("troca rápida: só a última trilha pedida entra", async () => {
    const { engine, ctx } = setup();
    engine.playMusic("musica_amazonia_1");
    engine.playMusic("musica_amazonia_2");
    await flush();
    expect(ctx.sources).toHaveLength(1);
    expect(engine.currentMusic).toBe("musica_amazonia_2");
  });

  it("stopMusic faz fade e limpa a trilha atual", async () => {
    const { engine, ctx } = setup();
    engine.playMusic("musica_vila");
    await flush();
    engine.stopMusic();
    expect(engine.currentMusic).toBeNull();
    expect(ctx.sources[0]?.stopped).toBeCloseTo(1.6);
  });
});

describe("AudioEngine: pausa", () => {
  it("pause suspende e resume retoma", async () => {
    const { engine, ctx } = setup();
    await engine.unlock();
    await engine.pause();
    expect(ctx.state).toBe("suspended");
    expect(engine.isPaused).toBe(true);
    await engine.unlock();
    expect(ctx.state).toBe("suspended");
    await engine.resume();
    expect(ctx.state).toBe("running");
    expect(engine.isPaused).toBe(false);
  });
});

describe("formato dos arquivos de som", () => {
  it("OGG quando o navegador toca; senão M4A (Safari antigo); senão nenhum", () => {
    expect(audioExtension(true, true)).toBe("ogg");
    expect(audioExtension(true, false)).toBe("ogg");
    expect(audioExtension(false, true)).toBe("m4a");
    expect(audioExtension(false, false)).toBeNull();
  });
});

describe("AudioEngine: sem Ogg ou falha de decodificação", () => {
  it("navegador sem Ogg mas com AAC: toca as cópias em M4A", async () => {
    const { engine, fetchBytes, warn } = setup({ oggSupport: false, m4aSupport: true });
    expect(engine.available).toBe(true);
    await engine.unlock();
    engine.playSfx("sfx_colisao");
    await flush();
    expect(fetchBytes).toHaveBeenCalledWith("/x/audio/sfx_colisao.m4a");
    expect(warn).not.toHaveBeenCalled();
  });

  it("navegador sem Ogg e sem AAC: silêncio, um aviso, nenhum contexto", async () => {
    const { engine, warn, createContext } = setup({ oggSupport: false });
    expect(engine.available).toBe(false);
    expect(engine.playSfx("sfx_colisao")).toBe(false);
    engine.playMusic("musica_vila");
    await engine.unlock();
    await flush();
    expect(createContext).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("decodeAudioData falha: sem erro, um único aviso, segue em silêncio", async () => {
    const { engine, ctx, warn } = setup();
    ctx.decodeFails = true;
    engine.playSfx("sfx_colisao");
    engine.playMusic("musica_vila");
    await flush();
    engine.playSfx("sfx_selecao");
    await flush();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(engine.available).toBe(false);
    expect(ctx.sources).toHaveLength(0);
    expect(engine.playSfx("sfx_colisao")).toBe(false);
  });

  it("falha ao buscar o arquivo também é silenciosa", async () => {
    const ctx = new FakeContext();
    const warn = vi.fn();
    const engine = new AudioEngine({
      createContext: () => ctx,
      fetchBytes: () => Promise.reject(new Error("404")),
      warn,
      oggSupport: true,
    });
    engine.playSfx("sfx_colisao");
    await flush();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("sem Web Audio: sem erro e um aviso", async () => {
    const warn = vi.fn();
    const engine = new AudioEngine({
      createContext: () => {
        throw new Error("nope");
      },
      warn,
      oggSupport: true,
    });
    await engine.unlock();
    expect(engine.playSfx("sfx_colisao")).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
