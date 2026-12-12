/** Tela do ensaio de voo: painel do passo, setas de apoio, "Muito bem!", botões e pausa (sobre o canvas). */

import { arrowPolygon, cueArrows, pointsAttr } from "../app/tutorialCue";
import type { ScreenPoint } from "../app/tutorialCue";
import type { PracticeStep, StepKind } from "../app/tutorialModel";
import { HEART_PATH, h, icon, s, setText } from "./dom";

export interface TutorialActions {
  onNext: () => void;
  onSkip: () => void;
  onBack: () => void;
  onResume: () => void;
}

/** Setas de cada passo (as da instrução e as grandes sobre a cena). */
const ARROWS: Readonly<Record<string, string>> = {
  move: "↑ ↓ ← →",
  collect: "→",
  up: "↑",
  down: "↓",
  side: "← →",
};

/** O que as setas precisam saber a cada quadro: passo, avião e alvo projetados na tela. */
export interface CueFrame {
  kind: StepKind;
  plane: ScreenPoint;
  target: ScreenPoint | null;
}

/** No máximo quatro setas ao mesmo tempo (passo "mover"). */
const MAX_ARROWS = 4;

export class TutorialView {
  readonly el: HTMLElement;
  private readonly counter: HTMLElement;
  private readonly title: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly glyph: HTMLElement;
  private readonly cue: HTMLElement;
  private readonly success: HTMLElement;
  private readonly guide: SVGElement;
  private readonly arrows = Array.from({ length: MAX_ARROWS }, () =>
    s("polygon", { class: "treino__guia-seta", visibility: "hidden" }),
  );
  private cueHidden = false;
  /** Último quadro desenhado nas setas e o que cada uma recebeu (null = escondida). */
  private readonly lastCue: number[] = [];
  private lastKind: StepKind | null = null;
  private readonly arrowPoints: (string | null)[] = this.arrows.map(() => null);
  private readonly actions: HTMLElement;
  private readonly pause: HTMLElement;
  private readonly back: HTMLButtonElement;
  private readonly resume: HTMLButtonElement;
  private readonly leave: HTMLButtonElement;

  constructor(private readonly handlers: TutorialActions) {
    this.counter = h("span", { class: "treino__contagem" });
    this.title = h("h2", { class: "treino__titulo", id: "treino-titulo" });
    this.hint = h("p", { class: "treino__dica" });
    this.glyph = h("span", { class: "treino__icone", "aria-hidden": "true" });
    this.cue = h("div", { class: "treino__seta", "aria-hidden": "true" });
    // Camada de apoio sobre a cena: segue o avião a cada quadro; o texto do passo já é anunciado no painel.
    this.guide = s(
      "svg",
      { class: "treino__guia", "aria-hidden": "true", focusable: "false", hidden: true },
      ...this.arrows,
    );
    this.success = h("div", { class: "treino__sucesso", role: "status", "aria-live": "polite", hidden: true });

    const lives = h("div", { class: "treino__vidas cartao", role: "img", "aria-label": "Treino: sem perder vidas" });
    lives.append(icon(HEART_PATH, "treino__coracao"), "Sem perder vidas");

    const painel = h(
      "div",
      { class: "treino__painel cartao" },
      h("div", { class: "treino__linha" }, this.counter, lives),
      this.glyph,
      h("div", { class: "treino__texto", "aria-live": "polite", "aria-atomic": "true" }, this.title, this.hint),
    );

    this.back = button("Voltar ao mapa", handlers.onBack, "sec", "mapa");
    const next = button("Seguir", handlers.onNext, "primario", "avancar");
    const skip = button("Pular treino", handlers.onSkip, "sec", "pular");
    this.actions = h("div", { class: "treino__acoes" }, this.back, next, skip);

    this.resume = button("Continuar", handlers.onResume, "primario", "continuar");
    this.leave = button("Voltar ao mapa", handlers.onBack, "sec", "mapa-pausa");
    this.pause = h(
      "div",
      {
        class: "tela treino__pausa voo-pausa",
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": "treino-pausa",
        hidden: true,
      },
      h(
        "div",
        { class: "painel" },
        h("h2", { id: "treino-pausa" }, "Treino pausado"),
        h("p", { class: "painel__dica" }, "P para continuar"),
        h("div", { class: "painel__botoes" }, this.resume, this.leave),
      ),
    );

    this.el = h(
      "div",
      { class: "treino", "data-tela": "treino", hidden: true },
      this.guide,
      this.cue,
      h("div", { class: "treino__cabecalho" }, painel, this.success),
      this.actions,
      this.pause,
    );
  }

  /** Mostra o passo (título, dica e setas). `backLabel` troca o destino do "Voltar". */
  setStep(step: PracticeStep, index: number, total: number, backLabel: string): void {
    setText(this.counter, `Treino · ${index + 1}/${total}`);
    setText(this.title, step.title);
    setText(this.hint, step.hint);
    setText(this.glyph, ARROWS[step.kind] ?? "");
    setText(this.cue, ARROWS[step.kind] ?? "");
    this.cue.dataset["passo"] = step.kind;
    this.el.dataset["passo"] = step.kind;
    setText(this.back, backLabel);
    setText(this.leave, backLabel);
  }

  /** Posiciona as setas a cada quadro. Sem projeção do avião, volta ao balão fixo. */
  setCue(frame: CueFrame | null): void {
    this.guide.toggleAttribute("hidden", this.cueHidden || frame === null);
    this.cue.hidden = this.cueHidden || frame !== null;
    if (frame === null || this.cueHidden) return;
    if (this.sameCue(frame)) return;
    const arrows = cueArrows(frame.kind, frame.plane, frame.target);
    this.arrows.forEach((shape, i) => {
      const arrow = arrows[i];
      const points = arrow === undefined ? null : pointsAttr(arrowPolygon(arrow));
      if (points === this.arrowPoints[i]) return;
      if (points === null) {
        shape.setAttribute("visibility", "hidden");
      } else {
        shape.setAttribute("points", points);
        if (this.arrowPoints[i] === null) shape.removeAttribute("visibility");
      }
      this.arrowPoints[i] = points;
    });
  }

  /** Compara o quadro com o último desenhado e guarda o novo; true quando nada mudou. */
  private sameCue(frame: CueFrame): boolean {
    const { plane, target } = frame;
    const last = this.lastCue;
    const same =
      frame.kind === this.lastKind &&
      last.length === (target === null ? 4 : 8) &&
      last[0] === plane.x &&
      last[1] === plane.y &&
      last[2] === plane.scale &&
      last[3] === plane.ui &&
      (target === null ||
        (last[4] === target.x && last[5] === target.y && last[6] === target.scale && last[7] === target.ui));
    if (same) return true;
    this.lastKind = frame.kind;
    last.length = 0;
    last.push(plane.x, plane.y, plane.scale, plane.ui);
    if (target !== null) last.push(target.x, target.y, target.scale, target.ui);
    return false;
  }

  /** As setas somem enquanto o "Muito bem!" aparece. */
  setSuccess(on: boolean): void {
    this.success.hidden = !on;
    this.cueHidden = on;
    this.cue.hidden = on;
    if (on) this.guide.setAttribute("hidden", "");
    setText(this.success, on ? "Muito bem!" : "");
  }

  setPaused(paused: boolean): void {
    this.pause.hidden = !paused;
    this.actions.hidden = paused;
    this.el.dataset["pausado"] = String(paused);
    if (paused) this.resume.focus();
  }

  show(visible: boolean): void {
    this.el.hidden = !visible;
    if (visible) {
      this.pause.hidden = true;
      this.actions.hidden = false;
      this.el.dataset["pausado"] = "false";
    }
  }
}

function button(label: string, onClick: () => void, kind: "primario" | "sec", foco: string): HTMLButtonElement {
  const el = h(
    "button",
    { class: kind === "primario" ? "botao" : "botao botao--sec", type: "button", "data-foco": foco },
    label,
  );
  el.addEventListener("click", onClick);
  return el;
}
