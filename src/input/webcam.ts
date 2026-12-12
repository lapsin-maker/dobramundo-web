/**
 * Webcam do navegador: MediaPipe Pose (PoseLandmarker em modo VIDEO) lê a imagem e encontra 33 pontos do
 * corpo. O vídeo é processado só neste computador, quadro a quadro, e nunca é gravado nem enviado. Quando
 * o navegador permite, a detecção roda num worker (fora da thread do jogo); senão, na thread principal.
 *
 * O modelo e os arquivos wasm vêm do próprio site (public/models e public/mediapipe), sem CDN. A
 * biblioteca só é carregada quando a câmera é ligada (importação dinâmica), depois do consentimento.
 */

import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { MAX_READING_AGE_S, monotonicNow } from "./pose";
import type { Clock, Landmark, PoseReading, PoseSource } from "./pose";
import type { PoseWorkerIn, PoseWorkerOut } from "./poseWorker";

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

/** Consulta o contexto já aberto pelo jogo; em WebGL por software, a GPU emulada disputa a CPU com o voo. */
function poseDelegate(canvas?: HTMLCanvasElement): "GPU" | "CPU" {
  const gl = canvas?.getContext("webgl2");
  if (!gl) return "GPU";
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  if (!info) return "GPU";
  const renderer: unknown = gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
  return typeof renderer === "string" &&
    /swiftshader|llvmpipe|softpipe|lavapipe|swrast|software rasterizer|microsoft basic render driver|apple software renderer/i.test(
      renderer,
    )
    ? "CPU"
    : "GPU";
}

function modelErrorMessage(error: unknown): string {
  if (/failed to fetch model:.* \(4\d\d\)/i.test(String(error))) {
    return "O modelo de pose não está disponível no site. Atualize a página ou jogue com teclado e mouse.";
  }
  if (
    (error instanceof Event && error.type === "error") ||
    /failed to fetch|networkerror|load failed|importing a module script failed|loading chunk|mime type/i.test(
      String(error),
    )
  ) {
    return "Não foi possível baixar o detector de pose. Confira a conexão e recarregue a página.";
  }
  return MSG_MODEL;
}

async function createLandmarker(delegate: "GPU" | "CPU", signal: AbortSignal): Promise<PoseLandmarker> {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  signal.throwIfAborted();
  const fileset = await FilesetResolver.forVisionTasks(WASM_DIR_URL);
  signal.throwIfAborted();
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
      baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate },
    });
  } catch (error) {
    if (signal.aborted || delegate === "CPU" || modelErrorMessage(error) !== MSG_MODEL) throw error;
    console.warn("GPU indisponível para o detector de pose; usando a CPU", error);
    return await PoseLandmarker.createFromOptions(fileset, {
      ...options,
      baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: "CPU" },
    });
  }
}

/** Safari antes da 17 não cria contexto WebGL em OffscreenCanvas (mesmo teste da biblioteca). */
function oldSafari(): boolean {
  const ua = navigator.userAgent;
  if (!ua.includes("Safari") || ua.includes("Chrome")) return false;
  const match = /Version\/(\d+)/.exec(ua);
  return match === null || Number(match[1]) < 17;
}

function workerSupported(): boolean {
  return (
    typeof Worker === "function" &&
    typeof OffscreenCanvas !== "undefined" &&
    !oldSafari() &&
    (typeof VideoFrame === "function" || typeof createImageBitmap === "function")
  );
}

function post(worker: Worker, message: PoseWorkerIn, transfer: Transferable[] = []): void {
  worker.postMessage(message, transfer);
}

/** Abre o detector no worker; resolve null se o worker não sobe (aí o detector roda na thread principal). */
function createPoseWorker(signal: AbortSignal): Promise<Worker | null> {
  let worker: Worker;
  try {
    worker = new Worker(new URL("./poseWorker.ts", import.meta.url), { type: "module" });
  } catch (error) {
    console.warn("Não foi possível criar o worker do detector de pose", error);
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const cancel = (): void => give(false);
    const timeout = setTimeout(() => give(false, "Tempo de abertura esgotado"), 30_000);
    signal.addEventListener("abort", cancel, { once: true });
    const give = (ok: boolean, reason?: unknown): void => {
      clearTimeout(timeout);
      signal.removeEventListener("abort", cancel);
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      if (ok) {
        resolve(worker);
        return;
      }
      if (!signal.aborted) console.warn("Detector de pose no worker indisponível; usando a thread principal", reason);
      worker.terminate();
      resolve(null);
    };
    worker.onmessage = (event: MessageEvent<PoseWorkerOut>) => {
      const message = event.data;
      if (message.t === "ready") give(true);
      else if (message.t === "init-error") give(false, message.message);
    };
    worker.onerror = (event) => give(false, event.message);
    worker.onmessageerror = (event) => give(false, event);
    try {
      post(worker, {
        t: "init",
        wasmDir: new URL(WASM_DIR_URL, location.href).href,
        model: new URL(POSE_MODEL_URL, location.href).href,
      });
    } catch (error) {
      give(false, error);
    }
  });
}

const MSG_STOPPED = "O detector de pose parou. Você pode continuar com teclado e mouse.";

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
  private worker: Worker | null = null;
  /** Quadro enviado ao worker e ainda sem resposta (no máximo um). */
  private pending: { id: number; captured: number } | null = null;
  private frameId = 0;
  /** Usa createImageBitmap se o navegador não cria ou não transfere VideoFrame. */
  private useBitmap = typeof VideoFrame !== "function";
  private seq = 0;
  private landmarks: readonly Landmark[] | null = null;
  private capturedAt: number | null = null;
  private active = false;
  private session: AbortController | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastInference = Number.NEGATIVE_INFINITY;
  private lastTimestampMs = 0;

  constructor(
    private readonly now: Clock = monotonicNow,
    private readonly canvas?: HTMLCanvasElement,
  ) {}

  get running(): boolean {
    return this.active;
  }

  async start(): Promise<void> {
    if (this.session !== null) return;
    const session = new AbortController();
    this.session = session;
    const { signal } = session;
    this.error = null;
    try {
      if (typeof navigator === "undefined" || navigator.mediaDevices?.getUserMedia === undefined) {
        throw new CameraError(MSG_INSECURE);
      }
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
          audio: false,
        });
      } catch (error) {
        throw new CameraError(cameraErrorMessage(error));
      }
      if (signal.aborted) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      const video = createVideo(stream);
      this.video = video;
      const cameraStopped = (): void => {
        if (!signal.aborted) this.fail("A câmera parou de enviar imagem. Confira o cabo ou jogue com teclado e mouse.");
      };
      video.addEventListener("error", cameraStopped, { signal });
      for (const track of stream.getVideoTracks()) track.addEventListener("ended", cameraStopped, { signal });
      try {
        await video.play();
      } catch (error) {
        throw new CameraError(cameraErrorMessage(error));
      }
      signal.throwIfAborted();
      const delegate = poseDelegate(this.canvas);
      // Em WebGL por software, o desenho precisa esperar a detecção para a pose não chegar vencida.
      const worker = delegate === "GPU" && workerSupported() ? await createPoseWorker(signal) : null;
      if (signal.aborted) {
        worker?.terminate();
        throw signal.reason;
      }
      if (worker !== null) {
        this.attachWorker(worker);
      } else {
        let landmarker: PoseLandmarker;
        try {
          landmarker = await createLandmarker(delegate, signal);
        } catch (error) {
          signal.throwIfAborted();
          console.warn("Não foi possível criar o detector de pose", error);
          throw new CameraError(modelErrorMessage(error));
        }
        if (signal.aborted) {
          landmarker.close();
          throw signal.reason;
        }
        this.landmarker = landmarker;
      }
      this.active = true;
      this.schedule();
    } catch (error) {
      if (signal.aborted) {
        if (signal.reason instanceof CameraError) throw signal.reason;
        return;
      }
      const message = error instanceof CameraError ? error.message : MSG_OTHER;
      this.fail(message);
      throw error instanceof CameraError ? error : new CameraError(message);
    }
  }

  stop(): void {
    this.active = false;
    this.session?.abort(this.error === null ? undefined : new CameraError(this.error));
    this.session = null;
    this.landmarks = null;
    this.capturedAt = null;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    if (this.video !== null) {
      this.video.srcObject = null;
      this.video.remove();
      this.video = null;
    }
    this.landmarker?.close();
    this.landmarker = null;
    this.worker?.terminate();
    this.worker = null;
    this.pending = null;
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
      video.requestVideoFrameCallback(() => this.tick(video));
    } else {
      this.timer = setTimeout(() => this.tick(video), INFERENCE_INTERVAL_S * 1000);
    }
  }

  private tick(video: HTMLVideoElement): void {
    if (!this.active || this.video !== video) return;
    const captured = this.now();
    // Com um quadro ainda no worker, pula este sem gastar a vez: o próximo quadro tenta de novo.
    if (captured - this.lastInference >= INFERENCE_INTERVAL_S - 0.004 && this.pending === null) {
      this.lastInference = captured;
      if (this.worker !== null) this.send(this.worker, captured);
      else this.infer(captured);
    }
    this.schedule();
  }

  private attachWorker(worker: Worker): void {
    this.worker = worker;
    worker.onmessage = (event: MessageEvent<PoseWorkerOut>) => this.receive(worker, event.data);
    worker.onerror = (event) => this.workerFailed(worker, event.message);
    worker.onmessageerror = (event) => this.workerFailed(worker, event);
  }

  private workerFailed(worker: Worker, reason: unknown): void {
    if (this.worker !== worker) return;
    console.warn("Erro ao detectar a pose", reason);
    this.fail(MSG_STOPPED);
  }

  /** Envia o quadro atual ao worker; a resposta chega em `receive`. */
  private send(worker: Worker, captured: number): void {
    const video = this.video;
    if (video === null || video.readyState < 2) return;
    const timestamp = Math.max(this.lastTimestampMs + 1, Math.floor(this.now() * 1000));
    this.lastTimestampMs = timestamp;
    const id = ++this.frameId;
    this.pending = { id, captured };
    if (!this.useBitmap) {
      let frame: VideoFrame | null = null;
      try {
        frame = new VideoFrame(video);
        post(worker, { t: "frame", id, ts: timestamp, frame }, [frame]);
        return;
      } catch (error) {
        frame?.close();
        if (typeof createImageBitmap !== "function") {
          this.workerFailed(worker, error);
          return;
        }
        this.useBitmap = true;
      }
    }
    void this.sendBitmap(worker, video, id, timestamp);
  }

  private async sendBitmap(worker: Worker, video: HTMLVideoElement, id: number, timestamp: number): Promise<void> {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(video);
      // Pode ter parado (ou reiniciado) enquanto a imagem era copiada.
      if (!this.active || this.worker !== worker || this.pending?.id !== id) {
        bitmap.close();
        return;
      }
      post(worker, { t: "frame", id, ts: timestamp, frame: bitmap }, [bitmap]);
    } catch (error) {
      bitmap?.close();
      if (this.pending?.id === id) this.workerFailed(worker, error);
    }
  }

  private receive(worker: Worker, message: PoseWorkerOut): void {
    if (this.worker !== worker) return;
    if (message.t === "detect-error") {
      this.workerFailed(worker, message.message);
      return;
    }
    if (message.t !== "result") return;
    const pending = this.pending;
    if (pending === null || pending.id !== message.id) return;
    this.pending = null;
    const captured = pending.captured;
    if (this.now() - captured > MAX_READING_AGE_S) return; // leitura velha demais: descarta
    const data = message.landmarks;
    if (data === null) {
      this.landmarks = null;
    } else {
      // Espelho, como em `infer`.
      const points: Landmark[] = [];
      for (let o = 0; o < data.length; o += 4) {
        points.push({
          x: 1 - (data[o] ?? 0),
          y: data[o + 1] ?? 0,
          z: data[o + 2] ?? 0,
          visibility: data[o + 3] ?? 0,
        });
      }
      this.landmarks = points;
    }
    this.capturedAt = captured;
    this.seq += 1;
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
      this.fail(MSG_STOPPED);
    }
  }
}
