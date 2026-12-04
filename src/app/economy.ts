/**
 * Compras e escolhas da vila e do hangar (lógica pura, sem DOM). Porte de scenes/upgrades.py e hangar.py.
 *
 * As funções alteram o perfil no lugar e devolvem o resultado; quem chama salva e mostra o aviso. Nenhuma
 * compra se repete: gastar duas vezes a mesma obra, peça ou padrão não custa nada na segunda.
 */

import {
  FREE_PATTERNS,
  MAX_PART_LEVEL,
  PART_BY_KEY,
  PATTERN_PRICES,
  PLANE_COLOR_KEYS,
  PLANE_KEYS,
  PLANE_PATTERN_KEYS,
  VILLAGE_BY_KEY,
  canAfford,
  missing,
  patternLabel,
} from "../content";
import type { Cost } from "../content";
import { normalizeProfile, ownedPatterns, planePattern } from "../save/profile";
import type { Profile } from "../save/profile";
import { ensureVillageRequests } from "./village";

export type BuyResult =
  | { ok: true }
  | { ok: false; reason: "desconhecido" | "ja_tem" | "nivel_maximo" }
  | { ok: false; reason: "faltam_recursos"; missing: Record<string, number> }
  | { ok: false; reason: "faltam_pontos"; missingPoints: number };

/** Aplica a limpeza do perfil no próprio objeto (a ordem das obras e dos padrões comprados volta ao normal). */
export function normalizeInPlace(profile: Profile): void {
  Object.assign(profile, normalizeProfile(profile));
}

/** Desconta o custo da carteira de recursos; false (sem descontar nada) se faltar material. */
export function pay(wallet: Record<string, number>, cost: Cost): boolean {
  if (!canAfford(wallet, cost)) return false;
  for (const [key, amount] of Object.entries(cost)) wallet[key] = (wallet[key] ?? 0) - amount;
  return true;
}

/** Constrói uma melhoria da vila: paga uma vez e conclui o pedido do morador. */
export function buyVillageUpgrade(profile: Profile, key: string): BuyResult {
  const upgrade = VILLAGE_BY_KEY[key];
  if (upgrade === undefined) return { ok: false, reason: "desconhecido" };
  if (profile.vila.includes(key)) return { ok: false, reason: "ja_tem" };
  if (!canAfford(profile.recursos, upgrade.cost)) {
    return { ok: false, reason: "faltam_recursos", missing: missing(profile.recursos, upgrade.cost) };
  }
  pay(profile.recursos, upgrade.cost);
  profile.vila.push(key);
  ensureVillageRequests(profile);
  profile.pedidosVila[key] = "concluida";
  normalizeInPlace(profile);
  return { ok: true };
}

/** Custo do próximo nível da peça, ou null no nível máximo. */
export function partCost(profile: Pick<Profile, "pecas">, key: string): Cost | null {
  const part = PART_BY_KEY[key];
  if (part === undefined) return null;
  const level = profile.pecas[key] ?? 0;
  return part.levelCosts[level] ?? null;
}

/** Instala o próximo nível de uma peça do avião. */
export function buyPart(profile: Profile, key: string): BuyResult {
  if (PART_BY_KEY[key] === undefined) return { ok: false, reason: "desconhecido" };
  const level = profile.pecas[key] ?? 0;
  if (level >= MAX_PART_LEVEL) return { ok: false, reason: "nivel_maximo" };
  const cost = partCost(profile, key);
  if (cost === null) return { ok: false, reason: "nivel_maximo" };
  if (!canAfford(profile.recursos, cost)) {
    return { ok: false, reason: "faltam_recursos", missing: missing(profile.recursos, cost) };
  }
  pay(profile.recursos, cost);
  profile.pecas[key] = level + 1;
  return { ok: true };
}

/** Escolhe o modelo de avião. */
export function choosePlane(profile: Profile, key: string): boolean {
  if (!PLANE_KEYS.includes(key)) return false;
  profile.aviao = key;
  return true;
}

/** Escolhe a cor do avião atual; a cor volta o padrão para "liso", como no Python. */
export function chooseColor(profile: Profile, key: string): boolean {
  if (!PLANE_COLOR_KEYS.includes(key)) return false;
  profile.cores[profile.aviao] = key;
  profile.padroes[profile.aviao] = "liso";
  return true;
}

export interface PatternChoice {
  result: BuyResult;
  /** true se esta chamada comprou o padrão (e tocou o som de compra). */
  bought: boolean;
}

/** Aplica um padrão ao avião atual, comprando-o com pontos se ainda não for do piloto. */
export function choosePattern(profile: Profile, key: string): PatternChoice {
  if (!PLANE_PATTERN_KEYS.includes(key)) return { result: { ok: false, reason: "desconhecido" }, bought: false };
  let bought = false;
  if (!ownedPatterns(profile).has(key) && !FREE_PATTERNS.has(key)) {
    const price = PATTERN_PRICES[key] ?? 0;
    if (profile.pontos < price) {
      return { result: { ok: false, reason: "faltam_pontos", missingPoints: price - profile.pontos }, bought: false };
    }
    profile.pontos -= price;
    profile.padroesComprados.push(key);
    bought = true;
  }
  profile.padroes[profile.aviao] = key;
  normalizeInPlace(profile);
  return { result: { ok: true }, bought };
}

/** O piloto já tem (ou ganhou de graça) este padrão? */
export function patternOwned(profile: Profile, key: string): boolean {
  return FREE_PATTERNS.has(key) || ownedPatterns(profile).has(key);
}

/** Preço em pontos, ou 0 se gratuito ou já comprado. */
export function patternPrice(profile: Profile, key: string): number {
  return patternOwned(profile, key) ? 0 : (PATTERN_PRICES[key] ?? 0);
}

/** Texto do aviso para um resultado de compra que não deu certo. */
export function failureMessage(
  result: BuyResult,
  context: { patternKey?: string; wasteNames?: Readonly<Record<string, string>> } = {},
): string {
  if (result.ok) return "";
  switch (result.reason) {
    case "faltam_recursos":
      return "Faltam recursos. Faça outro voo para coletar mais.";
    case "faltam_pontos":
      return `Faltam ${result.missingPoints.toLocaleString("pt-BR")} pontos para ${patternLabel(context.patternKey ?? "")}.`;
    case "nivel_maximo":
      return "Essa peça já está no nível máximo.";
    case "ja_tem":
      return "Essa obra já está pronta.";
    case "desconhecido":
      return "Não encontrei esse item.";
  }
}

/** Padrão atual do avião escolhido (atalho para o hangar). */
export function currentPattern(profile: Profile): string {
  return planePattern(profile, profile.aviao);
}
