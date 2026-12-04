/**
 * Piloto 3D a partir das escolhas do perfil (puro, testável): quais GLB entram no avião e a cor
 * de cada parte tingida (pele, camisa e cabelo). Os nomes das partes seguem os nós dos GLB
 * PILOTO_*: `skin`, `shirt`, `hair_*`, `hijab`.
 */

import {
  ACCESSORIES,
  GLASSES,
  HAIR_COLOR_CHOICES,
  HAIR_STYLES,
  SHIRT_COLORS,
  SKIN_CHOICES,
  UNSELECTED,
  findOption,
} from "../content";
import type { Color, Option } from "../content";

export type PilotLookChoice = Readonly<Record<string, string>>;

/** Pose do piloto no voo: sentado no avião (ou na cadeira de rodas). */
export const FLIGHT_BODY_MODEL = "PILOTO_corpo_sentada";

/** Cor padrão do cabelo quando ainda não foi escolhida (castanho escuro). */
const DEFAULT_HAIR: Color = [58, 38, 24];

export interface PilotTints {
  skin: Color;
  shirt: Color;
  hair: Color;
}

function value(look: PilotLookChoice, field: string, fallback: string): string {
  return look[field] ?? fallback;
}

function colorOf(options: readonly Option[], key: string, fallback: Color): Color {
  return findOption(options, key).color ?? fallback;
}

/** GLB do corpo, do cabelo, dos óculos, do acessório, do aparelho auditivo e da cadeira, nessa ordem. */
export function pilotModels(look: PilotLookChoice): string[] {
  const models = [FLIGHT_BODY_MODEL];
  const style = value(look, "cabelo", UNSELECTED);
  if (style === "hijab") models.push("PILOTO_hijab");
  else if (HAIR_STYLES.some((o) => o.key === style) && style !== "raspado") models.push(`PILOTO_hair_${style}`);
  const glasses = value(look, "oculos", "nenhum");
  if (GLASSES.some((o) => o.key === glasses) && glasses !== "nenhum") models.push(`PILOTO_glasses_${glasses}`);
  const accessory = value(look, "acessorio", "nenhum");
  if (ACCESSORIES.some((o) => o.key === accessory) && accessory !== "nenhum") models.push(`PILOTO_acc_${accessory}`);
  if (value(look, "aparelho", "nao") === "sim") models.push("PILOTO_hearing");
  if (value(look, "cadeira", "nao") === "sim") models.push("PILOTO_chair");
  return models;
}

/** Cores de pele, roupa e cabelo; "escolher depois" vira o papel creme do retrato do menu. */
export function pilotTints(look: PilotLookChoice): PilotTints {
  const hairKey = value(look, "cor_cabelo", UNSELECTED);
  return {
    skin: colorOf(SKIN_CHOICES, value(look, "pele", UNSELECTED), [245, 233, 210]),
    shirt: colorOf(SHIRT_COLORS, value(look, "roupa", "papel"), [239, 226, 194]),
    hair: hairKey === UNSELECTED ? DEFAULT_HAIR : colorOf(HAIR_COLOR_CHOICES, hairKey, DEFAULT_HAIR),
  };
}

/** Cor da parte (pelo nome do nó do GLB) ou null se ela mantém as cores do modelo. */
export function tintForPart(part: string, tints: PilotTints): Color | null {
  if (part === "skin") return tints.skin;
  if (part === "shirt") return tints.shirt;
  if (part.startsWith("hair_") || part === "hijab") return tints.hair;
  return null;
}

/** Chave estável para detectar mudança no visual do piloto. */
export function pilotKey(look: PilotLookChoice): string {
  const tints = pilotTints(look);
  return [...pilotModels(look), tints.skin.join(), tints.shirt.join(), tints.hair.join()].join("|");
}
