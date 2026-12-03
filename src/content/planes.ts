// Aviões de papel, pintura (cores e padrões) e manobras.

import maneuversJson from "./maneuvers.json";

// 11 dobraduras de voo distinto, entre elas uma miniatura do 14-Bis (GDD, seção 6).
export const PLANE_MODELS: readonly (readonly [string, string])[] = [
  ["dart", "Jato Alongado"],
  ["glider", "Planador Largo"],
  ["stubby", "Asa Curta"],
  ["binder", "Avião de Fichário"],
  ["needle", "Bico Agulha"],
  ["hoverboard", "Asa Retangular"],
  ["crane", "Tsuru (Pássaro)"],
  ["accordion", "Sanfona"],
  ["jetfighter", "Caça de Papel"],
  ["tailboom", "Planador de Haste Longa"],
  ["bis14", "14-Bis (Miniatura)"],
];
export const PLANE_KEYS: readonly string[] = PLANE_MODELS.map(([key]) => key);
export const DEFAULT_PLANE = "dart";

type Rgb = readonly [number, number, number];

// Cores aplicadas ao papel (o piloto não muda). "original" usa as cores do estúdio.
export const PLANE_COLORS: readonly (readonly [string, string, Rgb | null])[] = [
  ["original", "Original", null],
  ["branco", "Branco papel", [250, 250, 246]],
  ["vermelho", "Vermelho", [229, 57, 53]],
  ["laranja", "Laranja", [251, 140, 0]],
  ["amarelo", "Amarelo", [253, 216, 53]],
  ["verde", "Verde", [67, 160, 71]],
  ["menta", "Verde-água", [38, 198, 160]],
  ["ciano", "Ciano", [0, 188, 212]],
  ["azul", "Azul", [30, 136, 229]],
  ["anil", "Anil", [63, 81, 181]],
  ["roxo", "Roxo", [142, 36, 170]],
  ["rosa", "Rosa", [236, 64, 122]],
  ["dourado", "Dourado", [212, 175, 55]],
  ["kraft", "Papelão kraft", [196, 160, 110]],
  ["grafite", "Grafite", [84, 90, 100]],
];
export const PLANE_COLOR_KEYS: readonly string[] = PLANE_COLORS.map(([key]) => key);

// Padrões: texturas 256x256 em assets/plane_patterns "vestidas" no papel pelo mapa UV.
// O jornal é gratuito: é o papel reciclado da abertura do jogo.
export const PLANE_PATTERNS: readonly (readonly [string, string])[] = [
  ["liso", "Liso (só a cor)"],
  ["jornal", "Jornal"],
  ["papel_reciclado", "Papel reciclado"],
  ["kraft", "Kraft pardo"],
  ["caderno_pautado", "Caderno pautado"],
  ["eco_folhas", "Folhas"],
  ["bolinhas", "Bolinhas"],
  ["listras_papel", "Listras de papel"],
  ["origami_seigaiha", "Origami seigaiha"],
  ["blueprint", "Planta técnica"],
  ["aquarela", "Aquarela"],
  ["camuflado", "Camuflado selva"],
  ["deserto", "Camuflado deserto"],
  ["artico", "Camuflado ártico"],
  ["listras", "Listras de corrida"],
  ["xadrez", "Xadrez de corrida"],
  ["hexagonal", "Fibra hexagonal"],
  ["tigre", "Tigre"],
  ["chamas", "Chamas"],
  ["raios", "Raios solares"],
  ["pop_art", "Pop art"],
  ["prisma", "Prisma"],
  ["brasil", "Brasil"],
  ["cyberpunk", "Neon"],
  ["plasma", "Plasma"],
  ["galaxia", "Galáxia"],
];
export const PLANE_PATTERN_KEYS: readonly string[] = PLANE_PATTERNS.map(([key]) => key);
export const FREE_PATTERNS: ReadonlySet<string> = new Set(["liso", "jornal"]);
export const DEFAULT_PATTERN = "liso"; // papel branco limpo (o "jornal" pesado escondia as dobras)

// Loja de padrões (colecionismo): paga com os pontos somados de todos os voos.
export const PATTERN_PRICES: Readonly<Record<string, number>> = {
  papel_reciclado: 300,
  kraft: 300,
  caderno_pautado: 500,
  eco_folhas: 500,
  bolinhas: 700,
  listras_papel: 700,
  camuflado: 900,
  deserto: 900,
  artico: 900,
  listras: 1100,
  xadrez: 1100,
  hexagonal: 1300,
  tigre: 1300,
  origami_seigaiha: 1600,
  chamas: 1600,
  raios: 1800,
  pop_art: 1800,
  prisma: 2200,
  blueprint: 2200,
  brasil: 2500,
  aquarela: 3000,
  cyberpunk: 3500,
  plasma: 4000,
  galaxia: 5000,
};

export function patternLabel(key: string): string {
  const i = PLANE_PATTERN_KEYS.indexOf(key);
  return i >= 0 ? (PLANE_PATTERNS[i]?.[1] ?? key) : key;
}

export function colorLabel(key: string): string {
  const i = PLANE_COLOR_KEYS.indexOf(key);
  return i >= 0 ? (PLANE_COLORS[i]?.[1] ?? key) : key;
}

export function colorValue(key: string): Rgb | null {
  const i = PLANE_COLOR_KEYS.indexOf(key);
  return i >= 0 ? (PLANE_COLORS[i]?.[2] ?? null) : null;
}

// ----------------------------------------------------------------- manobras
/** Manobra só visual (a colisão usa a posição real do avião). */
export interface ManeuverStyle {
  readonly label: string;
  readonly duration: number; // segundos no jogo
  readonly sway: number; // deslocamento lateral máximo (em larguras do avião)
  readonly lift: number; // deslocamento vertical máximo (em larguras do avião)
  readonly depth: number; // quanto o avião encolhe ao se afastar (dz = 1)
}

export const MANEUVER_STYLES: Readonly<Record<string, ManeuverStyle>> = {
  tonneau: { label: "Tonneau (giro de 360°)", duration: 0.95, sway: 0.35, lift: 0.3, depth: 0.2 },
  looping: { label: "Looping vertical", duration: 1.5, sway: 0.3, lift: 0.55, depth: 0.3 },
  cobra: { label: "Manobra cobra", duration: 1.2, sway: 0.3, lift: 0.4, depth: 0.25 },
  decolagem: { label: "Decolagem", duration: 1.4, sway: 0.4, lift: 0.5, depth: 0.3 },
};
export const POWERUP_MANEUVERS: Readonly<Record<string, string>> = {
  shield: "looping",
  magnet: "tonneau",
  repair: "cobra",
};
export const START_MANEUVER = "decolagem";

/** Amostra de uma curva: t, roll, pitch, dx, dy, dz. */
export type ManeuverRow = readonly [number, number, number, number, number, number];

/** Curvas de reserva (mesmo formato do JSON), usadas se o arquivo faltar. */
export function builtinManeuvers(): Record<string, ManeuverRow[]> {
  const curves: Record<string, ManeuverRow[]> = {};
  const n = 33;
  for (const name of Object.keys(MANEUVER_STYLES)) {
    const rows: ManeuverRow[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const s = Math.sin(Math.PI * t);
      if (name === "tonneau") {
        rows.push([t, -360 * t, 0, 0.2 * Math.sin(2 * Math.PI * t), s, 0.4 * s]);
      } else if (name === "looping") {
        rows.push([t, 0, 360 * t, 0, (1 - Math.cos(2 * Math.PI * t)) / 2, 0.5 * Math.sin(2 * Math.PI * t)]);
      } else if (name === "cobra") {
        rows.push([t, 0, 78 * s * s, 0, 0.25 * s, s]);
      } else {
        rows.push([t, 0, 20 * (1 - t), 0, -0.25 * (1 - t), -(1 - t)]);
      }
    }
    curves[name] = rows;
  }
  return curves;
}

/** Curvas extraídas das animações glTF (maneuvers.json), sobre as de reserva. */
export function loadManeuvers(
  data: Readonly<Record<string, unknown>> = maneuversJson as Readonly<Record<string, unknown>>,
): Record<string, ManeuverRow[]> {
  const curves = builtinManeuvers();
  for (const name of Object.keys(MANEUVER_STYLES)) {
    const entry = data[name];
    const rows = entry !== null && typeof entry === "object" ? (entry as { samples?: unknown }).samples : undefined;
    if (
      Array.isArray(rows) &&
      rows.length >= 2 &&
      rows.every((r) => Array.isArray(r) && r.length === 6 && r.every((v) => typeof v === "number"))
    ) {
      curves[name] = rows as ManeuverRow[];
    }
  }
  return curves;
}

/** Curvas já carregadas (o Python lê o arquivo a cada chamada; aqui é resolvido na importação). */
export const MANEUVERS: Readonly<Record<string, readonly ManeuverRow[]>> = loadManeuvers();

/** Curvas de reserva já calculadas (o Python as recalcula a cada chamada). */
export const BUILTIN_MANEUVERS: Readonly<Record<string, readonly ManeuverRow[]>> = builtinManeuvers();
