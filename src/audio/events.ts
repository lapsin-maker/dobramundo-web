/**
 * Mapeamento puro dos acontecimentos do voo (`FlightRun.takeEvents()`) para efeitos e trilhas.
 * Não usa AudioContext: quem integra chama `sfxForEvent` e passa o nome ao `AudioEngine.playSfx`.
 */

/** Efeito de coleta por tipo de resíduo (o dado do evento "collect" é a chave do resíduo). */
export const COLLECT_SFX: Readonly<Record<string, string>> = {
  papel: "sfx_coleta_papel",
  plastico: "sfx_coleta_plastico",
  metal: "sfx_coleta_metal",
  vidro: "sfx_coleta_vidro",
};

/** Avisos do momento de foco (desvio): evento do voo → efeito. */
export const FOCUS_SFX: Readonly<Record<string, string>> = {
  foco: "sfx_desvio_alerta",
  foco_ok: "sfx_desvio_ok",
  foco_quase: "sfx_desvio_quase",
};

/** Eventos do voo com som próprio; os demais (lesson, mission_expired, session_end...) só têm aviso visual. */
const FLIGHT_SFX: Readonly<Record<string, string>> = {
  powerup: "sfx_powerup",
  shield_end: "sfx_escudo_fim",
  hit: "sfx_colisao",
  stage: "sfx_estagio",
  star: "sfx_estrela",
  mission: "sfx_compra",
  complete: "sfx_fim_fase",
  game_over: "sfx_game_over",
  ...FOCUS_SFX,
};

/** Efeitos das telas (seleção, compra, decolagem, tique de foco no menu), para quem integra. */
export const SCREEN_SFX = {
  selecao: "sfx_selecao",
  compra: "sfx_compra",
  decolagem: "sfx_decolagem",
  foco: "sfx_foco",
  estrela: "sfx_estrela",
  powerup: "sfx_powerup",
} as const;

/** Volume relativo usado pelo Python em alguns efeitos. */
export const SFX_GAIN: Readonly<Record<string, number>> = {
  sfx_foco: 0.5,
  sfx_coleta_papel: 0.8,
  sfx_coleta_plastico: 0.8,
  sfx_coleta_metal: 0.8,
  sfx_coleta_vidro: 0.8,
};

/** Efeito para um evento do voo, ou null se o evento não tem som. */
export function sfxForEvent(name: string, data: unknown): string | null {
  if (name === "collect") {
    return (typeof data === "string" ? COLLECT_SFX[data] : undefined) ?? "sfx_coleta_papel";
  }
  return FLIGHT_SFX[name] ?? null;
}

export const MUSIC_VILA = "musica_vila";
const BIOME_MUSIC = new Set(["amazonia", "caatinga"]);

/** Trilha do bioma e do estágio (0, 1, 2; valores fora disso são limitados). Bioma sem trilha própria → vila. */
export function musicFor(biomeKey: string | null | undefined, stage: number): string {
  if (biomeKey === null || biomeKey === undefined || !BIOME_MUSIC.has(biomeKey)) return MUSIC_VILA;
  const s = Number.isFinite(stage) ? Math.min(2, Math.max(0, Math.trunc(stage))) : 0;
  return `musica_${biomeKey}_${s + 1}`;
}

/** Nomes dos 25 arquivos de som (sem extensão). */
export const ALL_SOUNDS: readonly string[] = [
  "musica_amazonia_1",
  "musica_amazonia_2",
  "musica_amazonia_3",
  "musica_caatinga_1",
  "musica_caatinga_2",
  "musica_caatinga_3",
  "musica_vila",
  "sfx_coleta_metal",
  "sfx_coleta_papel",
  "sfx_coleta_plastico",
  "sfx_coleta_vidro",
  "sfx_colisao",
  "sfx_compra",
  "sfx_decolagem",
  "sfx_desvio_alerta",
  "sfx_desvio_ok",
  "sfx_desvio_quase",
  "sfx_escudo_fim",
  "sfx_estagio",
  "sfx_estrela",
  "sfx_fim_fase",
  "sfx_foco",
  "sfx_game_over",
  "sfx_powerup",
  "sfx_selecao",
];
