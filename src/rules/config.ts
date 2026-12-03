/**
 * Constantes do motor: tela, projeção, voo, neblina, chão e paralaxe.
 *
 * Unidades de mundo: x lateral (0 = centro da pista), y altura, z profundidade
 * (o avião fica em PLAYER_Z). Cerca de 28 unidades equivalem a 1 metro.
 * Conteúdo (biomas, aviões, resíduos, preços) fica em src/content/.
 */

// ------------------------------------------------------------------ tela
export const WIDTH = 1100;
export const HEIGHT = 650;
export const FPS = 60;
export const MAX_DT = 0.05;
export const DT_SMOOTHING = 0.25; // suavização do passo de tempo (menos tremor no movimento)

// ------------------------------------------------------------- projeção
export const HORIZON_Y = 215;
export const FOV = 360.0;
export const CAMERA_HEIGHT = 155.0; // altura da câmera usada em project()
export const NEAR_CLIP_Z = 60.0; // sprites mais perto que isso não são desenhados
export const CAMERA_FOLLOW = 0.35; // fração do deslocamento lateral do avião que a câmera acompanha

// ---------------------------------------------------------------- pista
export const PLAYER_Z = 190.0;
export const ROAD_WIDTH = 760.0;
export const LANE_WIDTH = 220.0;
export const SEGMENT_LENGTH = 100.0;
export const TRACK_LENGTH = 2500.0; // profundidade da pista mantida à frente do avião

// ------------------------------------------------------------------ voo
export const BASE_SPEED = 340.0; // Difícil; o Normal voa à metade
export const RESTORATION_SPEED_GAIN = 0.3; // velocidade extra por ponto de transformação
export const DIFFICULTY_SPEED_GAIN = 30.0; // velocidade extra ao fim da rampa de dificuldade
export const DIFFICULTY_RAMP_S = 240.0; // segundos até a dificuldade máxima
export const MAX_LATERAL_SPEED = 620.0; // unidades/s para os lados
export const MAX_VERTICAL_SPEED = 420.0; // unidades/s para cima/baixo
export const FLIGHT_RESPONSE = 9.0; // quão rápido o avião responde aos comandos
// Controle por posição (corpo): a postura indica o ponto da pista onde o avião deve
// ficar e ele vai até lá suavemente. Parado, o avião fica parado.
export const POSITION_RESPONSE = 5.0; // 1/s: aproximação exponencial ao ponto pedido
export const MIN_ALTITUDE = 22.0;
export const MAX_ALTITUDE = 155.0; // acima disso o avião ficaria sob o HUD
export const REST_ALTITUDE = (MIN_ALTITUDE + MAX_ALTITUDE) / 2; // altura com o corpo na postura calibrada
export const START_ALTITUDE = 60.0;
export const MAX_PLAYER_X = LANE_WIDTH; // mantém o avião inteiro na tela
export const MAX_ROLL_DEG = 26.0;
export const PAPER_FLUTTER_DEG = 1.6; // tremular do papel no voo reto
export const PITCH_STRETCH = 0.12; // quanto o avião "mostra a barriga" ao subir (fração da altura)
export const PLANE_WIDTH = 130.0; // envergadura visual/colisão (mundo)
export const PLANE_HEIGHT = 34.0;
export const MAX_LIVES = 3;
export const INVULNERABLE_S = 1.25;
// Assistência opcional: ajuste fixo desde a decolagem (não muda velocidade nem rota).
export const ASSISTED_MAX_LIVES = 5;
export const ASSISTED_INVULNERABLE_S = 2.0;
// Durações selecionáveis na preparação. Zero mantém o voo livre histórico.
export const SESSION_LIMITS_S = [0, 120, 180, 240] as const;
export const COMMUNITY_CHALLENGE_SEEDS = [20261025, 41721, 90817, 203011] as const;
export const HIT_FLASH_S = 0.28;
export const HIT_SHAKE_S = 0.35; // tremor curto da tela na colisão (opção "efeitos fortes")

// ------------------------------------------------------- momento de foco
// Perto de uma batida, o mundo desacelera e uma seta pede um movimento. Tempos em
// segundos reais, salvo indicação.
export const FOCUS_WINDOW_S: Readonly<Record<string, number>> = { normal: 1.8, dificil: 1.2 }; // tempo para fazer o movimento
export const FOCUS_SLOW = 0.12; // velocidade do mundo enquanto a seta espera
export const FOCUS_GUIDE_S = 0.45; // desvio guiado depois do acerto
export const FOCUS_GUIDE_SLOW = 0.45; // velocidade do mundo durante o desvio guiado
export const FOCUS_GUIDE_HOLD_S = 1.2; // o avião fica no ponto seguro até o obstáculo passar (no máximo isto)
export const FOCUS_IMPACT_S = [0.3, 0.75] as const; // segundos de mundo até a batida que abrem o momento
export const FOCUS_COOLDOWN_S = 9.0; // intervalo mínimo entre dois momentos
export const FOCUS_FIRST_S = 5.0; // o primeiro só depois disto
export const FOCUS_STEP = 0.3; // movimento novo do comando (escala -1..1) que vale como resposta
export const FOCUS_CAPTION_S = 0.8; // "Boa!" ou "Quase!"
export const FOCUS_MARGIN = 16.0; // folga do ponto seguro em relação ao obstáculo
export const FOCUS_POINTS = 50;

// ---------------------------------------------------- abertura didática
// Começo de fase que apresenta uma coisa por vez: só resíduos, depois um obstáculo
// de cada tipo, sozinho e com legenda. Tempos em segundos de voo à velocidade inicial.
export const INTRO_FIRST_WASTE_S = 3.5;
export const INTRO_LESSONS = [
  ["low", 9.0],
  ["gate", 14.0],
  ["tower", 19.0],
] as const;
export const INTRO_END_S = 22.0; // a partir daqui, o sorteio normal
export const LESSON_LEAD_S = 2.2; // a legenda aparece este tempo antes de o objeto chegar

// ------------------------------------------------- medida de movimento
export const ACTIVE_COMMAND_SPEED = 0.25; // comando (escala -1..1) por segundo que conta como "em movimento"
export const HISTORY_LIMIT = 60; // voos guardados no histórico do perfil

// ------------------------------------------------- transformação da cidade
export const ERA_SPAN = 100.0 / 3.0; // três estágios do mesmo tamanho (33,3% e 66,7%)
export const START_RESTORATION = 5.0;
// Recuperação ambiental contínua durante voo ativo; coletas aceleram o mesmo progresso.
export const ACTIVE_RECOVERY_PER_S = 1.0;
// Transformação visual global; a rampa de velocidade usa o ganho local de baixo.
export const RESTORATION_PER_TRASH = 1.5; // Difícil
export const DIFFICULT_SPEED_RESTORATION_PER_TRASH = 0.115;
export const RESTORATION_COMBO_BONUS = 0.013; // com combo >= COMBO_BONUS_FROM
export const REPAIR_RESTORATION = 2.0; // reparo com vidas cheias
export const NORMAL_TRASH_EVERY = 4; // Normal: 1 resíduo a cada 4 do Difícil
export const NORMAL_TRASH_POINTS = 65; // pontos fixos por resíduo no Normal
export const NORMAL_SPEED_FACTOR = 0.5; // Normal: metade da velocidade-base
// Bônus visual; o ganho do perfil por coleta fica desacoplado da rampa de velocidade.
export const NORMAL_RESTORATION_PER_TRASH = 4.5;
export const NORMAL_SPEED_RESTORATION_PER_TRASH = 1.18;
export const HARD_TRASH_POINTS = 15; // Difícil: 15 x combo por resíduo
export const COMBO_WINDOW_S = 2.2;
export const COMBO_STEP = 4; // a cada 4 coletas seguidas o combo sobe
export const MAX_COMBO = 8;
export const COMBO_BONUS_FROM = 4; // combo a partir do qual cada coleta rende transformação extra
export const SHIELD_S = 6.0;
export const MAGNET_S = 7.0;
export const MAGNET_REACH_Z = 45.0; // o ímã puxa resíduos a esta distância à frente/atrás do avião
export const MAGNET_REACH_LANES = 1.1; // ... até a faixa vizinha
export const MAGNET_REACH_Y = 110.0; // ... e nesta diferença de altura
export const TRASH_HEIGHTS = [32.0, 88.0, 140.0] as const; // rasante, meia altura, alto

// Transição de cenário: o desenho segue a transformação aos poucos (constante de tempo).
export const VISUAL_RESTORATION_TIME = 2.8;
export const GRASS_START_RESTORATION = ERA_SPAN; // início do estágio 2: chão verde e flora
export const GREEN_SWEEP_RESTORATION = 30.0; // parcela verde sobe de 0 a 100% ao longo disto
export const GREEN_CONVERT_Z = 1800.0; // trechos novos chegam transformados a partir daqui
export const GREEN_GROW_DISTANCE = 1000.0; // a peça antiga afunda e a nova cresce nesta distância
export const SOLAR_START_RESTORATION = 2 * ERA_SPAN; // início do estágio 3 (cidade solarpunk)
export const SOLAR_SWEEP_RESTORATION = 10.0;
export const SOLAR_GROW_DISTANCE = 900.0;
export const ROAD_PURIFY_BAND = 300.0; // a pista passa de suja a limpa nesta profundidade

// -------------------------------------------------------------- neblina
export const FOG_START = 900.0;
export const FOG_END = 2450.0;
export const FOG_LEVELS = 10;

// ----------------------------------------------------------- paralaxe
export const SKY_SHIFT_PX = 0.08;
export const SKY_DRIFT_PX = 0.004;
export const CLOUD_SHIFT_PX = 0.15;
export const FAR_SHIFT_PX = 0.25;
export const FAR_DRIFT_PX = 0.03;
export const FAR_BACK_RATIO = 0.55;
export const SKYLINE_HAZE: Readonly<Record<string, number>> = { back: 0.72, front: 0.5, green: 0.45 };
export const MID_PARALLAX = 0.5;
export const MARGIN_PARALLAX = 0.8;
export const MARGIN_X = 480.0; // fileira da borda (distância lateral do centro)
export const MID_ROW_X = 690.0; // fileira de fundo
export const MARGIN_MAX_Z = 1800.0; // a borda some na neblina além disso
export const RESTORED_EVERY = 6; // estágio 2: 1 trecho a cada 6 mostra um prédio restaurado
export const RESTORED_REMAINDER = 3;
export const LANDMARK_EVERY = 9; // estágio 3: marco da cidade em 1 trecho a cada 9

// --------------------------------------------------------------- chão
export const GROUND_ROW_GROUP = 1.06; // linhas de escala parecida compartilham a mesma textura
export const GROUND_STRIP_MIN = 560; // largura mínima (px) das faixas de textura guardadas
export const GROUND_TILES: Readonly<Record<string, readonly [number, number]>> = {
  grass: [240.0, 120.0],
  concrete: [400.0, 200.0],
  meadow: [240.0, 120.0],
  paver_road: [190.0, 190.0],
  dry_soil: [260.0, 130.0],
  agreste: [240.0, 120.0],
};
export const CONCRETE_JOINTS_X = [560.0, 860.0, 1200.0] as const; // juntas paralelas à pista
export const CONCRETE_JOINT_COLOR = [46, 42, 38] as const;
export const GRASS_FALLBACK = [
  [74, 140, 52],
  [64, 128, 46],
] as const;

// ----------------------------------------------------------------- céu
export const POLLUTION_CLEAR_START = 15.0;
export const POLLUTION_CLEAR_END = 45.0;
export const SKY_PANORAMA_SCALE = 1.4;
export const SKYLINE_HEIGHT = 160;
export const SKYLINE_CHUNK = 220;
export const SKYLINE_BUDGET_MS = 1.5;
export const SKYLINE_FADE_S = 0.6;
export const CLOUD_TILE = 1900;
export const FAR_TILE = 2 * 1100;
export const FAR_STEP = 8;
export const FAR_PROFILE: readonly number[] = Array.from(
  { length: Math.floor(FAR_TILE / FAR_STEP) },
  (_, i) =>
    26 +
    14 * Math.abs(Math.sin((2 * Math.PI * 3 * (i * FAR_STEP)) / FAR_TILE)) +
    10 * Math.sin((2 * Math.PI * 7 * (i * FAR_STEP)) / FAR_TILE + 1.1) +
    6 * Math.sin((2 * Math.PI * 13 * (i * FAR_STEP)) / FAR_TILE + 0.4),
);
export const DECOR_CYCLE = WIDTH + 700;
export const BIRDS = 7;

// ------------------------------------------------------------- caches
export const SPRITE_CACHE_LIMIT = 1400;
export const PATTERN_TEXTURE_SIZE = 256;
export const PATTERN_CACHE_LIMIT = 4;

// ------------------------------------------------------------ efeitos
export const FINAL_HALO_SCALE = 2.1;
export const FINAL_ALERT_DEPTH = [24.0, 96.0] as const;
export const MANEUVER_MIN_THICKNESS = 0.28;
export const MANEUVER_TOP_MARGIN = 70;
