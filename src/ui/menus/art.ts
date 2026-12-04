/** Desenhos simples em SVG e CSS das telas de menu: piloto, avião, vila e mapa. Nada aqui lê regras do jogo. */

import {
  BIOMES,
  BIOME_MAP_COLORS,
  BIOME_ORDER,
  EYE_CHOICES,
  HAIR_COLOR_CHOICES,
  SHIRT_COLORS,
  SKIN_CHOICES,
  VILLAGE_UPGRADES,
  colorValue,
  findOption,
} from "../../content";
import type { Color, Option } from "../../content";
import { VILLAGE_SLOTS } from "../../app/village";
import { h, s } from "../dom";
import { artUrl } from "./aquarela";

const css = (c: Color | null, fallback = "#f5e9d2"): string => (c === null ? fallback : `rgb(${c.join(",")})`);
const colorOf = (options: readonly Option[], key: string): string => css(findOption(options, key).color);

// ------------------------------------------------------------------ piloto
/** Retrato do piloto montado com as opções (pele, cabelo, olhos, óculos, acessórios, cadeira, andador). */
export function pilotPortrait(look: Readonly<Record<string, string>>): SVGSVGElement {
  const get = (field: string, fallback: string): string => look[field] ?? fallback;
  const skin = colorOf(SKIN_CHOICES, get("pele", "sem_escolha"));
  const hair = colorOf(HAIR_COLOR_CHOICES, get("cor_cabelo", "sem_escolha"));
  const eyes = css(findOption(EYE_CHOICES, get("olhos", "sem_escolha")).color, "#6a3e28");
  const shirt = colorOf(SHIRT_COLORS, get("roupa", "papel"));
  const style = get("cabelo", "sem_escolha");
  const ink = "#22323a";
  const svg = s("svg", {
    viewBox: "0 0 200 270",
    class: "piloto-svg",
    role: "img",
    "aria-label": "Prévia do piloto",
  }) as SVGSVGElement;
  const add = (...nodes: SVGElement[]): void => svg.append(...nodes);
  const stroke = { stroke: ink, "stroke-width": 3, "stroke-linejoin": "round" } as const;

  if (get("cadeira", "nao") === "sim") {
    add(
      s("circle", { cx: 52, cy: 228, r: 30, fill: "none", ...stroke, "stroke-width": 6 }),
      s("circle", { cx: 148, cy: 228, r: 30, fill: "none", ...stroke, "stroke-width": 6 }),
      s("rect", { x: 56, y: 186, width: 88, height: 14, rx: 6, fill: "#4a859b", ...stroke }),
    );
  } else if (get("andador", "nao") === "sim") {
    add(
      s("path", { d: "M30 140 V252 M170 140 V252 M30 142 H170", fill: "none", stroke: "#4a859b", "stroke-width": 7 }),
      s("circle", { cx: 30, cy: 256, r: 7, fill: ink }),
      s("circle", { cx: 170, cy: 256, r: 7, fill: ink }),
    );
  }
  // corpo
  add(s("path", { d: "M58 245 L66 160 Q100 138 134 160 L142 245 Z", fill: shirt, ...stroke }));
  // cabelo atrás da cabeça
  const behind = ["longo", "trancas", "chiquinhas"].includes(style);
  if (behind) add(s("path", { d: "M50 90 Q50 30 100 30 Q150 30 150 90 L150 170 L50 170 Z", fill: hair, ...stroke }));
  if (style === "hijab") add(s("ellipse", { cx: 100, cy: 100, rx: 62, ry: 76, fill: hair, ...stroke }));
  // cabeça
  add(s("circle", { cx: 100, cy: 92, r: 46, fill: skin, ...stroke }));
  // cabelo na frente
  const cap = "M54 90 Q52 40 100 40 Q148 40 146 90 Q130 64 100 64 Q70 64 54 90 Z";
  switch (style) {
    case "curto":
    case "longo":
    case "trancas":
    case "chiquinhas":
    case "coque":
      add(s("path", { d: cap, fill: hair, ...stroke }));
      break;
    case "franja":
      add(s("path", { d: "M54 90 Q52 40 100 40 Q148 40 146 90 L146 74 Q100 82 54 74 Z", fill: hair, ...stroke }));
      break;
    case "moicano":
      add(s("path", { d: "M88 50 Q100 8 112 50 Z", fill: hair, ...stroke }));
      break;
    case "cacheado":
    case "crespo":
    case "puffs":
      for (const [cx, cy, r] of [
        [62, 66, 22],
        [86, 46, 24],
        [114, 46, 24],
        [138, 66, 22],
        [100, 40, 22],
      ] as const)
        add(s("circle", { cx, cy, r, fill: hair, ...stroke }));
      break;
    case "hijab":
      add(s("path", { d: "M56 92 Q56 46 100 46 Q144 46 144 92 Q126 70 100 70 Q74 70 56 92 Z", fill: hair, ...stroke }));
      break;
    default:
      break; // raspado e "escolher depois": sem fios
  }
  if (style === "coque") add(s("circle", { cx: 100, cy: 30, r: 17, fill: hair, ...stroke }));
  if (style === "chiquinhas") {
    add(
      s("circle", { cx: 46, cy: 78, r: 14, fill: hair, ...stroke }),
      s("circle", { cx: 154, cy: 78, r: 14, fill: hair, ...stroke }),
    );
  }
  if (style === "trancas") {
    add(
      s("path", {
        d: "M52 100 L44 170 M148 100 L156 170",
        fill: "none",
        stroke: hair,
        "stroke-width": 12,
        "stroke-linecap": "round",
      }),
    );
  }
  // rosto
  add(
    s("ellipse", { cx: 84, cy: 96, rx: 8, ry: 10, fill: "#fff", stroke: ink, "stroke-width": 2 }),
    s("ellipse", { cx: 116, cy: 96, rx: 8, ry: 10, fill: "#fff", stroke: ink, "stroke-width": 2 }),
    s("circle", { cx: 84, cy: 98, r: 5, fill: eyes }),
    s("circle", { cx: 116, cy: 98, r: 5, fill: eyes }),
    s("circle", { cx: 84, cy: 98, r: 2, fill: ink }),
    s("circle", { cx: 116, cy: 98, r: 2, fill: ink }),
    s("path", {
      d: "M84 120 Q100 134 116 120",
      fill: "none",
      stroke: ink,
      "stroke-width": 3,
      "stroke-linecap": "round",
    }),
  );
  // óculos
  const glasses = get("oculos", "nenhum");
  if (glasses !== "nenhum") {
    const round = glasses === "redondo";
    const fill = glasses === "sol" ? "rgba(34,50,58,0.85)" : "rgba(255,255,255,0.25)";
    add(
      s("rect", { x: 70, y: 84, width: 28, height: 24, rx: round ? 12 : 4, fill, ...stroke, "stroke-width": 3 }),
      s("rect", { x: 102, y: 84, width: 28, height: 24, rx: round ? 12 : 4, fill, ...stroke, "stroke-width": 3 }),
      s("path", { d: "M98 94 H102", stroke: ink, "stroke-width": 3 }),
    );
  }
  // aparelho auditivo
  if (get("aparelho", "nao") === "sim") {
    add(
      s("path", {
        d: "M148 88 Q160 100 150 118",
        fill: "none",
        stroke: "#2b939d",
        "stroke-width": 6,
        "stroke-linecap": "round",
      }),
      s("circle", { cx: 150, cy: 118, r: 6, fill: "#2b939d", ...stroke, "stroke-width": 2 }),
    );
  }
  // acessório
  const accessory = get("acessorio", "nenhum");
  const accent = "#f1b54d";
  if (accessory === "bone" || accessory === "capacete") {
    add(
      s("path", {
        d: "M52 78 Q52 34 100 34 Q148 34 148 78 Z",
        fill: accessory === "bone" ? "#2f7fd6" : "#8a6a4a",
        ...stroke,
      }),
      s("path", { d: "M44 80 H116", stroke: ink, "stroke-width": 8, "stroke-linecap": "round" }),
    );
    if (accessory === "capacete")
      add(s("circle", { cx: 100, cy: 56, r: 8, fill: accent, ...stroke, "stroke-width": 2 }));
  } else if (accessory === "lenco") {
    add(s("path", { d: "M52 78 Q100 52 148 78 L148 92 Q100 68 52 92 Z", fill: "#d8758e", ...stroke }));
  } else if (accessory === "abafador") {
    add(
      s("path", { d: "M50 96 Q50 30 100 30 Q150 30 150 96", fill: "none", stroke: ink, "stroke-width": 7 }),
      s("rect", { x: 36, y: 84, width: 22, height: 40, rx: 9, fill: "#5d9da6", ...stroke }),
      s("rect", { x: 142, y: 84, width: 22, height: 40, rx: 9, fill: "#5d9da6", ...stroke }),
    );
  } else if (accessory === "flor") {
    for (const [cx, cy] of [
      [132, 56],
      [144, 66],
      [132, 74],
      [120, 66],
    ] as const)
      add(s("circle", { cx, cy, r: 8, fill: "#f06292", ...stroke, "stroke-width": 2 }));
    add(s("circle", { cx: 132, cy: 66, r: 5, fill: accent, ...stroke, "stroke-width": 2 }));
  } else if (accessory === "tiara") {
    add(
      s("path", {
        d: "M58 70 Q100 40 142 70",
        fill: "none",
        stroke: accent,
        "stroke-width": 8,
        "stroke-linecap": "round",
      }),
    );
  } else if (accessory === "coroa") {
    add(s("path", { d: "M62 58 L66 28 L82 46 L100 22 L118 46 L134 28 L138 58 Z", fill: accent, ...stroke }));
  }
  return svg;
}

// ------------------------------------------------------------------ avião
const PLANE_SHAPES: Readonly<Record<string, string>> = {
  dart: "50% 0%, 70% 78%, 56% 100%, 50% 90%, 44% 100%, 30% 78%",
  glider: "50% 0%, 96% 70%, 60% 100%, 50% 94%, 40% 100%, 4% 70%",
  stubby: "50% 0%, 88% 55%, 62% 100%, 50% 92%, 38% 100%, 12% 55%",
  binder: "50% 0%, 64% 20%, 66% 90%, 50% 100%, 34% 90%, 36% 20%",
  needle: "50% 0%, 60% 85%, 53% 100%, 50% 94%, 47% 100%, 40% 85%",
  hoverboard: "30% 0%, 70% 0%, 70% 100%, 30% 100%",
  crane: "50% 0%, 62% 34%, 100% 40%, 64% 62%, 70% 100%, 50% 80%, 30% 100%, 36% 62%, 0% 40%, 38% 34%",
  accordion:
    "50% 0%, 66% 20%, 54% 36%, 82% 56%, 56% 72%, 62% 100%, 50% 90%, 38% 100%, 44% 72%, 18% 56%, 46% 36%, 34% 20%",
  jetfighter: "50% 0%, 58% 40%, 100% 88%, 62% 82%, 56% 100%, 50% 94%, 44% 100%, 38% 82%, 0% 88%, 42% 40%",
  tailboom: "50% 0%, 74% 56%, 54% 62%, 54% 100%, 46% 100%, 46% 62%, 26% 56%",
  bis14: "10% 12%, 90% 12%, 90% 52%, 10% 52%, 10% 62%, 90% 62%, 90% 100%, 10% 100%",
};

/** Fundo CSS de cada padrão do papel (aproximação das texturas do jogo). */
const PATTERN_CSS: Readonly<Record<string, string>> = {
  liso: "none",
  jornal: "repeating-linear-gradient(0deg, #4d4a44 0 1px, transparent 1px 5px), linear-gradient(#e7e1d1, #dcd5c2)",
  papel_reciclado: "radial-gradient(#b7ab8e 1px, transparent 1.5px) 0 0 / 7px 7px, #d8cfb6",
  kraft: "repeating-linear-gradient(45deg, rgba(0,0,0,0.06) 0 2px, transparent 2px 6px), #c4a06e",
  caderno_pautado:
    "repeating-linear-gradient(0deg, #8fb8e8 0 1px, transparent 1px 12px), linear-gradient(90deg, transparent 18%, #e57373 18% 19%, transparent 19%), #fffdf5",
  eco_folhas: "radial-gradient(ellipse 6px 3px at 30% 40%, #3f8f4a 98%, transparent) 0 0 / 16px 14px, #d9ecd2",
  bolinhas: "radial-gradient(circle, #e53935 4px, transparent 4.5px) 0 0 / 16px 16px, #fffaf0",
  listras_papel: "repeating-linear-gradient(90deg, #f3d9a4 0 8px, #fffaf0 8px 16px)",
  origami_seigaiha:
    "radial-gradient(circle at 50% 100%, transparent 8px, #2e5b8a 9px 11px, transparent 12px) 0 0 / 20px 12px, #dfeaf5",
  blueprint:
    "repeating-linear-gradient(0deg, rgba(255,255,255,0.35) 0 1px, transparent 1px 10px), repeating-linear-gradient(90deg, rgba(255,255,255,0.35) 0 1px, transparent 1px 10px), #1d4e89",
  aquarela: "linear-gradient(120deg, #8ecae6, #ffb4a2 40%, #cdb4db 70%, #b7e4c7)",
  camuflado:
    "radial-gradient(ellipse 12px 8px at 25% 30%, #3b5d2e 98%, transparent) 0 0 / 30px 24px, radial-gradient(ellipse 10px 7px at 70% 70%, #6b8f3f 98%, transparent) 0 0 / 28px 22px, #8aa05a",
  deserto:
    "radial-gradient(ellipse 12px 8px at 25% 30%, #b08850 98%, transparent) 0 0 / 30px 24px, radial-gradient(ellipse 10px 7px at 70% 70%, #8d6b3b 98%, transparent) 0 0 / 28px 22px, #d9bf8c",
  artico:
    "radial-gradient(ellipse 12px 8px at 25% 30%, #aebccc 98%, transparent) 0 0 / 30px 24px, radial-gradient(ellipse 10px 7px at 70% 70%, #dde6ef 98%, transparent) 0 0 / 28px 22px, #f2f6fa",
  listras: "linear-gradient(90deg, transparent 38%, #e53935 38% 46%, #fff 46% 54%, #e53935 54% 62%, transparent 62%)",
  xadrez: "conic-gradient(#222 25%, #fff 0 50%, #222 0 75%, #fff 0) 0 0 / 22px 22px",
  hexagonal:
    "repeating-linear-gradient(60deg, rgba(255,255,255,0.18) 0 2px, transparent 2px 12px), repeating-linear-gradient(-60deg, rgba(255,255,255,0.18) 0 2px, transparent 2px 12px), #2a2d34",
  tigre: "repeating-linear-gradient(115deg, #1a1a1a 0 5px, #f28c28 5px 16px)",
  chamas: "linear-gradient(0deg, #c62828, #f57c00 45%, #ffd54f 80%, #fff3c4)",
  raios: "repeating-conic-gradient(from 0deg at 50% 60%, #ffd54f 0 15deg, #fff3c4 15deg 30deg)",
  pop_art: "radial-gradient(circle, #e91e63 3px, transparent 3.5px) 0 0 / 9px 9px, #ffeb3b",
  prisma: "conic-gradient(from 30deg at 50% 60%, #e53935, #fb8c00, #fdd835, #43a047, #1e88e5, #8e24aa, #e53935)",
  brasil: "linear-gradient(135deg, #009c3b 0 36%, #ffdf00 36% 64%, #002776 64%)",
  cyberpunk: "linear-gradient(135deg, #12002b, #ff2bd6 55%, #00e5ff)",
  plasma:
    "radial-gradient(circle at 30% 30%, #ff80ab, transparent 55%), radial-gradient(circle at 70% 70%, #40c4ff, transparent 55%), #4a148c",
  galaxia:
    "radial-gradient(circle at 20% 30%, #fff 0.8px, transparent 1.5px) 0 0 / 22px 22px, radial-gradient(circle at 60% 60%, #7e57c2, transparent 60%), #0b0f2e",
};

/** Fundo CSS de um padrão (para fichas e prévia). */
export function patternBackground(key: string): string {
  return PATTERN_CSS[key] ?? "none";
}

/** Cor CSS do papel: a escolhida, ou o branco-papel do estúdio quando "original". */
export function paperColor(colorKey: string): string {
  const c = colorValue(colorKey);
  return c === null ? "#f7f1e3" : `rgb(${c.join(",")})`;
}

/** Avião de papel de cima, no formato do modelo, com a cor e o padrão escolhidos. */
export function planePreview(model: string, colorKey: string, patternKey: string, className = "aviao"): HTMLElement {
  const shape = PLANE_SHAPES[model] ?? PLANE_SHAPES["dart"] ?? "";
  const body = h("div", { class: "aviao__corpo", "aria-hidden": "true" });
  body.style.clipPath = `polygon(${shape})`;
  const fold = "linear-gradient(90deg, transparent 49%, rgba(23,50,90,0.4) 49.5% 50.5%, transparent 51%)";
  const pattern = patternBackground(patternKey);
  body.style.background = `${fold}, ${pattern === "none" ? "" : `${pattern}, `}${paperColor(colorKey)}`;
  return h("div", { class: className, "data-modelo": model, role: "img", "aria-label": "Prévia do avião" }, body);
}

// ------------------------------------------------------------------ vila
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mix(a: Color, b: Color, t: number): string {
  return `rgb(${[0, 1, 2].map((i) => Math.round(lerp(a[i] ?? 0, b[i] ?? 0, t))).join(",")})`;
}

/** Pictograma simples de cada obra, desenhado a partir da base (0, 0) para cima. */
function upgradeIcon(key: string): SVGElement {
  const ink = { stroke: "#22323a", "stroke-width": 2.5, "stroke-linejoin": "round" } as const;
  const g = s("g", {});
  const add = (...nodes: SVGElement[]): void => g.append(...nodes);
  switch (key) {
    case "ponto_troca":
      add(
        s("rect", { x: -34, y: -48, width: 20, height: 48, fill: "#1e6fd9", ...ink }),
        s("rect", { x: -10, y: -48, width: 20, height: 48, fill: "#e53935", ...ink }),
        s("rect", { x: 14, y: -48, width: 20, height: 48, fill: "#fbc02d", ...ink }),
      );
      break;
    case "horta":
      for (const x of [-30, -10, 10, 30]) add(s("circle", { cx: x, cy: -12, r: 9, fill: "#43a047", ...ink }));
      add(s("rect", { x: -42, y: -4, width: 84, height: 8, fill: "#8d6e63", ...ink }));
      break;
    case "paineis":
      add(
        s("path", { d: "M-40 -10 L-24 -52 H44 L28 -10 Z", fill: "#2f6fa5", ...ink }),
        s("path", { d: "M-8 -52 L-12 -10 M16 -52 L12 -10 M-32 -31 H36", stroke: "#cfe9f7", "stroke-width": 2 }),
      );
      break;
    case "compostor":
      add(
        s("rect", { x: -26, y: -38, width: 52, height: 38, fill: "#8d6e63", ...ink }),
        s("path", { d: "M0 -38 Q-4 -56 14 -58 Q16 -42 0 -38 Z", fill: "#43a047", ...ink }),
      );
      break;
    case "cisterna":
      add(
        s("rect", { x: -26, y: -50, width: 52, height: 50, rx: 8, fill: "#9aa5ad", ...ink }),
        s("ellipse", { cx: 0, cy: -50, rx: 26, ry: 7, fill: "#4fc3f7", ...ink }),
      );
      break;
    case "bicicletario":
      add(
        s("circle", { cx: -18, cy: -12, r: 12, fill: "none", ...ink }),
        s("circle", { cx: 18, cy: -12, r: 12, fill: "none", ...ink }),
        s("path", { d: "M-18 -12 L-4 -34 H12 L18 -12 M-4 -34 L6 -12 H-18", fill: "none", ...ink }),
      );
      break;
    case "telhado_verde":
      add(
        s("rect", { x: -34, y: -34, width: 68, height: 34, fill: "#f5e6c6", ...ink }),
        s("path", { d: "M-42 -34 L0 -62 L42 -34 Z", fill: "#43a047", ...ink }),
        s("rect", { x: -8, y: -20, width: 16, height: 20, fill: "#9b6945", ...ink }),
      );
      break;
    case "turbina":
      add(
        s("path", { d: "M-4 0 L-2 -80 H2 L4 0 Z", fill: "#eceff1", ...ink }),
        s("path", {
          d: "M0 -80 L-6 -112 M0 -80 L30 -62 M0 -80 L-26 -62",
          stroke: "#eceff1",
          "stroke-width": 6,
          "stroke-linecap": "round",
        }),
        s("circle", { cx: 0, cy: -80, r: 5, fill: "#90a4ae", ...ink }),
      );
      break;
    default:
      add(s("rect", { x: -20, y: -40, width: 40, height: 40, fill: "#ccc", ...ink }));
  }
  return g;
}

/** Pictograma da obra num SVG próprio (cartões da vila). */
export function upgradeBadge(key: string, owned: boolean): SVGSVGElement {
  const svg = s("svg", {
    viewBox: "-60 -120 120 130",
    class: owned ? "obra obra--pronta" : "obra",
    "aria-hidden": "true",
  });
  svg.append(upgradeIcon(key));
  return svg as SVGSVGElement;
}

const SKY_POLLUTED: Color = [74, 82, 96];
const HORIZON_POLLUTED: Color = [163, 155, 140];
const SKY_CLEAN: Color = [63, 165, 234];
const HORIZON_CLEAN: Color = [255, 242, 176];
const GROUND_POLLUTED: Color = [140, 132, 112];
const GROUND_CLEAN: Color = [127, 194, 106];
const WATER_POLLUTED: Color = [75, 90, 82];
const WATER_CLEAN: Color = [43, 179, 196];

/** Diorama da vila: céu, chão e rio ficam mais limpos com o progresso; cada obra pronta aparece no seu lugar. */
export function villageScene(vila: readonly string[], progress: number): SVGSVGElement {
  const t = Math.min(1, Math.max(0, progress));
  const svg = s("svg", {
    viewBox: "0 330 1100 240",
    class: "vila-svg",
    role: "img",
    "aria-label": `Desenho da vila, ${Math.round(t * 100)}% sustentável`,
    preserveAspectRatio: "xMidYMid slice",
  }) as SVGSVGElement;
  const defs = s(
    "defs",
    {},
    s(
      "linearGradient",
      { id: "vila-ceu", x1: 0, y1: 0, x2: 0, y2: 1 },
      s("stop", { offset: "0", "stop-color": mix(SKY_POLLUTED, SKY_CLEAN, t) }),
      s("stop", { offset: "1", "stop-color": mix(HORIZON_POLLUTED, HORIZON_CLEAN, t) }),
    ),
  );
  svg.append(
    defs,
    s("rect", { x: 0, y: 330, width: 1100, height: 100, fill: "url(#vila-ceu)" }),
    s("path", {
      d: "M-20 420 Q150 350 330 410 T700 400 T1120 410 V440 H-20 Z",
      fill: mix([110, 116, 120], [90, 166, 106], t),
    }),
    s("rect", { x: 0, y: 410, width: 1100, height: 170, fill: mix(GROUND_POLLUTED, GROUND_CLEAN, t) }),
    s("path", { d: "M1120 420 Q760 450 520 480 T-20 560 V580 H1120 Z", fill: mix(WATER_POLLUTED, WATER_CLEAN, t) }),
    s("ellipse", { cx: 580, cy: 492, rx: 125, ry: 28, fill: "#e6cfa0", stroke: "#22323a", "stroke-width": 3 }),
  );
  // moradias de fundo: cinzentas no começo, quentes depois
  const houses = [230, 395, 760, 905, 1035];
  houses.forEach((x, i) => {
    const solar = t >= (i + 0.5) / houses.length;
    svg.append(
      s("rect", {
        x: x - 30,
        y: 432,
        width: 60,
        height: 40,
        fill: solar ? "#f5e6c6" : "#aeb4b5",
        stroke: "#22323a",
        "stroke-width": 2.5,
      }),
      s("path", {
        d: `M${x - 38} 434 L${x} 404 L${x + 38} 434 Z`,
        fill: solar ? "#dd8460" : "#7b7c78",
        stroke: "#22323a",
        "stroke-width": 2.5,
      }),
    );
  });
  for (const upgrade of VILLAGE_UPGRADES) {
    const slot = VILLAGE_SLOTS[upgrade.key];
    if (slot === undefined) continue;
    const [x, base, height] = slot;
    const owned = vila.includes(upgrade.key);
    const g = s("g", {
      transform: `translate(${x} ${base}) scale(${(height / 60) * (owned ? 1 : 0.8)})`,
      opacity: owned ? 1 : 0.28,
      "data-obra": upgrade.key,
      "data-pronta": String(owned),
    });
    g.append(upgradeIcon(upgrade.key));
    svg.append(g);
  }
  return svg;
}

// ------------------------------------------------------------------ mapa
type LonLat = readonly [number, number];
const BRAZIL: readonly LonLat[] = [
  [-73.9, -7.4],
  [-72.6, -9.9],
  [-70.5, -11.0],
  [-69.4, -10.9],
  [-65.4, -9.8],
  [-65.3, -11.6],
  [-62.3, -13.0],
  [-60.1, -13.7],
  [-60.0, -16.3],
  [-58.3, -16.3],
  [-58.4, -17.9],
  [-57.6, -19.9],
  [-58.1, -20.2],
  [-57.9, -22.1],
  [-55.7, -22.3],
  [-54.6, -25.6],
  [-53.8, -27.1],
  [-55.6, -28.2],
  [-57.6, -30.2],
  [-56.0, -30.9],
  [-53.4, -33.7],
  [-52.1, -32.0],
  [-50.7, -30.4],
  [-48.6, -28.2],
  [-48.4, -25.8],
  [-46.9, -24.3],
  [-44.7, -23.3],
  [-42.0, -22.9],
  [-40.9, -21.9],
  [-39.7, -19.6],
  [-39.2, -17.7],
  [-38.9, -13.4],
  [-37.0, -11.0],
  [-35.1, -9.0],
  [-34.8, -7.1],
  [-35.3, -5.2],
  [-37.3, -4.7],
  [-39.9, -2.9],
  [-41.9, -2.8],
  [-44.3, -2.5],
  [-48.4, -1.2],
  [-50.0, 0.0],
  [-51.2, 4.1],
  [-51.6, 4.3],
  [-54.0, 2.3],
  [-56.0, 1.9],
  [-58.8, 1.3],
  [-60.0, 5.2],
  [-61.4, 4.3],
  [-63.4, 3.9],
  [-64.8, 4.1],
  [-64.0, 2.0],
  [-66.9, 1.2],
  [-69.4, 1.1],
  [-69.8, -0.3],
  [-69.9, -4.2],
  [-72.9, -5.2],
];
const REGIONS: Readonly<Record<string, readonly LonLat[]>> = {
  amazonia: [
    [-75, 6],
    [-75, -12],
    [-62, -13],
    [-60, -14.5],
    [-56, -13],
    [-52, -11.5],
    [-49.5, -9],
    [-48.5, -5.5],
    [-46, -3],
    [-44.5, -1],
    [-50, 6],
  ],
  caatinga: [
    [-46, -3],
    [-41, -2.6],
    [-37, -4.5],
    [-35.8, -6.0],
    [-36.5, -9.5],
    [-38.5, -12.0],
    [-40.5, -15.5],
    [-43.8, -16.0],
    [-44.5, -13.0],
    [-45.5, -10.0],
    [-44.0, -6.5],
    [-46.0, -4.5],
  ],
  mata_atlantica: [
    [-35, -6],
    [-34, -8],
    [-38, -13],
    [-39, -18],
    [-41, -22.5],
    [-44.7, -23.4],
    [-48.6, -28.4],
    [-50.5, -30],
    [-53, -29.5],
    [-55.5, -27.5],
    [-54.5, -24.5],
    [-52, -22.5],
    [-48.5, -21.5],
    [-45, -20],
    [-42, -17],
    [-40.5, -15.5],
    [-38.5, -12],
    [-36.5, -9.5],
    [-35.8, -6],
  ],
  pampa: [
    [-57.7, -30.2],
    [-53.4, -33.9],
    [-51, -31],
    [-53, -29.5],
    [-55.5, -28.5],
  ],
  pantanal: [
    [-58.2, -16],
    [-55.5, -16.5],
    [-55.5, -20.5],
    [-57.9, -22],
    [-58.2, -19],
  ],
};
const MAP_W = 560;
const MAP_H = 468;
const LON: readonly [number, number] = [-74.5, -33.8];
const LAT: readonly [number, number] = [5.6, -34.2];

function toMap([lon, lat]: LonLat): [number, number] {
  const spanLon = LON[1] - LON[0];
  const spanLat = LAT[0] - LAT[1];
  const scale = Math.min(MAP_W / spanLon, MAP_H / spanLat);
  return [(lon - LON[0]) * scale + (MAP_W - spanLon * scale) / 2, (LAT[0] - lat) * scale];
}

const points = (list: readonly LonLat[]): string =>
  list
    .map((p) =>
      toMap(p)
        .map((n) => n.toFixed(1))
        .join(","),
    )
    .join(" ");

/** Contorno do Brasil com os biomas e as cidades (a cidade em foco fica laranja). */
export function brazilMap(focus: string | null, stars: Readonly<Record<string, number>>): SVGSVGElement {
  const svg = s("svg", {
    viewBox: `0 0 ${MAP_W} ${MAP_H}`,
    class: "mapa-svg",
    role: "img",
    "aria-label": "Mapa do Brasil",
  }) as SVGSVGElement;
  // pigmento de aquarela dentro da silhueta; as regiões entram como lavagens translúcidas por cima
  svg.append(
    s("defs", {}, s("clipPath", { id: "mapa-brasil" }, s("polygon", { points: points(BRAZIL) }))),
    s("polygon", { points: points(BRAZIL), fill: "#f3ead8" }),
    s("image", {
      href: artUrl("mapa_pigmento"),
      x: 0,
      y: 0,
      width: MAP_W,
      height: MAP_H,
      preserveAspectRatio: "xMidYMid slice",
      "clip-path": "url(#mapa-brasil)",
      class: "mapa-svg__pigmento",
      "data-arte": "mapa_pigmento",
    }),
  );
  for (const [key, region] of Object.entries(REGIONS)) {
    svg.append(
      s("polygon", {
        points: points(region),
        fill: css(BIOME_MAP_COLORS[key] ?? null),
        opacity: 0.55,
        "clip-path": "url(#mapa-brasil)",
        class: "mapa-svg__regiao",
      }),
    );
  }
  svg.append(s("polygon", { points: points(BRAZIL), fill: "none", stroke: "#12284f", "stroke-width": 3 }));
  for (const key of BIOME_ORDER) {
    const biome = BIOMES[key];
    if (biome === undefined) continue;
    const [x, y] = toMap(biome.mapPoint);
    const active = key === focus;
    svg.append(
      s("circle", { cx: x, cy: y, r: active ? 17 : 13, fill: "#fff" }),
      s("circle", { cx: x, cy: y, r: active ? 13 : 9, fill: active ? "#f28c28" : "#174a6e" }),
      s(
        "text",
        {
          x: x > MAP_W * 0.6 ? x - 20 : x + 20,
          y: y - 10,
          class: "mapa-svg__cidade",
          "text-anchor": x > MAP_W * 0.6 ? "end" : "start",
        },
        `${biome.city} · ${stars[key] ?? 0}/3`,
      ),
    );
  }
  return svg;
}
