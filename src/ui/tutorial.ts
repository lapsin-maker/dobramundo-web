/** Tela do ensaio de voo: painel do passo, setas de apoio, "Muito bem!", botões e pausa (sobre o canvas). */

import type { PracticeStep } from "../app/tutorialModel";
import { HEART_PATH, h, icon, setText } from "./dom";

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

export class TutorialView {
  readonly el: HTMLElement;
  private readonly counter: HTMLElement;
  private readonly title: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly glyph: HTMLElement;
  private readonly cue: HTMLElement;
  private readonly success: HTMLElement;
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
    this.success = h("div", { class: "treino__sucesso", role: "status", "aria-live": "polite", hidden: true });

    const lives = h("div", { class: "treino__vidas cartao", role: "img", "aria-label": "Treino: sem perder vidas" });
    for (let i = 0; i < 3; i++) lives.append(icon(HEART_PATH, "treino__coracao"));

    const painel = h(
      "div",
      { class: "treino__painel cartao" },
      this.glyph,
      h("div", { class: "treino__texto" }, this.counter, this.title, this.hint),
    );

    this.back = button("Voltar ao mapa", handlers.onBack, "sec", "mapa");
    const next = button("Seguir", handlers.onNext, "sec", "avancar");
    const skip = button("Pular treino", handlers.onSkip, "sec", "pular");
    this.actions = h("div", { class: "treino__acoes" }, this.back, next, skip);

    this.resume = button("Continuar", handlers.onResume, "primario", "continuar");
    this.leave = button("Voltar ao mapa", handlers.onBack, "sec", "mapa-pausa");
    this.pause = h(
      "div",
      {
        class: "tela treino__pausa",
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
      painel,
      lives,
      this.cue,
      this.success,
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

  /** "Muito bem!" enquanto o passo cumprido é reconhecido (as setas somem). */
  setSuccess(on: boolean): void {
    this.success.hidden = !on;
    this.cue.hidden = on;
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
