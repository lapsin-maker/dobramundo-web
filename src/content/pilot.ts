// Opções do piloto (GDD, seção 6): tom de pele, cabelo, óculos e acessórios, sem
// marcação de gênero; cadeira de rodas e aparelho auditivo são itens comuns.

import { rgb } from "./items";
import type { Color } from "./items";

export interface Option {
  readonly key: string;
  readonly label: string;
  readonly color: Color | null;
}

function opt(key: string, label: string, color: Color | null = null): Option {
  return { key, label, color };
}

export const SKIN_TONES: readonly Option[] = [
  opt("pele1", "Tom 1", rgb("f6d3b3")),
  opt("pele2", "Tom 2", rgb("e8b48a")),
  opt("pele3", "Tom 3", rgb("c98e62")),
  opt("pele4", "Tom 4", rgb("a0673f")),
  opt("pele5", "Tom 5", rgb("7a4a2a")),
  opt("pele6", "Tom 6", rgb("4f2f1b")),
  // tons de fantasia: a criança pode ser da cor que quiser
  opt("roxo", "Roxo", rgb("a97bdc")),
  opt("azul", "Azul", rgb("6fb3e8")),
  opt("verde", "Verde", rgb("7ccf86")),
  opt("rosa", "Rosa", rgb("f4a3bf")),
];
// A ausência de escolha é diferente de uma escolha de tom: o primeiro piloto usa
// papel creme como rosto provisório, sem predefinir a identidade da criança.
export const UNSELECTED = "sem_escolha";
export const SKIN_CHOICES: readonly Option[] = [opt(UNSELECTED, "Escolher depois", rgb("f5e9d2")), ...SKIN_TONES];
export const HAIR_STYLES: readonly Option[] = [
  opt("curto", "Curto"),
  opt("cacheado", "Cacheado"),
  opt("crespo", "Black power"),
  opt("longo", "Longo"),
  opt("trancas", "Tranças"),
  opt("coque", "Coque"),
  opt("franja", "Franja"),
  opt("chiquinhas", "Maria-chiquinha"),
  opt("puffs", "Afro puffs"),
  opt("moicano", "Moicano"),
  opt("hijab", "Lenço (hijab)"),
  opt("raspado", "Raspado"),
];
export const HAIR_CHOICES: readonly Option[] = [opt(UNSELECTED, "Escolher depois"), ...HAIR_STYLES];
export const HAIR_COLORS: readonly Option[] = [
  opt("preto", "Preto", rgb("1e1a18")),
  opt("castanho", "Castanho", rgb("5a3a22")),
  opt("ruivo", "Ruivo", rgb("b5522a")),
  opt("loiro", "Loiro", rgb("e0b85a")),
  opt("grisalho", "Grisalho", rgb("b8b8b8")),
  opt("azul", "Azul", rgb("3a7bd5")),
  opt("rosa", "Rosa", rgb("e86aa6")),
  opt("verde", "Verde", rgb("3fae5a")),
  opt("roxo", "Roxo", rgb("8e5ad1")),
  opt("branco", "Branco", rgb("f2f2f2")),
];
export const HAIR_COLOR_CHOICES: readonly Option[] = [
  opt(UNSELECTED, "Escolher depois", rgb("f5e9d2")),
  ...HAIR_COLORS,
];
export const SHIRT_COLORS: readonly Option[] = [
  opt("papel", "Papel", rgb("efe2c2")),
  opt("amarela", "Amarela", rgb("f9c22e")),
  opt("verde", "Verde", rgb("3fae5a")),
  opt("azul", "Azul", rgb("2f7fd6")),
  opt("vermelha", "Vermelha", rgb("e2483d")),
  opt("roxa", "Roxa", rgb("8e5ad1")),
  opt("laranja", "Laranja", rgb("f07c2a")),
  opt("rosa", "Rosa", rgb("f06292")),
  opt("turquesa", "Turquesa", rgb("1fb0a8")),
];
export const EYE_COLORS: readonly Option[] = [
  opt("castanhos", "Castanhos", rgb("6a3e28")),
  opt("azuis", "Azuis", rgb("2785bd")),
  opt("verdes", "Verdes", rgb("34855a")),
  opt("mel", "Mel", rgb("ba7a25")),
  opt("violeta", "Violeta", rgb("8357aa")),
  opt("cinza", "Cinza", rgb("687783")),
];
export const EYE_CHOICES: readonly Option[] = [opt(UNSELECTED, "Escolher depois"), ...EYE_COLORS];
export const GLASSES: readonly Option[] = [
  opt("nenhum", "Sem óculos"),
  opt("redondo", "Óculos redondos"),
  opt("quadrado", "Óculos quadrados"),
  opt("sol", "Óculos de sol"),
];
export const ACCESSORIES: readonly Option[] = [
  opt("nenhum", "Nenhum"),
  opt("bone", "Boné"),
  opt("lenco", "Lenço"),
  opt("abafador", "Abafador de ruído"),
  opt("capacete", "Capacete de aviador"),
  opt("flor", "Flor"),
  opt("tiara", "Tiara"),
  opt("coroa", "Coroa de papel"),
];
// Itens assistivos: opções comuns, sem destaque especial no menu.
export const HEARING_AID: readonly Option[] = [opt("nao", "Sem aparelho auditivo"), opt("sim", "Aparelho auditivo")];
export const WHEELCHAIR: readonly Option[] = [opt("nao", "Sem cadeira de rodas"), opt("sim", "Cadeira de rodas")];
export const WALKER: readonly Option[] = [opt("nao", "Sem andador"), opt("sim", "Andador")];

/** Campo do piloto: chave, rótulo e opções. */
export type PilotField = readonly [string, string, readonly Option[]];

export const PILOT_FIELDS: readonly PilotField[] = [
  ["pele", "Pele", SKIN_TONES],
  ["cabelo", "Cabelo", HAIR_STYLES],
  ["cor_cabelo", "Cor do cabelo", HAIR_COLORS],
  ["roupa", "Roupa", SHIRT_COLORS],
  ["olhos", "Olhos", EYE_COLORS],
  ["oculos", "Óculos", GLASSES],
  ["acessorio", "Acessório", ACCESSORIES],
  ["aparelho", "Aparelho auditivo", HEARING_AID],
  ["cadeira", "Cadeira de rodas", WHEELCHAIR],
  ["andador", "Andador", WALKER],
];
// As chaves seguem o save do Python (cor_cabelo etc.), não o camelCase.
export type PilotChoice = Record<string, string>;
export const DEFAULT_PILOT: Readonly<PilotChoice> = {
  pele: UNSELECTED,
  cabelo: UNSELECTED,
  cor_cabelo: UNSELECTED,
  roupa: "papel",
  olhos: UNSELECTED,
  oculos: "nenhum",
  acessorio: "nenhum",
  aparelho: "nao",
  cadeira: "nao",
  andador: "nao",
};

export function optionKeys(options: readonly Option[]): string[] {
  return options.map((o) => o.key);
}

/** Opção pela chave; se não existir, a primeira. */
export function findOption(options: readonly Option[], key: string): Option {
  return options.find((o) => o.key === key) ?? (options[0] as Option);
}

/** Completa e valida a escolha do piloto vinda do save. */
export function normalizePilot(data: unknown): PilotChoice {
  const result: PilotChoice = { ...DEFAULT_PILOT };
  if (data !== null && typeof data === "object" && !Array.isArray(data)) {
    const record = data as Record<string, unknown>;
    for (const [field, , options] of PILOT_FIELDS) {
      const value = record[field];
      if (typeof value === "string" && optionKeys(options).includes(value)) result[field] = value;
    }
    for (const field of ["pele", "cabelo", "cor_cabelo", "olhos"]) {
      if (record[field] === UNSELECTED) result[field] = UNSELECTED;
    }
  }
  // Saves antigos não têm `andador` e continuam iguais. Se um perfil editado
  // tiver os dois dispositivos por corrupção/edição manual, prioriza a cadeira.
  if (result["cadeira"] === "sim") result["andador"] = "nao";
  return result;
}
