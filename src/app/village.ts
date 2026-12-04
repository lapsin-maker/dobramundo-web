/** Vila-base (lógica pura): progresso, pedidos dos moradores e próxima obra. Porte de scenes/village.py e result.py. */

import { VILLAGE_KEYS, VILLAGE_UPGRADES, canAfford, missing } from "../content";
import type { Cost, VillageUpgrade } from "../content";
import type { Profile } from "../save/profile";

/** Pedido de cada morador, em fala curta e sem leitura difícil. */
export const VILLAGE_REQUESTS: Readonly<Record<string, string>> = {
  ponto_troca: "Podemos separar os materiais?",
  horta: "Vamos plantar nosso lanche!",
  paineis: "Queremos luz do sol em casa!",
  compostor: "A terra pode ganhar adubo?",
  cisterna: "Guarde água para os dias secos.",
  bicicletario: "Vamos pedalar pela vila!",
  telhado_verde: "Uma sombra de folhas ajudaria.",
  turbina: "O vento pode acender a vila!",
};

/** Posição de cada obra no desenho da vila: x, base y e altura (tela lógica de 1100x650). */
export const VILLAGE_SLOTS: Readonly<Record<string, readonly [number, number, number]>> = {
  paineis: [680, 500, 90],
  turbina: [1040, 430, 90],
  telhado_verde: [100, 430, 90],
  horta: [450, 520, 72],
  compostor: [330, 500, 72],
  ponto_troca: [210, 470, 85],
  cisterna: [800, 500, 90],
  bicicletario: [920, 470, 68],
};

/** Fração das obras prontas (0 a 1). */
export function villageProgress(profile: Pick<Profile, "vila">): number {
  return profile.vila.length / VILLAGE_UPGRADES.length;
}

/**
 * Mantém um pedido simples por obra no perfil, sem mexer na economia: obra pronta = "concluida", as demais
 * "solicitada". Devolve true se mudou algo.
 */
export function ensureVillageRequests(profile: Profile): boolean {
  const raw = profile.pedidosVila;
  const requests: Record<string, string> = {};
  let changed = false;
  for (const [key, value] of Object.entries(raw)) {
    if (VILLAGE_KEYS.includes(key)) requests[key] = value;
    else changed = true;
  }
  const owned = new Set(profile.vila);
  for (const upgrade of VILLAGE_UPGRADES) {
    const current = requests[upgrade.key];
    if (current !== "solicitada" && current !== "concluida") {
      requests[upgrade.key] = owned.has(upgrade.key) ? "concluida" : "solicitada";
      changed = true;
    } else if (owned.has(upgrade.key) && current !== "concluida") {
      requests[upgrade.key] = "concluida";
      changed = true;
    }
  }
  if (changed) profile.pedidosVila = requests;
  return changed;
}

/** Primeira obra que ainda falta, na ordem da tabela. */
export function nextBuild(profile: Pick<Profile, "vila">): VillageUpgrade | null {
  return VILLAGE_UPGRADES.find((u) => !profile.vila.includes(u.key)) ?? null;
}

export interface NextBuildHint {
  upgrade: VillageUpgrade;
  /** "pronta": dá para construir agora; "faltam": falta material. */
  state: "pronta" | "faltam";
  missing: Record<string, number>;
  label: string;
}

/** Chamada do resultado: "Construir na vila" quando há material, "Ver próxima obra" quando falta. */
export function nextBuildHint(profile: Pick<Profile, "vila" | "recursos">): NextBuildHint | null {
  const upgrade = nextBuild(profile);
  if (upgrade === null) return null;
  const lacking = missing(profile.recursos, upgrade.cost);
  const ready = canAfford(profile.recursos, upgrade.cost);
  return {
    upgrade,
    state: ready ? "pronta" : "faltam",
    missing: lacking,
    label: ready ? "Construir na vila" : "Ver próxima obra",
  };
}

/** Texto curto do que falta ("2 de papel, 1 de vidro"), ou "" se nada. */
export function missingText(lacking: Readonly<Cost>, names: Readonly<Record<string, string>>): string {
  return Object.entries(lacking)
    .map(([key, amount]) => `${amount} de ${(names[key] ?? key).toLowerCase()}`)
    .join(", ");
}
