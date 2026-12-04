/**
 * Webcam do navegador: MediaPipe Pose (PoseLandmarker em modo VIDEO) lê a imagem e encontra 33 pontos do
 * corpo. O vídeo é processado só neste computador, quadro a quadro, e nunca é gravado nem enviado.
 *
 * O modelo e os arquivos wasm vêm do próprio site (public/models e public/mediapipe), sem CDN. A
 * biblioteca só é carregada quando a câmera é ligada (importação dinâmica), depois do consentimento.
 */

import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { MAX_READING_AGE_S, monotonicNow } from "./pose";
import type { Clock, Landmark, PoseReading, PoseSource } from "./pose";

/** Fonte de pontos ligada a uma câmera (ou a uma câmera de mentira, nos testes). */
export interface CameraSource extends PoseSource {
  readonly running: boolean;
  /** Imagem da câmera, para a prévia (null na fonte sintética). A imagem não é espelhada. */
  readonly video: HTMLVideoElement | null;
  /** Liga a câmera e o detector. Rejeita com `CameraError` e mensagem pronta para o jogador. */
  start(): Promise<void>;
  stop(): void;
}

/** Erro de câmera com mensagem curta, em português, que cabe na tela. */
export class CameraError extends Error {
  override readonly name = "CameraError";
}

/** Endereço de um arquivo de public/, respeitando o prefixo do site (no Pages: /dobramundo-web/). */
export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

export const POSE_MODEL_URL = assetUrl("models/pose_landmarker_lite.task");
export const WASM_DIR_URL = assetUrl("mediapipe");

/** Intervalo mínimo entre inferências: cerca de 30 por segundo, separado do desenho. */
export const INFERENCE_INTERVAL_S = 1 / 30;

const MSG_BLOCKED =
  "A câmera está bloqueada. Libere o acesso nas configurações do navegador ou jogue com teclado e mouse.";
const MSG_MISSING = "Não encontramos uma câmera neste computador. Você pode jogar com teclado e mouse.";
const MSG_BUSY = "A câmera está sendo usada por outro programa. Feche-o ou jogue com teclado e mouse.";
const MSG_INSECURE = "Este navegador não permite usar a câmera aqui. Você pode jogar com teclado e mouse.";
const MSG_MODEL = "Não foi possível carregar o detector de pose neste navegador. Você pode jogar com teclado e mouse.";
const MSG_OTHER = "Não foi possível ligar a câmera. Você pode jogar com teclado e mouse.";

/** Mensagem para o jogador a partir do erro do getUserMedia. */
export function cameraErrorMessage(error: unknown): string {
  const name = error instanceof Error || error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return MSG_BLOCKED;
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError")
    return MSG_MISSING;
  if (name === "NotReadableError" || name === "AbortError" || name === "TrackStartError") return MSG_BUSY;
  return MSG_OTHER;
}

async function createLandmarker(): Promise<PoseLandmarker> {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks(WASM_DIR_URL);
  const options = {
    runningMode: "VIDEO" as const,
    numPoses: 1,
    minPoseDetectionConfidence: 0.4,
    minPosePresenceConfidence: 0.4,
    minTrackingConfidence: 0.4,
  };
  try {
    return await PoseLandmarker.createFromOptions(fileset, {
      ...options,
      baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: "GPU" },
    });
  } catch (error) {
    console.warn("GPU indisponível para o detector de pose; usando a CPU", error);
    return await PoseLandmarker.createFromOptions(fileset, {
      ...options,
      baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: "CPU" },
    });
  }
}

function createVideo(stream: MediaStream): HTMLVideoElement {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.setAttribute("aria-hidden", "true");
  // Fora da tela, mas no documento: alguns navegadores não decodificam vídeo desanexado.
  video.style.cssText = "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none";
  video.srcObject = stream;
  document.body.append(video);
  return video;
}

export class WebcamPoseSource implements CameraSource {
  error: string | null = null;
  video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private landmarker: PoseLandmarker | null = null;
  private seq = 0;
  private landmarks: readonly Landmark[] | null = null;
  private capturedAt: number | null = null;
  private active = false;
  private starting = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastInference = Number.NEGATIVE_INFINITY;
  private lastTimestampMs = 0;

  constructor(private readonly now: Clock = monotonicNow) {}

  get running(): boolean {
    return this.active;
  }

  async start(): Promise<void> {
    if (this.active || this.starting) return;
    this.starting = true;
    this.error = null;
    try {
      if (typeof navigator === "undefined" || navigator.mediaDevices?.getUserMedia === undefined) {
        throw new CameraError(MSG_INSECURE);
      }
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
          audio: false,
        });
      } catch (error) {
        throw new CameraError(cameraErrorMessage(error));
      }
      const video = createVideo(this.stream);
      this.video = video;
      for (const track of this.stream.getVideoTracks()) {
        track.addEventListener("ended", () =>
          this.fail("A câmera parou de enviar imagem. Confira o cabo ou jogue com teclado e mouse."),
        );
      }
      try {
        await video.play();
      } catch (error) {
        throw new CameraError(cameraErrorMessage(error));
      }
      let landmarker: PoseLandmarker;
      try {
        landmarker = await createLandmarker();
      } catch (error) {
        console.warn("Não foi possível criar o detector de pose", error);
        throw new CameraError(MSG_MODEL);
      }
      if (this.stream === null) {
        landmarker.close(); // stop() chamado durante a abertura
        return;
      }
      this.landmarker = landmarker;
      this.active = true;
      this.schedule();
    } catch (error) {
      const message = error instanceof CameraError ? error.message : MSG_OTHER;
      this.fail(message);
      throw error instanceof CameraError ? error : new CameraError(message);
    } finally {
      this.starting = false;
    }
  }

  stop(): void {
    this.active = false;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    if (this.video !== null) {
      this.video.srcObject = null;
      this.video.remove();
      this.video = null;
    }
    this.landmarker?.close();
    this.landmarker = null;
  }

  snapshot(): PoseReading {
    return { seq: this.seq, landmarks: this.landmarks, capturedAt: this.capturedAt };
  }

  private fail(message: string): void {
    this.error ??= message;
    this.stop();
  }

  /** Agenda a próxima leitura: no ritmo do vídeo quando o navegador avisa; senão, por temporizador. */
  private schedule(): void {
    const video = this.video;
    if (!this.active || video === null) return;
    if (typeof video.requestVideoFrameCallback === "function") {
      video.requestVideoFrameCallback(() => this.tick());
    } else {
      this.timer = setTimeout(() => this.tick(), INFERENCE_INTERVAL_S * 1000);
    }
  }

  private tick(): void {
    if (!this.active) return;
    const captured = this.now();
    if (captured - this.lastInference >= INFERENCE_INTERVAL_S - 0.004) {
      this.lastInference = captured;
      this.infer(captured);
    }
    this.schedule();
  }

  private infer(captured: number): void {
    const { video, landmarker } = this;
    if (video === null || landmarker === null || video.readyState < 2) return;
    try {
      const timestamp = Math.max(this.lastTimestampMs + 1, Math.floor(this.now() * 1000));
      this.lastTimestampMs = timestamp;
      const result = landmarker.detectForVideo(video, timestamp);
      if (this.now() - captured > MAX_READING_AGE_S) return; // leitura velha demais: descarta
      const first = result.landmarks[0];
      // Espelho: a direita de quem joga é a direita da tela (o Python espelha a imagem antes de detectar).
      this.landmarks =
        first === undefined ? null : first.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z, visibility: p.visibility ?? 0 }));
      this.capturedAt = captured;
      this.seq += 1;
    } catch (error) {
      console.warn("Erro ao detectar a pose", error);
      this.fail("O detector de pose parou. Você pode continuar com teclado e mouse.");
    }
  }
}
