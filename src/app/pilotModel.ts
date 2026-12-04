/** Editor do piloto (lógica pura). Porte de scenes/pilot.py: páginas, escolha, mobilidade e "Surpresa!". */

import {
  ACCESSORIES,
  EYE_CHOICES,
  GLASSES,
  HAIR_CHOICES,
  HAIR_COLOR_CHOICES,
  HEARING_AID,
  SHIRT_COLORS,
  SKIN_CHOICES,
  UNSELECTED,
  normalizePilot,
  optionKeys,
} from "../content";
import type { Option, PilotChoice } from "../content";

export interface PilotPage {
  field: string;
  label: string;
  options: readonly Option[];
}

const MOBILITY: readonly Option[] = [
  { key: "livre", label: "Sem dispositivo", color: null },
  { key: "cadeira", label: "Cadeira de rodas", color: null },
  { key: "andador", label: "Andador", color: null },
];

/** As nove páginas do editor, na ordem do Python. Cadeira e andador viram uma só página, "Apoio". */
export const PILOT_PAGES: readonly PilotPage[] = [
  { field: "pele", label: "Pele", options: SKIN_CHOICES },
  { field: "cabelo", label: "Cabelo", options: HAIR_CHOICES },
  { field: "cor_cabelo", label: "Cor do cabelo", options: HAIR_COLOR_CHOICES },
  { field: "olhos", label: "Olhos", options: EYE_CHOICES },
  { field: "roupa", label: "Roupa", options: SHIRT_COLORS },
  { field: "oculos", label: "Óculos", options: GLASSES },
  { field: "acessorio", label: "Acessório", options: ACCESSORIES },
  { field: "aparelho", label: "Aparelho auditivo", options: HEARING_AID },
  { field: "mobilidade", label: "Cadeira ou andador", options: MOBILITY },
];

/** Dispositivo de mobilidade em uso: "cadeira", "andador" ou "livre". */
export function mobility(look: Readonly<Record<string, string>>): string {
  if (look["cadeira"] === "sim") return "cadeira";
  if (look["andador"] === "sim") return "andador";
  return "livre";
}

/** Escolha atual numa página. */
export function selectedValue(look: Readonly<Record<string, string>>, field: string): string {
  return field === "mobilidade" ? mobility(look) : (look[field] ?? "");
}

/** Escolhe uma opção (altera `look` no lugar). Cadeira e andador nunca ficam juntos. */
export function chooseOption(look: PilotChoice, field: string, value: string): void {
  if (field === "mobilidade") {
    look["cadeira"] = value === "cadeira" ? "sim" : "nao";
    look["andador"] = value === "andador" ? "sim" : "nao";
  } else if (field === "cadeira" || field === "andador") {
    look[field] = value;
    if (value === "sim") look[field === "cadeira" ? "andador" : "cadeira"] = "nao";
  } else {
    look[field] = value;
  }
  Object.assign(look, normalizePilot(look));
}

/** "Surpresa!": sorteia o visual e preserva aparelho, cadeira, andador, óculos e o abafador. */
export function shuffleLook(look: PilotChoice, random: () => number = Math.random): void {
  const keep: Record<string, string> = {};
  for (const field of ["aparelho", "cadeira", "andador", "oculos"]) {
    const value = look[field];
    if (value !== undefined) keep[field] = value;
  }
  if (look["acessorio"] === "abafador") keep["acessorio"] = "abafador";
  for (const page of PILOT_PAGES) {
    if (page.field === "aparelho" || page.field === "mobilidade") continue;
    const keys = optionKeys(page.options);
    const pick = keys[Math.floor(random() * keys.length)];
    if (pick !== undefined) look[page.field] = pick;
  }
  Object.assign(look, keep);
  Object.assign(look, normalizePilot(look));
}

export { UNSELECTED };
