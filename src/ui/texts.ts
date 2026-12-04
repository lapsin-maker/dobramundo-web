/** Textos do voo, portados de dobramundo/content/texts.py. */

export const STAGE_NAMES = ["Cidade industrial", "Despertar ecológico", "Cidade solarpunk"] as const;

export const STAGE_MESSAGES = [
  "Voar ajuda a recuperar. Coletar acelera e traz recursos.",
  "A natureza volta a aparecer entre os prédios.",
  "Energia limpa e natureza integradas à vida da cidade.",
] as const;

/** Abertura didática: legenda de cada coisa apresentada sozinha no começo da fase. */
export const LESSONS: Readonly<Record<string, readonly [string, string]>> = {
  waste: ["Pegue os resíduos!", "Cada um ajuda a transformar a cidade."],
  low: ["Passe por cima!", "Suba o avião para passar sobre o obstáculo."],
  gate: ["Passe por baixo!", "Desça o avião para passar sob a passagem."],
  tower: ["Desvie para o lado!", "Vá para a esquerda ou para a direita."],
};

/** Momento de foco: a seta pede um movimento enquanto o tempo anda devagar. */
export const FOCUS_PROMPTS: Readonly<Record<string, string>> = {
  up: "SUBA!",
  down: "DESÇA!",
  left: "PARA A ESQUERDA!",
  right: "PARA A DIREITA!",
};
export const FOCUS_SUCCESS = "Boa!";
export const FOCUS_MISS = "Quase!";

export const UI = {
  decolar: "Voar em Manaus",
  continuar: "Continuar",
  pausado: "Pausado",
  encerrar: "Encerrar voo",
  voarDeNovo: "Voar de novo",
  inicio: "Início",
  combo: "Combo",
  vidas: "Vidas",
  pontos: "Pontos",
  pausa: "Pausa",
  recursos: "Recursos para a vila",
} as const;
