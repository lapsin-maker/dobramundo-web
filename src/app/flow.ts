/** Fluxo entre telas (lógica pura). Porte de first_scene em core.py, adaptado ao navegador. */

import type { Profile } from "../save/profile";

/** Telas de menu (fora do voo). "inicio" é a capa. */
export type MenuScreen =
  | "inicio"
  | "perfis"
  | "aviso"
  | "piloto"
  | "abertura"
  | "vila"
  | "mapa"
  | "hangar"
  | "opcoes"
  | "preparacao"
  | "treino_mira";

/**
 * Primeira tela depois de abrir um piloto: aviso ao supervisor (só na primeira vez), montar o piloto (idem),
 * abertura pulável (idem) e, por fim, a vila.
 */
export function nextEntryScreen(
  profile: Pick<Profile, "consentimento" | "pilotoMontado" | "aberturaVista">,
): MenuScreen {
  if (!profile.consentimento) return "aviso";
  if (!profile.pilotoMontado) return "piloto";
  if (!profile.aberturaVista) return "abertura";
  return "vila";
}
