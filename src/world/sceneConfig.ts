/**
 * O que a cena precisa saber de fora para desenhar: bioma, avião e piloto do perfil e as opções
 * de acessibilidade. Só dados (sem DOM e sem perfil), para o jogo montar e a cena consumir.
 */

import type { Biome } from "../content";

export interface PlaneLook {
  /** Dobradura (dart, glider...), cor e padrão do papel, como no hangar. */
  model: string;
  color: string;
  pattern: string;
}

export interface AccessibilityLook {
  altoContraste: boolean;
  /** Escala do contraste, 1,0 a 1,6. */
  escalaContraste: number;
  reduzirMovimento: boolean;
  /** Desligado: sem clarão nem piscar na batida. */
  efeitosFortes: boolean;
}

export interface SceneConfig {
  biome: Biome;
  plane: PlaneLook;
  /** Escolhas do piloto (pele, cabelo, cor_cabelo, roupa, oculos, acessorio, aparelho, cadeira...). */
  pilot: Readonly<Record<string, string>>;
  accessibility: AccessibilityLook;
}

export const DEFAULT_PLANE_LOOK: PlaneLook = { model: "dart", color: "original", pattern: "liso" };

export const DEFAULT_ACCESSIBILITY: AccessibilityLook = {
  altoContraste: false,
  escalaContraste: 1.3,
  reduzirMovimento: false,
  efeitosFortes: true,
};

/** Qualidade da cena: alta (acabamento a lápis e papel), média (sem pós-processamento) e baixa (sem margens nem nuvens). */
export type SceneQuality = "alta" | "media" | "baixa";
