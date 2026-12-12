/**
 * Detector de pose fora da thread principal: recebe quadros da câmera (VideoFrame ou ImageBitmap), roda o
 * MediaPipe PoseLandmarker em modo VIDEO e devolve os 33 pontos (x, y, z, visibilidade) sem espelhar.
 * A leitura de pixels da GPU que o MediaPipe faz a cada quadro bloqueia este worker, não o jogo.
 */

import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

export type PoseWorkerIn =
  | { t: "init"; wasmDir: string; model: string }
  | { t: "frame"; id: number; ts: number; frame: VideoFrame | ImageBitmap };

export type PoseWorkerOut =
  | { t: "ready"; delegate: "GPU" | "CPU" }
  | { t: "init-error"; message: string }
  | { t: "result"; id: number; landmarks: Float32Array | null }
  | { t: "detect-error"; id: number; message: string };

/** Valores por ponto: x, y, z e visibilidade. */
export const POSE_WORKER_STRIDE = 4;

/** O mínimo do escopo do worker que usamos (o tsconfig só tem a lib DOM). */
interface WorkerScope {
  onmessage: ((event: MessageEvent<PoseWorkerIn>) => void) | null;
  postMessage(message: PoseWorkerOut, transfer?: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;
let landmarker: PoseLandmarker | null = null;

async function init(wasmDir: string, model: string): Promise<void> {
  try {
    // Worker de módulo: só a variante "_module_" do loader funciona com import().
    const fileset = await FilesetResolver.forVisionTasks(wasmDir, true);
    const options = {
      runningMode: "VIDEO" as const,
      numPoses: 1,
      minPoseDetectionConfidence: 0.4,
      minPosePresenceConfidence: 0.4,
      minTrackingConfidence: 0.4,
    };
    let delegate: "GPU" | "CPU" = "GPU";
    try {
      landmarker = await PoseLandmarker.createFromOptions(fileset, {
        ...options,
        baseOptions: { modelAssetPath: model, delegate },
      });
    } catch (error) {
      if (/failed to fetch|networkerror|load failed|importing a module script failed/i.test(String(error))) throw error;
      console.warn("GPU indisponível para o detector de pose; usando a CPU", error);
      delegate = "CPU";
      // O MediaPipe consome self.ModuleFactory. Outro fragmento reexecuta o módulo sem mudar o arquivo na rede.
      const cpuFileset = { ...fileset, wasmLoaderPath: `${fileset.wasmLoaderPath}#cpu` };
      landmarker = await PoseLandmarker.createFromOptions(cpuFileset, {
        ...options,
        baseOptions: { modelAssetPath: model, delegate },
      });
    }
    scope.postMessage({ t: "ready", delegate });
  } catch (error) {
    scope.postMessage({ t: "init-error", message: String(error) });
  }
}

function detect(id: number, ts: number, frame: VideoFrame | ImageBitmap): void {
  try {
    if (landmarker === null) throw new Error("detector não iniciado");
    const first = landmarker.detectForVideo(frame, ts).landmarks[0];
    if (first === undefined) {
      scope.postMessage({ t: "result", id, landmarks: null });
      return;
    }
    const data = new Float32Array(first.length * POSE_WORKER_STRIDE);
    let o = 0;
    for (const p of first) {
      data[o] = p.x;
      data[o + 1] = p.y;
      data[o + 2] = p.z;
      data[o + 3] = p.visibility ?? 0;
      o += POSE_WORKER_STRIDE;
    }
    scope.postMessage({ t: "result", id, landmarks: data }, [data.buffer]);
  } catch (error) {
    scope.postMessage({ t: "detect-error", id, message: String(error) });
  } finally {
    frame.close();
  }
}

scope.onmessage = (event) => {
  const message = event.data;
  if (message.t === "init") void init(message.wasmDir, message.model);
  else detect(message.id, message.ts, message.frame);
};
