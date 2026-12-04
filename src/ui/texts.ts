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
  decolar: "Decolar",
  continuar: "Continuar",
  pausado: "Pausado",
  encerrar: "Encerrar voo",
  voarDeNovo: "Voar de novo",
  vila: "Voltar à vila",
  combo: "Combo",
  vidas: "Vidas",
  pontos: "Pontos",
  pausa: "Pausa",
  recursos: "Recursos para a vila",
} as const;

/** Abertura ilustrada (quatro páginas, cinco legendas: a última entra no lançamento). */
export const INTRO_CAPTIONS = [
  "Uma cidade colorida, com fumaça e poluição.",
  "Uma criança encontra um jornal esquecido na rua.",
  "Ela dobra o papel e cria um avião.",
  "Ela lança o avião ao céu.",
  "Cada voo transforma a cidade.",
] as const;
export const FOLD_STEPS = ["Dobra ao meio...", "Dobra as pontas...", "Dobra as asas...", "Pronto: um avião!"] as const;

export const CONSENT_TITLE = "Aviso ao supervisor e aos responsáveis";
export const CONSENT_LINES = [
  "O Dobramundo deve ser usado sob a supervisão de um adulto (Pereira et al., 2023).",
  "Use em área livre, sem obstáculos ao redor da criança.",
  "O vídeo da câmera é processado no próprio computador e nunca é gravado.",
  "O uso depende do consentimento dos responsáveis pela criança.",
  "Base legal: arts. 11 e 14 da Lei nº 13.709/2018 (LGPD).",
  "Se o jogador sair da área da câmera, o jogo pausa automaticamente.",
  "O supervisor pode pausar a qualquer momento com a tecla P ou Esc.",
  "Volume, silêncio e alto contraste ficam em Opções.",
] as const;

/** Curiosidade do bioma mostrada no resultado (uma por voo, em rodízio). */
export const BIOME_FACTS: Readonly<Record<string, readonly string[]>> = {
  amazonia: [
    "A Amazônia é a maior floresta tropical do mundo.",
    "Em Manaus, os rios Negro e Solimões formam o encontro das águas: correm lado a lado por um bom trecho.",
    "O Teatro Amazonas, em Manaus, foi inaugurado em 1896.",
    "A samaúma é uma das maiores árvores da floresta e tem raízes grandes que ajudam a firmar o tronco.",
    "O açaí é um fruto roxo da Amazônia, muito usado em polpas e sucos.",
    "Os rios voadores levam umidade pelo ar e ajudam a trazer chuva para outras regiões.",
  ],
  caatinga: [
    "A Caatinga é um bioma exclusivamente brasileiro.",
    "O mandacaru é um cacto que guarda água no caule e ajuda a enfrentar a seca.",
    "O Rio São Francisco, o 'Velho Chico', corta a região e liga Petrolina (PE) a Juazeiro (BA) por uma ponte.",
    "Na região, a fruticultura irrigada produz uvas e mangas, muitas delas vendidas para outros países.",
    "Sol forte e vento favorecem a energia solar e a eólica no Nordeste.",
    "As cisternas de placas guardam água da chuva para usar na época seca.",
  ],
};

/** Dicas de apoio (rodapé da vila). */
export const TIPS = [
  "Colete os resíduos coloridos e desvie dos obstáculos.",
  "Quando o tempo ficar lento, siga a seta com um movimento só.",
  "Os obstáculos podem ser evitados por cima, por baixo ou ao lado.",
  "Escudo, ímã e reparo ajudam você no voo. Pegue-os quando puder.",
  "Peças do avião ajudam a conquistar as três estrelas da fase.",
  "Na vila, troque recursos por melhorias para a cidade e para o avião.",
  "Quer uma pausa? Saia da área da câmera ou peça ao supervisor.",
  "Se a visão ajudar, ative o alto contraste nas opções.",
  "Ajuste o volume ou desligue o som nas opções, se preferir.",
] as const;
