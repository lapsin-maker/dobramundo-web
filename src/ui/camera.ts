/** Prévia da câmera com o esqueleto, miniatura de voo com indicador de presença e cursor por permanência. */

import type { Landmark, Segment } from "../input/pose";
import { MIN_VISIBILITY } from "../input/pose";
import type { PresenceStatus } from "../input/presence";
import { h, setText } from "./dom";

/** Ligações entre os 33 pontos do MediaPipe Pose. */
export const POSE_CONNECTIONS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 7],
  [0, 4],
  [4, 5],
  [5, 6],
  [6, 8],
  [9, 10],
  [11, 12],
  [11, 13],
  [13, 15],
  [15, 17],
  [15, 19],
  [15, 21],
  [17, 19],
  [12, 14],
  [14, 16],
  [16, 18],
  [16, 20],
  [16, 22],
  [18, 20],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [24, 26],
  [25, 27],
  [26, 28],
  [27, 29],
  [28, 30],
  [29, 31],
  [30, 32],
  [27, 31],
  [28, 32],
];

const BONE = "#ffffff";
const JOINT = "#69c46d";
const TARGET = "#ffd54f";

/** Quadro 2D com a imagem espelhada da câmera e o esqueleto por cima (os pontos já vêm espelhados). */
export class CameraPreview {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  // Entradas do último desenho: sem mudança nelas, o quadro já está certo.
  private dirty = true;
  private lastVideo: HTMLVideoElement | null = null;
  private lastDrawable = false;
  private lastLandmarks: readonly Landmark[] | null = null;
  private lastSegment: Segment | null = null;
  private lastSegmentVisible = false;
  private lastWidth = 0;
  private lastHeight = 0;
  /** Vídeo com o aviso de quadro novo armado (um só por vez). */
  private armedVideo: HTMLVideoElement | null = null;
  private armedHandle = 0;
  private readonly onVideoFrame = (): void => {
    this.armedVideo = null;
    this.dirty = true;
  };

  constructor(width: number, height: number, className: string, label: string) {
    this.canvas = h("canvas", { class: className, width, height, role: "img", "aria-label": label });
    this.ctx = this.canvas.getContext("2d");
  }

  /** Força o próximo desenho (ex.: ao voltar a aparecer). */
  invalidate(): void {
    this.dirty = true;
  }

  /** Arma um aviso de quadro novo no vídeo atual; desarma o de um vídeo anterior. */
  private armFrame(video: HTMLVideoElement | null): void {
    if (this.armedVideo === video) return;
    if (this.armedVideo !== null) {
      this.armedVideo.cancelVideoFrameCallback(this.armedHandle);
      this.armedVideo = null;
    }
    if (video === null || typeof video.requestVideoFrameCallback !== "function") return;
    this.armedVideo = video;
    this.armedHandle = video.requestVideoFrameCallback(this.onVideoFrame);
  }

  draw(
    video: HTMLVideoElement | null,
    landmarks: readonly Landmark[] | null,
    segment: Segment | null,
    segmentVisible: boolean,
  ): void {
    const ctx = this.ctx;
    if (ctx === null) return;
    const { width, height } = this.canvas;
    const drawable = video !== null && video.readyState >= 2;
    // Sem a API de quadro novo, cada chamada pode trazer imagem nova.
    const frameAware = video === null || typeof video.requestVideoFrameCallback === "function";
    if (
      !this.dirty &&
      frameAware &&
      video === this.lastVideo &&
      drawable === this.lastDrawable &&
      landmarks === this.lastLandmarks &&
      segment === this.lastSegment &&
      segmentVisible === this.lastSegmentVisible &&
      width === this.lastWidth &&
      height === this.lastHeight
    ) {
      return;
    }
    this.dirty = false;
    this.lastVideo = video;
    this.lastDrawable = drawable;
    this.lastLandmarks = landmarks;
    this.lastSegment = segment;
    this.lastSegmentVisible = segmentVisible;
    this.lastWidth = width;
    this.lastHeight = height;
    this.armFrame(video);
    this.paint(ctx, width, height, video, drawable, landmarks, segment, segmentVisible);
  }

  private paint(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    video: HTMLVideoElement | null,
    drawable: boolean,
    landmarks: readonly Landmark[] | null,
    segment: Segment | null,
    segmentVisible: boolean,
  ): void {
    ctx.fillStyle = "#22323a";
    ctx.fillRect(0, 0, width, height);
    if (video !== null && drawable) {
      ctx.save();
      ctx.translate(width, 0);
      ctx.scale(-1, 1); // espelho: a direita de quem joga fica à direita da imagem
      ctx.drawImage(video, 0, 0, width, height);
      ctx.restore();
    }
    if (landmarks === null) return;
    ctx.lineWidth = Math.max(2, width / 100);
    ctx.lineCap = "round";
    ctx.strokeStyle = BONE;
    for (const [a, b] of POSE_CONNECTIONS) {
      const pa = seen(landmarks, a);
      const pb = seen(landmarks, b);
      if (pa === null || pb === null) continue;
      ctx.beginPath();
      ctx.moveTo(pa.x * width, pa.y * height);
      ctx.lineTo(pb.x * width, pb.y * height);
      ctx.stroke();
    }
    const mark = segment?.landmarks;
    for (let i = 0; i < landmarks.length; i++) {
      const p = seen(landmarks, i);
      if (p === null) continue;
      const target = mark !== undefined && mark.includes(i);
      ctx.fillStyle = target ? (segmentVisible ? TARGET : "#ef5350") : JOINT;
      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, (target ? 2.2 : 1.3) * ctx.lineWidth, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function seen(landmarks: readonly Landmark[], i: number): Landmark | null {
  const p = landmarks[i];
  return p !== undefined && (p.visibility ?? 0) >= MIN_VISIBILITY ? p : null;
}

const PRESENCE_TEXT: Readonly<Record<PresenceStatus, string>> = {
  presente: "Na câmera",
  ausente: "Fora da câmera",
  calibrando: "Calibrando",
};

/** Miniatura da câmera num canto do voo, opcional, com o indicador de presença sempre à vista. */
export class CameraMini {
  readonly el: HTMLElement;
  private readonly preview = new CameraPreview(160, 120, "camera-mini__imagem", "Prévia da câmera com o esqueleto");
  private readonly badge: HTMLElement;
  private readonly badgeText: HTMLElement;
  private readonly toggle: HTMLButtonElement;
  private visible = true;

  constructor() {
    this.badgeText = h("span", {}, PRESENCE_TEXT.calibrando);
    this.badge = h(
      "div",
      { class: "presenca", "data-estado": "calibrando", role: "status", "aria-live": "polite" },
      h("span", { class: "presenca__ponto", "aria-hidden": "true" }),
      this.badgeText,
    );
    this.toggle = h("button", { class: "botao botao--pequeno botao--sec camera-mini__botao", type: "button" });
    this.toggle.addEventListener("click", () => this.setVisible(!this.visible));
    this.el = h("div", { class: "camera-mini", hidden: true }, this.preview.canvas, this.badge, this.toggle);
    this.setVisible(true);
  }

  private setVisible(visible: boolean): void {
    this.visible = visible;
    this.preview.canvas.hidden = !visible;
    if (visible) this.preview.invalidate();
    this.el.classList.toggle("camera-mini--oculta", !visible);
    setText(this.toggle, visible ? "Esconder câmera" : "Mostrar câmera");
  }

  /** Mostra ou esconde tudo (a miniatura só existe quando o controle é o corpo). */
  show(on: boolean): void {
    this.el.hidden = !on;
    if (on) this.preview.invalidate();
  }

  update(
    video: HTMLVideoElement | null,
    landmarks: readonly Landmark[] | null,
    segment: Segment | null,
    status: PresenceStatus,
  ): void {
    if (this.visible) this.preview.draw(video, landmarks, segment, status === "presente");
    if (this.badge.dataset["estado"] !== status) {
      this.badge.dataset["estado"] = status;
      setText(this.badgeText, PRESENCE_TEXT[status]);
    }
  }
}

const SVG_NS = "http://www.w3.org/2000/svg";
const RING_RADIUS = 22;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/** Cursor do corpo: ponto com anel que se completa durante a permanência. */
export class DwellCursorView {
  readonly el: SVGSVGElement;
  private readonly arc: SVGCircleElement;
  private hidden = true;
  private lastX = Number.NaN;
  private lastY = Number.NaN;
  private lastProgress = Number.NaN;

  constructor() {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "cursor-corpo");
    svg.setAttribute("viewBox", "-30 -30 60 60");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("hidden", "");
    const circle = (r: number, attrs: Record<string, string>): SVGCircleElement => {
      const c = document.createElementNS(SVG_NS, "circle");
      c.setAttribute("r", String(r));
      for (const [name, value] of Object.entries(attrs)) c.setAttribute(name, value);
      return c;
    };
    this.arc = circle(RING_RADIUS, {
      fill: "none",
      stroke: "#f28c28",
      "stroke-width": "6",
      "stroke-linecap": "round",
      "stroke-dasharray": `0 ${RING_LENGTH.toFixed(2)}`,
      transform: "rotate(-90)",
    });
    svg.append(
      circle(18, { fill: "#fff", stroke: "#174a6e", "stroke-width": "4" }),
      this.arc,
      circle(6, { fill: "#f28c28" }),
    );
    this.el = svg;
  }

  /** Posição em px da janela (null esconde) e progresso da permanência (0..1). */
  update(pointer: readonly [number, number] | null, progress: number): void {
    if (pointer === null) {
      if (!this.hidden) {
        this.hidden = true;
        this.el.setAttribute("hidden", "");
      }
      return;
    }
    if (this.hidden) {
      this.hidden = false;
      this.el.removeAttribute("hidden");
    }
    const [x, y] = pointer;
    if (!Object.is(x, this.lastX) || !Object.is(y, this.lastY)) {
      this.lastX = x;
      this.lastY = y;
      this.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    }
    if (!Object.is(progress, this.lastProgress)) {
      this.lastProgress = progress;
      this.arc.setAttribute("stroke-dasharray", `${(RING_LENGTH * progress).toFixed(2)} ${RING_LENGTH.toFixed(2)}`);
      this.el.dataset["progresso"] = progress.toFixed(2);
    }
  }
}
