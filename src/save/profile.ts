// Modelo de perfil, validação e migrações, portados de dobramundo/profile_model.py.
// O perfil é um objeto simples (serializável); as consultas são funções que recebem o perfil.

import {
  BIOME_ORDER,
  DEFAULT_PATTERN,
  DEFAULT_PILOT,
  DEFAULT_PLANE,
  FREE_PATTERNS,
  MAX_PART_LEVEL,
  PART_KEYS,
  PATTERN_PRICES,
  PLANE_COLOR_KEYS,
  PLANE_KEYS,
  PLANE_PATTERN_KEYS,
  STAR_THRESHOLDS,
  VILLAGE_KEYS,
  WASTE_KEYS,
  normalizePilot,
} from "../content";
import { HISTORY_LIMIT } from "../rules/config";

export const SCHEMA_VERSION = 2;
export const GAME_MODES: readonly string[] = ["normal", "dificil"];
export const MODE_LABELS: Readonly<Record<string, string>> = { normal: "Normal", dificil: "Difícil" };
// Segmentos corporais de controle (GDD, seção 4) e o teclado do supervisor.
export const CONTROL_SEGMENTS: readonly string[] = [
  "teclado",
  "pes",
  "tronco_pe",
  "tronco_sentado",
  "mao_direita",
  "mao_esquerda",
  "cabeca",
];
export const SURFACES: readonly string[] = ["monitor", "parede", "mesa", "chao"];

const FLIGHT_LIMITS: readonly number[] = [0, 120, 180, 240];
const ROTATIONS: readonly number[] = [0, 90, 180, 270];
const MAX_SEED = 0xffffffff;

export interface Options {
  volumeGeral: number;
  volumeMusica: number;
  volumeEfeitos: number;
  silencio: boolean;
  altoContraste: boolean;
  superficie: string;
  espelhar: boolean;
  rotacao: number;
  telaCheia: boolean;
  permanencia: number;
  sensibilidade: number;
  inverterVertical: boolean;
  inverterHorizontal: boolean;
  controlePosicao: boolean;
  momentoFoco: boolean;
  efeitosFortes: boolean;
  reduzirMovimento: boolean;
  aberturaAutomatica: boolean;
  centralizarSozinho: boolean;
  chaoPontos: number[][];
  alvoFrente: number;
  permanenciaEditor: number;
  escalaContraste: number;
  modoExploracao: boolean;
  limiteVooS: number;
  assistenciaPrevisivel: boolean;
  sementeDesafio: number;
}

export interface Profile {
  versao: number;
  consentimento: boolean;
  consentimentoEm: string;
  aberturaVista: boolean;
  pilotoMontado: boolean;
  tutorialVisto: boolean;
  modo: string;
  controle: string;
  transformacaoCidades: Record<string, number>;
  apoioEscolhido: boolean;
  estrelas: Record<string, number>;
  recordes: Record<string, number>;
  recursos: Record<string, number>;
  pontos: number;
  padroesComprados: string[];
  vila: string[];
  pedidosVila: Record<string, string>;
  pecas: Record<string, number>;
  aviao: string;
  cores: Record<string, string>;
  padroes: Record<string, string>;
  piloto: Record<string, string>;
  voos: number;
  voosFase: Record<string, number>;
  historico: Record<string, number | string>[];
  opcoes: Options;
}

export type JsonObject = Record<string, unknown>;

/** Perfil salvo que não pôde ser lido ou validado. */
export class ProfileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProfileError";
  }
}

/** Versão posterior: o dado deve permanecer intacto e somente para leitura. */
export class FutureProfileError extends ProfileError {
  constructor(message: string) {
    super(message);
    this.name = "FutureProfileError";
  }
}

export function createOptions(): Options {
  return {
    volumeGeral: 0.8,
    volumeMusica: 0.6,
    volumeEfeitos: 0.8,
    silencio: false,
    altoContraste: false,
    superficie: "monitor",
    espelhar: false,
    rotacao: 0,
    telaCheia: false,
    permanencia: 2.0,
    sensibilidade: 1.0,
    inverterVertical: false,
    inverterHorizontal: false,
    controlePosicao: true,
    momentoFoco: true,
    efeitosFortes: true,
    reduzirMovimento: false,
    aberturaAutomatica: false,
    centralizarSozinho: false,
    chaoPontos: [],
    alvoFrente: 0.12,
    permanenciaEditor: 3.0,
    escalaContraste: 1.3,
    modoExploracao: false,
    limiteVooS: 0,
    assistenciaPrevisivel: false,
    sementeDesafio: 0,
  };
}

function zeros(keys: readonly string[]): Record<string, number> {
  return Object.fromEntries(keys.map((k) => [k, 0]));
}

export function createProfile(): Profile {
  return {
    versao: SCHEMA_VERSION,
    consentimento: false,
    consentimentoEm: "",
    aberturaVista: false,
    pilotoMontado: false,
    tutorialVisto: false,
    modo: "normal",
    controle: "teclado",
    transformacaoCidades: {},
    apoioEscolhido: false,
    estrelas: {},
    recordes: {},
    recursos: zeros(WASTE_KEYS),
    pontos: 0,
    padroesComprados: [],
    vila: [],
    pedidosVila: {},
    pecas: zeros(PART_KEYS),
    aviao: DEFAULT_PLANE,
    cores: {},
    padroes: {},
    piloto: { ...DEFAULT_PILOT },
    voos: 0,
    voosFase: {},
    historico: [],
    opcoes: createOptions(),
  };
}

// ------------------------------------------------------------ consultas
export function ownedPatterns(profile: Profile): Set<string> {
  return new Set([...FREE_PATTERNS, ...profile.padroesComprados]);
}

export function planeColor(profile: Profile, plane: string): string {
  return own(profile.cores, plane) ?? "original";
}

export function planePattern(profile: Profile, plane: string): string {
  return own(profile.padroes, plane) ?? DEFAULT_PATTERN;
}

export function record(profile: Profile, biome: string, mode: string): number {
  return own(profile.recordes, `${biome}:${mode}`) ?? 0;
}

export function totalStars(profile: Profile): number {
  return Object.values(profile.estrelas).reduce((sum, n) => sum + n, 0);
}

/** Os biomas implementados ficam disponíveis desde o início. */
export function unlocked(biome: string): boolean {
  return BIOME_ORDER.includes(biome);
}

function own<T>(map: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(map, key) ? map[key] : undefined;
}

// ------------------------------------------------------------ auxiliares de tipo
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function rec(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function truthy(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (isRecord(value)) return Object.keys(value).length > 0;
  return Boolean(value);
}

/** Booleanos também vindos de texto ("false", "0", "não") quando o JSON foi editado à mão. */
function asBool(value: unknown): boolean {
  if (typeof value === "string")
    return !["", "0", "false", "falso", "nao", "não", "no", "off"].includes(value.trim().toLowerCase());
  return truthy(value);
}

/** int() do Python: trunca números e aceita texto inteiro; undefined se não der. */
function toInt(value: unknown): number | undefined {
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "number") return Number.isFinite(value) ? Math.trunc(value) : undefined;
  if (typeof value === "string" && /^\s*[+-]?\d+\s*$/.test(value)) return Number.parseInt(value, 10);
  return undefined;
}

/** float() do Python restrito a valores finitos. */
function toFloat(value: unknown): number | undefined {
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

function isRealInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

function validFlightLimit(value: unknown): value is number {
  return isRealInt(value) && FLIGHT_LIMITS.includes(value);
}

function validSeed(value: unknown): value is number {
  return isRealInt(value) && value >= 0 && value <= MAX_SEED;
}

/** Quatro pontos (x, y) entre 0 e 1, ou nenhum (calibração ausente ou inválida). */
function floorPoints(points: unknown): number[][] {
  if (!Array.isArray(points)) return [];
  const result: number[][] = [];
  for (const p of points as unknown[]) {
    if (!Array.isArray(p)) return [];
    const x = toFloat(p[0]);
    const y = toFloat(p[1]);
    if (x === undefined || y === undefined) return [];
    result.push([x, y]);
  }
  const ok = result.length === 4 && result.every((p) => p.every((v) => v >= 0 && v <= 1));
  return ok ? result : [];
}

/** Entrada do histórico só com textos e números (nada que quebre o JSON). */
function flat(entry: Record<string, unknown>): Record<string, number | string> {
  const out: Record<string, number | string> = {};
  for (const [k, v] of Object.entries(entry)) {
    if (typeof v === "string" || (typeof v === "number" && Number.isFinite(v))) out[k] = v;
  }
  return out;
}

function intMap(source: unknown, keys: readonly string[], high: number): Record<string, number> {
  const src = rec(source);
  return Object.fromEntries(keys.map((k) => [k, clamp(toInt(src[k]) ?? 0, 0, high)]));
}

// ------------------------------------------------------------ validação
/** Limpa e limita todos os campos (normalize() do Python). Devolve uma cópia; não altera o original. */
export function normalizeProfile(profile: Profile): Profile {
  const src = profile as unknown as Record<string, unknown>;
  const base = createProfile();

  const cities: Record<string, number> = {};
  for (const [b, v] of Object.entries(rec(src["transformacaoCidades"]))) {
    if (BIOME_ORDER.includes(b) && typeof v === "number" && Number.isFinite(v)) cities[b] = clamp(v, 0, 100);
  }

  const rawStars = rec(src["estrelas"]);
  const stars: Record<string, number> = {};
  for (const b of BIOME_ORDER) {
    const raw = rawStars[b];
    const n = truthy(raw) ? toInt(raw) : undefined;
    if (n !== undefined) stars[b] = clamp(n, 0, 3);
  }

  const bought = new Set(Array.isArray(src["padroesComprados"]) ? src["padroesComprados"] : []);
  const village = new Set(Array.isArray(src["vila"]) ? src["vila"] : []);

  const requests: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec(src["pedidosVila"]))) {
    if (VILLAGE_KEYS.includes(k) && (v === "solicitada" || v === "concluida")) requests[k] = v;
  }

  const colors: Record<string, string> = {};
  for (const [m, c] of Object.entries(rec(src["cores"]))) {
    if (PLANE_KEYS.includes(m) && typeof c === "string" && PLANE_COLOR_KEYS.includes(c)) colors[m] = c;
  }
  const patterns: Record<string, string> = {};
  for (const [m, c] of Object.entries(rec(src["padroes"]))) {
    if (PLANE_KEYS.includes(m) && typeof c === "string" && PLANE_PATTERN_KEYS.includes(c)) patterns[m] = c;
  }

  const rawPhase = rec(src["voosFase"]);
  const phaseFlights: Record<string, number> = {};
  for (const b of BIOME_ORDER) {
    const n = Object.hasOwn(rawPhase, b) ? toInt(rawPhase[b]) : undefined;
    if (n !== undefined) phaseFlights[b] = Math.max(0, n);
  }

  const history = (Array.isArray(src["historico"]) ? (src["historico"] as unknown[]) : [])
    .filter(isRecord)
    .map(flat)
    .slice(-HISTORY_LIMIT);

  const modo = typeof src["modo"] === "string" && GAME_MODES.includes(src["modo"]) ? src["modo"] : "normal";
  const controle =
    typeof src["controle"] === "string" && CONTROL_SEGMENTS.includes(src["controle"]) ? src["controle"] : "teclado";
  const aviao = typeof src["aviao"] === "string" && PLANE_KEYS.includes(src["aviao"]) ? src["aviao"] : DEFAULT_PLANE;

  return {
    versao: SCHEMA_VERSION,
    consentimento: asBool(src["consentimento"]),
    consentimentoEm: typeof src["consentimentoEm"] === "string" ? src["consentimentoEm"] : "",
    aberturaVista: asBool(src["aberturaVista"]),
    pilotoMontado: asBool(src["pilotoMontado"]),
    tutorialVisto: asBool(src["tutorialVisto"]),
    modo,
    controle,
    transformacaoCidades: cities,
    apoioEscolhido: asBool(src["apoioEscolhido"]),
    estrelas: stars,
    recordes: cleanRecords(src["recordes"]),
    recursos: Object.fromEntries(WASTE_KEYS.map((k) => [k, Math.max(0, toInt(rec(src["recursos"])[k]) ?? 0)])),
    pontos: Math.max(0, toInt(src["pontos"]) ?? 0),
    padroesComprados: [...bought]
      .filter((p): p is string => typeof p === "string" && Object.hasOwn(PATTERN_PRICES, p))
      .sort(),
    vila: VILLAGE_KEYS.filter((k) => village.has(k)),
    pedidosVila: requests,
    pecas: intMap(src["pecas"], PART_KEYS, MAX_PART_LEVEL),
    aviao,
    cores: colors,
    padroes: patterns,
    piloto: normalizePilot(src["piloto"]),
    voos: toInt(src["voos"]) ?? 0,
    voosFase: phaseFlights,
    historico: history,
    opcoes: normalizeOptions(src["opcoes"], base.opcoes),
  };
}

/** Recordes ("bioma:modo" -> pontos): o Python não limpa o campo; aqui só ficam inteiros não negativos. */
function cleanRecords(source: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(rec(source))) {
    const n = typeof v === "number" || typeof v === "string" ? toInt(v) : undefined;
    if (n !== undefined && n >= 0) out[k] = n;
  }
  return out;
}

function normalizeOptions(source: unknown, d: Options): Options {
  const o = rec(source);
  const num = (key: string, fallback: number): number => toFloat(o[key]) ?? fallback;
  const bool = (key: string, fallback: boolean): boolean => (key in o ? asBool(o[key]) : fallback);
  const superficie =
    typeof o["superficie"] === "string" && SURFACES.includes(o["superficie"]) ? o["superficie"] : "monitor";
  const rotacao = toInt(o["rotacao"]);
  const limit = o["limiteVooS"];
  const seed = o["sementeDesafio"];
  return {
    volumeGeral: clamp(num("volumeGeral", d.volumeGeral), 0, 1),
    volumeMusica: clamp(num("volumeMusica", d.volumeMusica), 0, 1),
    volumeEfeitos: clamp(num("volumeEfeitos", d.volumeEfeitos), 0, 1),
    silencio: bool("silencio", d.silencio),
    altoContraste: bool("altoContraste", d.altoContraste),
    superficie,
    espelhar: bool("espelhar", d.espelhar),
    rotacao: rotacao !== undefined && ROTATIONS.includes(rotacao) ? rotacao : 0,
    telaCheia: bool("telaCheia", d.telaCheia),
    permanencia: clamp(num("permanencia", d.permanencia), 1.0, 3.5),
    sensibilidade: clamp(num("sensibilidade", d.sensibilidade), 0.5, 2.0),
    inverterVertical: bool("inverterVertical", d.inverterVertical),
    inverterHorizontal: bool("inverterHorizontal", d.inverterHorizontal),
    controlePosicao: bool("controlePosicao", d.controlePosicao),
    momentoFoco: bool("momentoFoco", d.momentoFoco),
    efeitosFortes: bool("efeitosFortes", d.efeitosFortes),
    reduzirMovimento: bool("reduzirMovimento", d.reduzirMovimento),
    aberturaAutomatica: bool("aberturaAutomatica", d.aberturaAutomatica),
    centralizarSozinho: bool("centralizarSozinho", d.centralizarSozinho),
    chaoPontos: floorPoints(o["chaoPontos"]),
    alvoFrente: clamp(num("alvoFrente", d.alvoFrente), 0, 0.35),
    permanenciaEditor: clamp(num("permanenciaEditor", d.permanenciaEditor), 1.0, 5.0),
    escalaContraste: clamp(num("escalaContraste", d.escalaContraste), 1.0, 1.6),
    modoExploracao: o["modoExploracao"] === true,
    limiteVooS: validFlightLimit(limit) ? limit : 0,
    assistenciaPrevisivel: o["assistenciaPrevisivel"] === true,
    sementeDesafio: validSeed(seed) ? seed : 0,
  };
}

// ------------------------------------------------------------ migrações
/** Recupera o progresso registrado; as estrelas dão apenas o limite inferior provado. */
function legacyCityProgress(data: JsonObject): Record<string, number> {
  const progress: Record<string, number> = {};
  const stars = rec(data["estrelas"]);
  for (const biome of BIOME_ORDER) {
    const count = stars[biome];
    if (isRealInt(count) && count >= 1 && count <= 3) progress[biome] = STAR_THRESHOLDS[count - 1] ?? 0;
  }
  const history = data["historico"];
  if (Array.isArray(history)) {
    for (const entry of history as unknown[]) {
      if (!isRecord(entry)) continue;
      const biome = entry["fase"];
      const value = entry["transformacao"];
      if (
        typeof biome === "string" &&
        BIOME_ORDER.includes(biome) &&
        typeof value === "number" &&
        Number.isFinite(value)
      ) {
        progress[biome] = Math.max(progress[biome] ?? 0, clamp(value, 0, 100));
      }
    }
  }
  return progress;
}

/** Migra uma cópia do documento antigo; nunca reinterpreta uma versão futura. */
export function migrateProfile(data: JsonObject): JsonObject {
  const version = Object.hasOwn(data, "versao") ? data["versao"] : 1;
  if (!isRealInt(version) || version < 1) throw new ProfileError("Versão de perfil inválida.");
  if (version > SCHEMA_VERSION) {
    throw new FutureProfileError("Este piloto foi salvo por uma versão mais nova do Dobramundo.");
  }
  const result: JsonObject = { ...data };
  if (version === 1) {
    if (!Object.hasOwn(result, "transformacao_cidades")) result["transformacao_cidades"] = legacyCityProgress(result);
    // Em perfis anteriores, conservar a escolha de assistência já configurada.
    if (!Object.hasOwn(result, "apoio_escolhido")) result["apoio_escolhido"] = (toInt(result["voos"]) ?? 0) > 0;
    result["versao"] = 2;
  }
  return result;
}

// ------------------------------------------------------------ JSON (formato do Python)
type Kind = "bool" | "int" | "float" | "str" | "dict" | "list";
type Spec = readonly [camel: string, snake: string, kind: Kind];

const PROFILE_SPECS: readonly Spec[] = [
  ["versao", "versao", "int"],
  ["consentimento", "consentimento", "bool"],
  ["consentimentoEm", "consentimento_em", "str"],
  ["aberturaVista", "abertura_vista", "bool"],
  ["pilotoMontado", "piloto_montado", "bool"],
  ["tutorialVisto", "tutorial_visto", "bool"],
  ["modo", "modo", "str"],
  ["controle", "controle", "str"],
  ["transformacaoCidades", "transformacao_cidades", "dict"],
  ["apoioEscolhido", "apoio_escolhido", "bool"],
  ["estrelas", "estrelas", "dict"],
  ["recordes", "recordes", "dict"],
  ["recursos", "recursos", "dict"],
  ["pontos", "pontos", "int"],
  ["padroesComprados", "padroes_comprados", "list"],
  ["vila", "vila", "list"],
  ["pedidosVila", "pedidos_vila", "dict"],
  ["pecas", "pecas", "dict"],
  ["aviao", "aviao", "str"],
  ["cores", "cores", "dict"],
  ["padroes", "padroes", "dict"],
  ["piloto", "piloto", "dict"],
  ["voos", "voos", "int"],
  ["voosFase", "voos_fase", "dict"],
  ["historico", "historico", "list"],
];

const OPTION_SPECS: readonly Spec[] = [
  ["volumeGeral", "volume_geral", "float"],
  ["volumeMusica", "volume_musica", "float"],
  ["volumeEfeitos", "volume_efeitos", "float"],
  ["silencio", "silencio", "bool"],
  ["altoContraste", "alto_contraste", "bool"],
  ["superficie", "superficie", "str"],
  ["espelhar", "espelhar", "bool"],
  ["rotacao", "rotacao", "int"],
  ["telaCheia", "tela_cheia", "bool"],
  ["permanencia", "permanencia", "float"],
  ["sensibilidade", "sensibilidade", "float"],
  ["inverterVertical", "inverter_vertical", "bool"],
  ["inverterHorizontal", "inverter_horizontal", "bool"],
  ["controlePosicao", "controle_posicao", "bool"],
  ["momentoFoco", "momento_foco", "bool"],
  ["efeitosFortes", "efeitos_fortes", "bool"],
  ["reduzirMovimento", "reduzir_movimento", "bool"],
  ["aberturaAutomatica", "abertura_automatica", "bool"],
  ["centralizarSozinho", "centralizar_sozinho", "bool"],
  ["chaoPontos", "chao_pontos", "list"],
  ["alvoFrente", "alvo_frente", "float"],
  ["permanenciaEditor", "permanencia_editor", "float"],
  ["escalaContraste", "escala_contraste", "float"],
  ["modoExploracao", "modo_exploracao", "bool"],
  ["limiteVooS", "limite_voo_s", "int"],
  ["assistenciaPrevisivel", "assistencia_previsivel", "bool"],
  ["sementeDesafio", "semente_desafio", "int"],
];

/** Grava o valor convertendo para o tipo do campo; devolve o atual se o valor não servir (_assign do Python). */
function assign(kind: Kind, value: unknown, current: unknown): unknown {
  switch (kind) {
    case "bool":
      return asBool(value);
    case "int": {
      if (typeof value !== "string" && typeof value !== "number") return current;
      return toInt(value) ?? current;
    }
    case "float": {
      if (typeof value !== "string" && typeof value !== "number") return current;
      return toFloat(value) ?? current;
    }
    case "str":
      return typeof value === "string" ? value : current;
    case "dict":
      return isRecord(value) ? { ...value } : current;
    case "list":
      return Array.isArray(value) ? [...(value as unknown[])] : current;
  }
}

function fromSpecs(specs: readonly Spec[], source: JsonObject, target: JsonObject): void {
  for (const [camel, snake, kind] of specs) {
    if (Object.hasOwn(source, snake)) target[camel] = assign(kind, source[snake], target[camel]);
  }
}

/** Serializa para o mesmo documento que o Python grava (chaves snake_case). */
export function profileToJson(profile: Profile): JsonObject {
  const clean = normalizeProfile(profile) as unknown as JsonObject;
  const options = clean["opcoes"] as JsonObject;
  const out: JsonObject = {};
  for (const [camel, snake] of PROFILE_SPECS) out[snake] = structuredClone(clean[camel]);
  const opcoes: JsonObject = {};
  for (const [camel, snake] of OPTION_SPECS) opcoes[snake] = structuredClone(options[camel]);
  out["opcoes"] = opcoes;
  return out;
}

/** Lê o documento do Python (ou da versão web), campo a campo, descartando o que tiver tipo errado. */
export function profileFromJson(data: unknown): Profile {
  if (!isRecord(data)) throw new ProfileError("O arquivo não é um perfil do Dobramundo (esperava um objeto JSON).");
  const migrated = migrateProfile(data);
  const target = createProfile() as unknown as JsonObject;
  fromSpecs(PROFILE_SPECS, migrated, target);
  let options = migrated["opcoes"];
  if (isRecord(options) && !Object.hasOwn(options, "rotacao") && asBool(options["girar"] ?? false)) {
    options = { ...options, rotacao: 180 }; // perfis até a 1.2 tinham só "girar 180°"
  }
  if (isRecord(options)) {
    const opts = target["opcoes"] as JsonObject;
    for (const [camel, snake, kind] of OPTION_SPECS) {
      if (!Object.hasOwn(options, snake)) continue;
      const value = options[snake];
      if (camel === "modoExploracao" || camel === "assistenciaPrevisivel") {
        if (typeof value !== "boolean") continue;
      } else if (camel === "limiteVooS") {
        if (!validFlightLimit(value)) continue;
      } else if (camel === "sementeDesafio") {
        if (!validSeed(value)) continue;
      }
      opts[camel] = assign(kind, value, opts[camel]);
    }
  }
  return normalizeProfile(target as unknown as Profile);
}
