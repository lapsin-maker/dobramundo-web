/** Telas do controle pelo corpo: escolha na capa, consentimento da câmera e calibração. */

import { SEGMENTS, SEGMENT_ORDER } from "../input/pose";
import type { Landmark, Segment } from "../input/pose";
import { KEYBOARD_CONTROL } from "../app/bodyHub";
import { CameraPreview } from "./camera";
import { h, setText } from "./dom";

export const CONTROL_LABEL_KEYBOARD = "Teclado e mouse";

/** Como dizer "não estou vendo …" para cada segmento. */
const UNSEEN: Readonly<Record<string, string>> = {
  pes: "os seus pés",
  tronco_pe: "o seu tronco",
  tronco_sentado: "o seu tronco",
  mao_direita: "a sua mão direita",
  mao_esquerda: "a sua mão esquerda",
  cabeca: "a sua cabeça",
};

export function controlLabel(key: string): string {
  return SEGMENTS[key]?.label ?? CONTROL_LABEL_KEYBOARD;
}

/** Escolha do controle na preparação e na pausa. */
export class ControlPicker {
  readonly el: HTMLElement;
  private readonly buttons = new Map<string, HTMLButtonElement>();

  constructor(onSelect: (key: string) => void, titleId = "controle-titulo") {
    const group = h("div", { class: "controle__opcoes", role: "group", "aria-labelledby": titleId });
    const keys = [KEYBOARD_CONTROL, ...SEGMENT_ORDER];
    for (const key of keys) {
      const button = h(
        "button",
        {
          class: "botao botao--sec botao--opcao",
          type: "button",
          "data-controle": key,
          "data-foco": `controle-${key}`,
          "aria-pressed": "false",
        },
        controlLabel(key),
      );
      button.addEventListener("click", () => onSelect(key));
      this.buttons.set(key, button);
      group.append(button);
    }
    this.el = h(
      "section",
      { class: "controle" },
      h("h2", { class: "controle__titulo", id: titleId }, "Como você vai jogar?"),
      group,
    );
    this.select(KEYBOARD_CONTROL);
  }

  select(key: string): void {
    for (const [name, button] of this.buttons) {
      const on = name === key;
      button.setAttribute("aria-pressed", String(on));
      button.classList.toggle("botao--escolhido", on);
    }
  }
}

/** Antes de pedir a câmera: o que acontece com a imagem e que o jogo funciona sem ela. */
export class ConsentView {
  readonly el: HTMLElement;
  readonly acceptButton: HTMLButtonElement;
  private readonly control: HTMLElement;

  constructor(onAccept: () => void, onDecline: () => void) {
    this.acceptButton = h("button", { class: "botao botao--grande", type: "button" }, "Usar a câmera");
    const decline = h("button", { class: "botao botao--sec", type: "button" }, "Jogar sem câmera");
    this.acceptButton.addEventListener("click", onAccept);
    decline.addEventListener("click", onDecline);
    this.control = h("p", { class: "painel__dica" });
    this.el = h(
      "div",
      { class: "tela", role: "dialog", "aria-modal": "true", "aria-labelledby": "consentimento-titulo", hidden: true },
      h(
        "div",
        { class: "painel" },
        h("h2", { id: "consentimento-titulo" }, "Usar a câmera?"),
        this.control,
        h(
          "ul",
          { class: "painel__lista" },
          h("li", {}, "O vídeo é processado só neste computador."),
          h("li", {}, "Ele nunca sai do navegador: não é gravado nem enviado."),
          h("li", {}, "O jogo funciona sem câmera, com teclado e mouse."),
        ),
        h("div", { class: "painel__botoes" }, this.acceptButton, decline),
      ),
    );
  }

  show(visible: boolean, controlKey = KEYBOARD_CONTROL): void {
    this.el.hidden = !visible;
    if (visible) {
      setText(this.control, `Controle escolhido: ${controlLabel(controlKey)}.`);
      this.acceptButton.focus();
    }
  }
}

export interface CalibrationModel {
  segment: Segment;
  /** "abrindo": a câmera ainda está ligando; "calibrando": contando o repouso; "pronto": calibrado. */
  phase: "abrindo" | "calibrando" | "pronto";
  /** 0..1 */
  progress: number;
  visible: boolean;
  landmarks: readonly Landmark[] | null;
  video: HTMLVideoElement | null;
}

const CALIBRATION_SECONDS = 2;

/** Calibração: prévia espelhada com o esqueleto, instrução do segmento e contagem do repouso. */
export class CalibrationView {
  readonly el: HTMLElement;
  readonly cancelButton: HTMLButtonElement;
  private readonly preview = new CameraPreview(320, 240, "calibracao__imagem", "Prévia da câmera com o esqueleto");
  private readonly control: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly status: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly bar: HTMLElement;
  // Últimos valores escritos: o quadro sem mudança não mexe no DOM.
  private lastSegment: Segment | null = null;
  private lastPercent = -1;
  private lastPhase = "";
  private lastVisible: boolean | null = null;
  private lastProgress = Number.NaN;

  constructor(onCancel: () => void) {
    this.control = h("p", { class: "calibracao__controle" });
    this.hint = h("p", { class: "painel__dica" });
    this.status = h("p", { class: "calibracao__estado", role: "status", "aria-live": "polite" });
    this.fill = h("div", { class: "barra__cheio" });
    this.bar = h(
      "div",
      {
        class: "barra calibracao__barra",
        role: "progressbar",
        "aria-label": "Calibração",
        "aria-valuemin": 0,
        "aria-valuemax": 100,
      },
      this.fill,
    );
    this.cancelButton = h("button", { class: "botao botao--sec", type: "button" }, "Jogar sem câmera");
    this.cancelButton.addEventListener("click", onCancel);
    this.el = h(
      "div",
      { class: "tela", role: "dialog", "aria-modal": "true", "aria-labelledby": "calibracao-titulo", hidden: true },
      h(
        "div",
        { class: "painel painel--largo" },
        h("h2", { id: "calibracao-titulo" }, "Vamos calibrar"),
        this.control,
        this.hint,
        this.preview.canvas,
        this.bar,
        this.status,
        h("div", { class: "painel__botoes" }, this.cancelButton),
      ),
    );
  }

  show(visible: boolean): void {
    this.el.hidden = !visible;
    if (visible) {
      this.preview.invalidate();
      this.cancelButton.focus();
    }
  }

  update(model: CalibrationModel): void {
    const { segment, phase, progress } = model;
    const segmentChanged = segment !== this.lastSegment;
    if (segmentChanged) {
      this.lastSegment = segment;
      setText(this.control, `Controle: ${segment.label}`);
      setText(this.hint, segment.hint);
    }
    this.preview.draw(model.video, model.landmarks, segment, model.visible);
    const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);
    if (percent !== this.lastPercent) {
      this.lastPercent = percent;
      this.fill.style.width = `${percent}%`;
      this.bar.setAttribute("aria-valuenow", String(percent));
    }
    const statusChanged =
      segmentChanged ||
      phase !== this.lastPhase ||
      model.visible !== this.lastVisible ||
      !Object.is(progress, this.lastProgress);
    if (phase !== this.lastPhase) this.el.dataset["fase"] = phase;
    if (model.visible !== this.lastVisible) this.el.dataset["visivel"] = String(model.visible);
    this.lastPhase = phase;
    this.lastVisible = model.visible;
    this.lastProgress = progress;
    if (!statusChanged) return;
    if (phase === "abrindo") {
      setText(this.status, "Abrindo a câmera…");
    } else if (phase === "pronto") {
      setText(this.status, "Pronto! Vamos voar.");
    } else if (!model.visible) {
      setText(this.status, `Não estou vendo ${UNSEEN[segment.key] ?? "você"}. Entre no quadro da câmera.`);
    } else {
      const done = Math.min(CALIBRATION_SECONDS, progress * CALIBRATION_SECONDS);
      setText(this.status, `Fique parado: ${done.toFixed(1).replace(".", ",")} de ${CALIBRATION_SECONDS} s`);
    }
  }
}
