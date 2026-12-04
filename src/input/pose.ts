/**
 * Controle corporal por qualquer segmento, a partir dos 33 pontos do corpo (MediaPipe Pose).
 *
 * Porte fiel de dobramundo/input/pose.py. O segmento escolhido (pés, tronco em pé ou sentado, uma das
 * mãos ou cabeça) vira um ponto; depois da calibração da postura neutra (cerca de 2 s parado), o
 * deslocamento em relação a ela vira dois eixos de -1 a 1, que movem o avião e o cursor dos menus.
 *
 * Este módulo não usa DOM, câmera nem bibliotecas de visão computacional.
 */

/** Ponto normalizado (0..1 na imagem). */
export type Point = [number, number];

/** Landmark no formato do MediaPipe: x, y, z normalizados e visibilidade (0..1). */
export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export const MIN_VISIBILITY = 0.5;
export const HEAD_MIN_VISIBILITY = 0.35;
export const MAX_READING_AGE_S = 0.35;

/** Comando de voo: velocidade (ix, iy) ou alvo de posição (-1..1 nos dois eixos). */
export type FlightCommand = [number, number, [number, number] | null];

/** Uma leitura da fonte de pontos (webcam ou sintética). */
export interface PoseReading {
  /** Número da leitura; 0 = ainda não houve nenhuma. */
  seq: number;
  /** Os 33 pontos, ou null quando não há pessoa na imagem. */
  landmarks: readonly Landmark[] | null;
  /** Instante da captura em segundos (relógio monotônico), ou null se a fonte não informa. */
  capturedAt: number | null;
}

/** O que o BodyControl precisa de uma fonte de pontos. */
export interface PoseSource {
  /** Mensagem de erro da câmera (permissão, falta de câmera...), ou null. */
  readonly error: string | null;
  snapshot(): PoseReading;
}

export interface Segment {
  key: string;
  label: string;
  /** Índices do MediaPipe Pose usados no ponto (média dos visíveis). */
  landmarks: readonly number[];
  minPoints: number;
  /** Deslocamento (fração da imagem) que vale o eixo máximo. */
  rangeX: number;
  rangeY: number;
  /** Tremor abaixo disso é ignorado. */
  dead: number;
  /** Instrução de calibração. */
  hint: string;
}

export const SEGMENTS: Readonly<Record<string, Segment>> = {
  pes: {
    key: "pes",
    label: "Pés",
    landmarks: [27, 28, 29, 30, 31, 32],
    minPoints: 2,
    rangeX: 0.12,
    rangeY: 0.07,
    dead: 0.015,
    hint: "Fique em pé, parado no centro da área",
  },
  tronco_pe: {
    key: "tronco_pe",
    label: "Tronco (em pé)",
    landmarks: [11, 12, 23, 24],
    minPoints: 2,
    rangeX: 0.06,
    rangeY: 0.05,
    dead: 0.012,
    hint: "Fique em pé, de frente para a câmera",
  },
  tronco_sentado: {
    key: "tronco_sentado",
    label: "Tronco (sentado)",
    landmarks: [11, 12],
    minPoints: 2,
    rangeX: 0.05,
    rangeY: 0.035,
    dead: 0.01,
    hint: "Sente-se confortável, de frente para a câmera",
  },
  // mãos: centro da palma (punho, mínimo e indicador), mais estável que o punho sozinho
  mao_direita: {
    key: "mao_direita",
    label: "Mão direita",
    landmarks: [16, 18, 20],
    minPoints: 1,
    rangeX: 0.1,
    rangeY: 0.08,
    dead: 0.015,
    hint: "Deixe a mão direita parada, numa posição confortável",
  },
  mao_esquerda: {
    key: "mao_esquerda",
    label: "Mão esquerda",
    landmarks: [15, 17, 19],
    minPoints: 1,
    rangeX: 0.1,
    rangeY: 0.08,
    dead: 0.015,
    hint: "Deixe a mão esquerda parada, numa posição confortável",
  },
  cabeca: {
    key: "cabeca",
    label: "Cabeça",
    landmarks: [0, 7, 8],
    minPoints: 2,
    rangeX: 0.045,
    rangeY: 0.035,
    dead: 0.008,
    hint: "Olhe para a tela com a cabeça parada",
  },
};

/** Ordem em que os segmentos aparecem na capa. */
export const SEGMENT_ORDER = ["pes", "tronco_pe", "tronco_sentado", "mao_esquerda", "mao_direita", "cabeca"] as const;

export function segmentOf(key: string): Segment | null {
  return Object.hasOwn(SEGMENTS, key) ? (SEGMENTS[key] ?? null) : null;
}

function visibilityOf(landmark: Landmark): number {
  return landmark.visibility ?? 0;
}

/** Ponto do segmento (média dos pontos visíveis), ou null se não estiver visível. */
export function segmentPoint(landmarks: readonly Landmark[] | null, segment: Segment): Point | null {
  if (landmarks === null || landmarks.length === 0) return null;
  if (segment.key === "cabeca") {
    // O nariz é a âncora estável. Se ele some ao virar de lado, as orelhas ainda permitem estimar o
    // centro; BodyControl compensa a troca de âncora.
    const nose = landmarks[0];
    if (nose !== undefined && visibilityOf(nose) >= HEAD_MIN_VISIBILITY) return [nose.x, nose.y];
    const ears = [7, 8].flatMap((i) => {
      const ear = landmarks[i];
      return ear !== undefined && visibilityOf(ear) >= HEAD_MIN_VISIBILITY ? [ear] : [];
    });
    if (ears.length > 0) return [mean(ears.map((p) => p.x)), mean(ears.map((p) => p.y))];
    return null;
  }
  const visible = segment.landmarks.flatMap((i) => {
    const landmark = landmarks[i];
    return landmark !== undefined && visibilityOf(landmark) >= MIN_VISIBILITY ? [landmark] : [];
  });
  if (visible.length < segment.minPoints) return null;
  return [mean(visible.map((p) => p.x)), mean(visible.map((p) => p.y))];
}

function mean(values: readonly number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** Zona morta em torno do repouso e saturação em ±1 depois de `full`. */
export function shape(delta: number, dead: number, full: number): number {
  const size = Math.abs(delta);
  if (size <= dead) return 0;
  const value = Math.min(1, (size - dead) / Math.max(1e-6, full - dead));
  return delta > 0 ? value : -value;
}

export function median(values: readonly number[]): number {
  const ordered = [...values].sort((a, b) => a - b);
  const mid = Math.floor(ordered.length / 2);
  const upper = ordered[mid] ?? 0;
  return ordered.length % 2 === 1 ? upper : ((ordered[mid - 1] ?? 0) + upper) / 2;
}

export type Direction = "right" | "left" | "up" | "down";

/** Ponto do segmento -> eixos (ax: direita, ay: subir), com calibração do repouso. */
export class AxisMapper {
  /** Tempo parado e visível para definir o repouso. */
  static readonly CALIBRATION_SECONDS = 2.0;
  /** E pelo menos estas leituras (câmeras lentas levam mais tempo). */
  static readonly MIN_SAMPLES = 15;
  /** Intervalo suposto quando a leitura não informa o tempo. */
  static readonly DEFAULT_READING_S = 0.05;
  /** 0..1: quanto maior, mais rápido responde. */
  static readonly SMOOTHING = 0.35;
  /** Sem o ponto, os eixos voltam ao centro aos poucos. */
  static readonly LOST_DECAY = 0.85;
  /** Parado = metade do alcance do segmento (desvio mediano das leituras). */
  static readonly STILL_SHARE = 0.5;

  sensitivity: number;
  deadScale: number;
  /** Câmera vista de cima ou de cabeça para baixo: subir vira descer. */
  invertY: boolean;
  /** Imagem da câmera sem espelho: esquerda e direita trocadas. */
  invertX: boolean;
  /**
   * Controle por posição: sem o ponto, o comando fica onde estava (o avião mantém o rumo). No controle
   * por velocidade, volta ao centro aos poucos (o avião para).
   */
  holdWhenLost = false;

  samples: Point[] = [];
  sampledTime = 0;
  base: Point | null = null;
  ax = 0;
  ay = 0;
  extents: Record<Direction, number | null> = { right: null, left: null, up: null, down: null };
  extentSensitivities: Record<Direction, number> = { right: 1, left: 1, up: 1, down: 1 };

  constructor(
    readonly segment: Segment,
    sensitivity = 1,
    deadScale = 1,
    invertY = false,
    invertX = false,
  ) {
    this.sensitivity = sensitivity;
    this.deadScale = deadScale;
    this.invertY = invertY;
    this.invertX = invertX;
  }

  reset(): void {
    this.samples = [];
    this.sampledTime = 0;
    this.base = null;
    this.ax = 0;
    this.ay = 0;
    this.extents = { right: null, left: null, up: null, down: null };
    this.extentSensitivities = { right: 1, left: 1, up: 1, down: 1 };
  }

  /** Define o extremo confortável por direção, mantendo alcances assimétricos. */
  setComfortableExtent(direction: Direction, points: readonly Point[]): boolean {
    const base = this.base;
    if (base === null || points.length < 3) return false;
    const distance = (point: Point): number => {
      if (direction === "right") return point[0] - base[0];
      if (direction === "left") return base[0] - point[0];
      if (direction === "up") return base[1] - point[1];
      return point[1] - base[1];
    };
    const value = median(points.map(distance));
    if (value < 0.015) return false;
    this.extents[direction] = Math.max(this.segment.dead * 2, value);
    this.extentSensitivities[direction] = this.sensitivity;
    return true;
  }

  private extent(direction: Direction, nominal: number): number {
    const captured = this.extents[direction];
    if (captured === null) return nominal / this.sensitivity;
    return (captured * this.extentSensitivities[direction]) / this.sensitivity;
  }

  get calibrated(): boolean {
    return this.base !== null;
  }

  get progress(): number {
    if (this.calibrated) return 1;
    return Math.min(this.samples.length / AxisMapper.MIN_SAMPLES, this.sampledTime / AxisMapper.CALIBRATION_SECONDS, 1);
  }

  /** Uma leitura da câmera; `elapsed` = segundos desde a leitura anterior. */
  feed(point: Point | null, elapsed: number | null = null): void {
    const base = this.base;
    if (base === null) {
      if (point !== null) {
        this.samples.push(point);
        this.sampledTime += elapsed ?? AxisMapper.DEFAULT_READING_S;
        if (this.progress >= 1) this.settle();
      }
      return;
    }
    if (point === null) {
      if (this.holdWhenLost) return;
      this.ax *= AxisMapper.LOST_DECAY;
      this.ay *= AxisMapper.LOST_DECAY;
      return;
    }
    const seg = this.segment;
    const dead = seg.dead * this.deadScale;
    const dx = point[0] - base[0];
    const dy = base[1] - point[1];
    const right = this.extent("right", seg.rangeX);
    const left = this.extent("left", seg.rangeX);
    const up = this.extent("up", seg.rangeY);
    const down = this.extent("down", seg.rangeY);
    let targetX = shape(dx, dead, Math.max(dead * 2, dx >= 0 ? right : left));
    let targetY = shape(dy, dead, Math.max(dead * 2, dy >= 0 ? up : down));
    if (this.invertY) targetY = -targetY;
    if (this.invertX) targetX = -targetX;
    this.ax += (targetX - this.ax) * AxisMapper.SMOOTHING;
    this.ay += (targetY - this.ay) * AxisMapper.SMOOTHING;
  }

  /**
   * Fim da janela de calibração: aceita o repouso só se o segmento ficou parado.
   *
   * Mediana, para que uma leitura ruim não desloque o repouso; e o desvio mediano das leituras, para
   * que um segmento em movimento não vire o repouso (recomeça).
   */
  settle(): void {
    const base: Point = [median(this.samples.map((p) => p[0])), median(this.samples.map((p) => p[1]))];
    const spread = Math.max(
      median(this.samples.map((p) => Math.abs(p[0] - base[0]))),
      median(this.samples.map((p) => Math.abs(p[1] - base[1]))),
    );
    if (spread > AxisMapper.STILL_SHARE * Math.min(this.segment.rangeX, this.segment.rangeY)) {
      this.samples = [];
      this.sampledTime = 0;
      return;
    }
    this.base = base;
  }

  axes(): [number, number] {
    return this.calibrated ? [this.ax, this.ay] : [0, 0];
  }
}

/** Relógio monotônico em segundos. */
export type Clock = () => number;

export function monotonicNow(): number {
  return performance.now() / 1000;
}

/**
 * Liga a fonte dos pontos ao mapeador do segmento escolhido.
 *
 * Com `recenterAfter` (segundos), uma ausência longa apaga o repouso: quando o segmento volta e fica
 * parado, a calibração se refaz sozinha.
 */
export class BodyControl {
  readonly mapper: AxisMapper;
  recenterAfter: number | null = null;
  visible = false;
  /** Segundos sem ver o segmento (pausa automática). */
  missingTime = 0;
  /** Segundos seguidos vendo o segmento (retomada). */
  seenTime = 0;
  landmarks: readonly Landmark[] | null = null;
  /** Pontos válidos do segmento na última leitura e confiança média (diagnóstico). */
  validPointCount = 0;
  confidence = 0;
  readingAge = Number.POSITIVE_INFINITY;
  private seq = -1;
  private sinceReading = 0;
  private frames = 0;
  private headEarOffsets = new Map<number, Point>();

  constructor(
    readonly source: PoseSource,
    readonly segment: Segment,
    sensitivity = 1,
    deadScale = 1,
    invertY = false,
    invertX = false,
    private readonly now: Clock = monotonicNow,
  ) {
    this.mapper = new AxisMapper(segment, sensitivity, deadScale, invertY, invertX);
  }

  get error(): string | null {
    return this.source.error;
  }

  /** Já chegou alguma leitura. */
  get receiving(): boolean {
    return this.frames > 0;
  }

  get calibrated(): boolean {
    return this.mapper.calibrated;
  }

  get progress(): number {
    return this.mapper.progress;
  }

  recalibrate(): void {
    this.mapper.reset();
    this.headEarOffsets = new Map();
  }

  /** Consome a leitura nova da fonte, se houver (chamado a cada quadro). */
  poll(dt: number): void {
    this.sinceReading += dt;
    const reading = this.source.snapshot();
    const capturedAt = reading.capturedAt;
    if (capturedAt !== null) {
      // A idade usa relógio monotônico mesmo quando o seq não muda; o dt do laço é capado e pode
      // esconder um travamento ou pausa longa.
      this.readingAge = Math.max(0, this.now() - capturedAt);
    } else {
      this.readingAge += dt;
    }
    if (reading.seq !== 0 && reading.seq !== this.seq) {
      this.seq = reading.seq;
      this.frames += 1;
      const landmarks = reading.landmarks;
      this.landmarks = landmarks;
      const point = this.locate(landmarks);
      this.readingAge = capturedAt !== null ? Math.max(0, this.now() - capturedAt) : 0;
      const fresh = capturedAt === null || this.readingAge <= MAX_READING_AGE_S;
      this.visible = point !== null && fresh;
      const threshold = this.segment.key === "cabeca" ? HEAD_MIN_VISIBILITY : MIN_VISIBILITY;
      this.validPointCount = this.segment.landmarks.filter((i) => {
        const landmark = landmarks?.[i];
        return landmark !== undefined && visibilityOf(landmark) >= threshold;
      }).length;
      const confidences = this.segment.landmarks.flatMap((i) => {
        const landmark = landmarks?.[i];
        return landmark === undefined ? [] : [visibilityOf(landmark)];
      });
      this.confidence = confidences.length > 0 ? mean(confidences) : 0;
      this.mapper.feed(fresh ? point : null, this.sinceReading);
      this.sinceReading = 0;
    }
    if (this.readingAge > MAX_READING_AGE_S) this.visible = false;
    if (this.receiving) {
      if (this.visible) {
        this.seenTime += dt;
        this.missingTime = 0;
      } else {
        this.missingTime += dt;
        this.seenTime = 0;
        if (this.recenterAfter !== null && this.calibrated && this.missingTime >= this.recenterAfter) {
          this.recalibrate();
        }
      }
    }
  }

  locate(landmarks: readonly Landmark[] | null): Point | null {
    if (this.segment.key !== "cabeca" || landmarks === null || landmarks.length === 0) {
      return segmentPoint(landmarks, this.segment);
    }
    const nose = landmarks[0];
    const ears = [7, 8].flatMap((i) => {
      const ear = landmarks[i];
      return ear !== undefined && visibilityOf(ear) >= HEAD_MIN_VISIBILITY ? [{ index: i, ear }] : [];
    });
    if (nose !== undefined && visibilityOf(nose) >= HEAD_MIN_VISIBILITY) {
      for (const { index, ear } of ears) this.headEarOffsets.set(index, [ear.x - nose.x, ear.y - nose.y]);
      return [nose.x, nose.y];
    }
    const corrected = ears.flatMap(({ index, ear }) => {
      const offset = this.headEarOffsets.get(index);
      return offset === undefined ? [] : [[ear.x - offset[0], ear.y - offset[1]] as Point];
    });
    if (corrected.length > 0) return [mean(corrected.map((p) => p[0])), mean(corrected.map((p) => p[1]))];
    const [first, second] = ears;
    if (first !== undefined && second !== undefined) {
      return [(first.ear.x + second.ear.x) / 2, (first.ear.y + second.ear.y) / 2];
    }
    return null;
  }

  axes(): [number, number] {
    return this.mapper.axes();
  }
}
