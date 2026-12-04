/**
 * Treino de mira: aprender a apontar para um alvo, esperar o anel de permanência completar e depois
 * afastar o cursor. Porte de DwellPracticeScene em dobramundo/scenes/tutorial.py.
 */

import type { MenuScreen } from "../../app/flow";
import { SCREEN_SFX } from "../../audio/events";
import { h, s } from "../dom";
import { MenuView, menuButton } from "./base";
import type { MenuHost } from "./base";

/** Segundos com o cursor fora do alvo que encerram o treino (0,35 s no Python). */
export const LEAVE_S = 0.35;
/** Folga ao redor do alvo, em px, para a saída contar (inflate(20, 20) do Python). */
export const TARGET_MARGIN = 20;

export type AimPhase = "aim" | "leave";

/** Mira pictográfica: anéis concêntricos, cruz e ponto central. */
function targetIcon(): SVGElement {
  return s(
    "svg",
    { viewBox: "0 0 64 64", class: "mira__icone", "aria-hidden": "true" },
    s("circle", { cx: 32, cy: 32, r: 27, class: "mira__anel-externo" }),
    s("circle", { cx: 32, cy: 32, r: 16, class: "mira__anel-interno" }),
    s("circle", { cx: 32, cy: 32, r: 5, class: "mira__centro" }),
    s("path", { d: "M20.5 32h23M32 20.5v23", class: "mira__cruz" }),
  );
}

export class AimPracticeView extends MenuView {
  /** Tela para onde o treino volta ao terminar (ou ao sair com Esc). */
  returnTo: MenuScreen = "preparacao";
  private phase: AimPhase = "aim";
  private exitTime = 0;
  private target: HTMLButtonElement | null = null;

  constructor(host: MenuHost) {
    super(host, "treino_mira", "Vamos treinar", null, true);
  }

  override get editor(): boolean {
    return true; // permanência dos editores, mais lenta (editor_dwell do Python)
  }

  get currentPhase(): AimPhase {
    return this.phase;
  }

  /** Abre o treino do começo, voltando depois a `back`. */
  open(back: MenuScreen): void {
    this.returnTo = back;
    this.phase = "aim";
    this.exitTime = 0;
    this.host.go("treino_mira");
  }

  override back(): void {
    this.finish();
  }

  /** O alvo foi acionado (clique, Enter ou permanência): agora é afastar o cursor. */
  private beginExit(): void {
    this.phase = "leave";
    this.exitTime = 0;
    this.host.sfx(SCREEN_SFX.estrela);
    this.refresh();
  }

  private finish(): void {
    this.host.go(this.returnTo);
  }

  override update(dt: number): void {
    if (this.phase !== "leave" || this.target === null) return;
    const pointer = this.host.pointer();
    const box = this.target.getBoundingClientRect();
    const inside =
      pointer !== null &&
      pointer[0] >= box.left - TARGET_MARGIN &&
      pointer[0] <= box.right + TARGET_MARGIN &&
      pointer[1] >= box.top - TARGET_MARGIN &&
      pointer[1] <= box.bottom + TARGET_MARGIN;
    if (pointer === null || inside) {
      this.exitTime = 0;
      return;
    }
    this.exitTime += dt;
    if (this.exitTime >= LEAVE_S) this.finish();
  }

  protected render(): void {
    const aiming = this.phase === "aim";
    this.setTitle("Vamos treinar");
    const target = menuButton("MIRE AQUI", () => this.beginExit(), {
      kind: "primario",
      foco: "alvo_treino",
      className: "botao--grande mira__alvo",
      disabled: !aiming,
      silent: true,
    });
    target.prepend(targetIcon());
    this.target = target;
    this.content.replaceChildren(
      h("p", { class: "menu__sub" }, "Sem voo e sem perder nada"),
      h(
        "p",
        { class: "mira__instrucao", role: "status", "aria-live": "polite" },
        aiming ? "Mire no alvo e espere o anel completar" : "Agora afaste o cursor do alvo",
      ),
      h("div", { class: aiming ? "mira__cena" : "mira__cena mira__cena--saida" }, target),
      h(
        "div",
        { class: "menu__acoes" },
        menuButton(aiming ? "Pular treino" : "Continuar", () => this.finish(), {
          kind: aiming ? "sec" : "primario",
          foco: aiming ? "pular" : "seguir",
        }),
      ),
    );
  }
}
