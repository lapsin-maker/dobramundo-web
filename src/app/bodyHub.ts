import { axesToPointer } from "../input/dwell";
import type { Pointer } from "../input/dwell";
import { BodyControl, SEGMENTS, monotonicNow, segmentOf } from "../input/pose";
import type { Clock, Segment } from "../input/pose";
import { RECENTER_S, backInArea, outOfArea } from "../input/presence";
import type { CameraSource } from "../input/webcam";

/** Escolha de controle na capa: teclado e mouse ou um dos segmentos do corpo. */
export const KEYBOARD_CONTROL = "teclado";

export interface BodySettings {
  sensitivity: number;
  deadScale: number;
  invertY: boolean;
  invertX: boolean;
  /** Controle por posição (padrão: o corpo indica onde o avião fica); falso: o corpo indica a velocidade. */
  positionControl: boolean;
}

/**
 * Entrada corporal (sem DOM): a câmera, o segmento escolhido e a presença.
 *
 * Equivale à parte do corpo do InputHub do Python: a câmera é uma só e continua aberta entre trocas de
 * segmento (só o mapeamento muda); o teclado e o mouse não passam por aqui.
 */
export class BodyHub {
  body: BodyControl | null = null;
  source: CameraSource | null = null;
  controlKey: string = KEYBOARD_CONTROL;
  settings: BodySettings = { sensitivity: 1, deadScale: 1, invertY: false, invertX: false, positionControl: true };

  constructor(
    private readonly createSource: () => CameraSource,
    private readonly now: Clock = monotonicNow,
  ) {}

  /** Segmento escolhido, ou null se o controle é teclado e mouse. */
  get segment(): Segment | null {
    return segmentOf(this.controlKey);
  }

  /** Escolhe o controle. Trocar de segmento calibra de novo; escolher o teclado desliga a câmera. */
  setControl(key: string): void {
    if (key === this.controlKey && (this.body !== null || this.segment === null)) return;
    this.controlKey = segmentOf(key) === null ? KEYBOARD_CONTROL : key;
    this.body = null;
    if (this.segment === null) {
      this.stopCamera();
      return;
    }
    if (this.source !== null && this.source.error === null && this.source.running) {
      this.body = this.makeControl(this.controlKey);
    }
  }

  /** A fonte de pontos, criada (mas não ligada) se ainda não existir. Os testes injetam poses por ela. */
  preparedSource(): CameraSource {
    this.source ??= this.createSource();
    return this.source;
  }

  /** Liga a câmera (depois do consentimento) e cria o controle do segmento. Rejeita com `CameraError`. */
  async startCamera(): Promise<void> {
    const key = this.controlKey;
    if (segmentOf(key) === null) return;
    const source = this.preparedSource();
    if (!source.running) await source.start();
    // O controle pode ter mudado enquanto a câmera abria.
    if (this.source !== null && this.source.running && segmentOf(this.controlKey) !== null && this.body === null) {
      this.body = this.makeControl(this.controlKey);
    }
  }

  /** Desliga a câmera (ao voltar para teclado e mouse ou ao perder a câmera). */
  stopCamera(): void {
    this.body = null;
    this.source?.stop();
    this.source = null;
  }

  /** Reabre a câmera depois de uma falha. */
  async retryCamera(): Promise<void> {
    this.source?.stop();
    this.source = null;
    this.body = null;
    await this.startCamera();
  }

  private makeControl(key: string): BodyControl {
    const segment = SEGMENTS[key];
    if (this.source === null || segment === undefined) throw new Error(`segmento ${key} sem fonte`);
    const { sensitivity, deadScale, invertY, invertX } = this.settings;
    const body = new BodyControl(this.source, segment, sensitivity, deadScale, invertY, invertX, this.now);
    // Controle por posição: sem o ponto, o avião mantém o rumo. Por velocidade, o eixo volta ao centro.
    body.mapper.holdWhenLost = this.settings.positionControl;
    body.recenterAfter = RECENTER_S;
    return body;
  }

  /** Atualiza as opções do controle em uso. */
  configure(settings: Partial<BodySettings>): void {
    this.settings = { ...this.settings, ...settings };
    const mapper = this.body?.mapper;
    if (mapper === undefined) return;
    mapper.sensitivity = this.settings.sensitivity;
    mapper.deadScale = this.settings.deadScale;
    mapper.invertY = this.settings.invertY;
    mapper.invertX = this.settings.invertX;
    mapper.holdWhenLost = this.settings.positionControl;
  }

  /** Consome a leitura nova da câmera (chamado a cada quadro). */
  update(dt: number): void {
    this.body?.poll(dt);
  }

  get usesBody(): boolean {
    return this.body !== null;
  }

  /** Pronto para controlar: sem erro, calibrado e com o segmento à vista. */
  get ready(): boolean {
    const body = this.body;
    return body !== null && body.error === null && body.calibrated && body.visible;
  }

  /** Alvo de posição do avião (-1..1 nos dois eixos), ou null se o corpo não está controlando agora. */
  target(): [number, number] | null {
    if (!this.settings.positionControl) return null;
    return this.ready && this.body !== null ? this.body.axes() : null;
  }

  /** Controle por velocidade: eixos do corpo (-1..1) somados ao comando, ou null (por posição ou sem o corpo). */
  velocity(): [number, number] | null {
    if (this.settings.positionControl) return null;
    return this.ready && this.body !== null ? this.body.axes() : null;
  }

  /** Cursor corporal nos menus, em px da janela (null antes da calibração, sem câmera ou sem o segmento). */
  pointer(width: number, height: number): Pointer | null {
    const body = this.body;
    if (!this.ready || body === null) return null;
    const [ax, ay] = body.axes();
    return axesToPointer(ax, ay, width, height);
  }

  outOfArea(): boolean {
    return outOfArea(this.body);
  }

  backInArea(): boolean {
    return backInArea(this.body);
  }
}
