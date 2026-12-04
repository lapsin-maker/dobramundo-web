/** Preparação do voo: ritmo (Normal ou Difícil), controle e decolagem. */

import { BIOMES } from "../../content";
import { challengeLabel } from "../../app/optionsModel";
import { challengeThemeFor } from "../../rules/challenges";
import { MODE_LABELS } from "../../save/profile";
import { ControlPicker } from "../controle";
import { h, setText } from "../dom";
import { MenuView, menuButton } from "./base";
import type { MenuHost } from "./base";

const MODE_NOTES: Readonly<Record<string, string>> = {
  normal: "Ritmo calmo, com apoio de abertura.",
  dificil: "Ritmo rápido.",
};

export class PreparationView extends MenuView {
  private readonly picker: ControlPicker;
  private readonly error: HTMLElement;

  constructor(host: MenuHost) {
    super(host, "preparacao", "Preparar o voo", "mapa", true);
    this.picker = new ControlPicker((key) => host.selectControl(key));
    this.error = h("p", { id: "erro-camera", class: "capa__erro", role: "alert", hidden: true });
  }

  /** Mensagem sobre a câmera (vazia esconde). */
  setError(text: string): void {
    setText(this.error, text);
    this.error.hidden = text === "";
  }

  /** Desafio escolhido pelo supervisor (nada no voo aleatório): tema da região e semente. */
  private challengeNote(): HTMLElement | string {
    const seed = this.host.profile.opcoes.sementeDesafio;
    if (seed === 0) return "";
    const theme = challengeThemeFor(this.host.biomeKey, seed);
    const text = theme === null ? challengeLabel(seed) : `${theme.title} · ${challengeLabel(seed)}`;
    return h("p", { class: "menu__dica", "data-desafio": String(seed) }, text);
  }

  protected render(): void {
    const profile = this.host.profile;
    const biome = BIOMES[this.host.biomeKey];
    this.picker.select(this.host.controlKey);
    const modes = h("div", { class: "controle__opcoes", role: "group", "aria-label": "Ritmo do voo" });
    for (const mode of ["normal", "dificil"]) {
      modes.append(
        menuButton(MODE_LABELS[mode] ?? mode, () => this.host.chooseMode(mode), {
          pressed: profile.modo === mode,
          foco: `modo-${mode}`,
          className: "botao--opcao",
        }),
      );
    }
    this.content.replaceChildren(
      h("p", { class: "menu__sub" }, biome === undefined ? "" : `Destino: ${biome.city} · ${biome.name}`),
      this.challengeNote(),
      h(
        "section",
        { class: "controle" },
        h("h3", { class: "controle__titulo" }, "Ritmo"),
        modes,
        h("p", { class: "menu__dica" }, MODE_NOTES[profile.modo] ?? ""),
      ),
      this.picker.el,
      this.error,
      h(
        "ul",
        { class: "capa__teclas", "aria-label": "Controles" },
        h("li", {}, "Setas ou W A S D movem o avião"),
        h("li", {}, "Ou aponte com o mouse sobre a tela"),
        h("li", {}, "Ou use a câmera: escolha uma parte do corpo acima (a câmera é opcional)"),
        h("li", {}, "P ou Esc pausam"),
      ),
      h(
        "div",
        { class: "menu__acoes" },
        menuButton("Decolar", () => this.host.takeOff(), {
          kind: "primario",
          foco: "decolar",
          className: "botao--grande",
          silent: true,
        }),
        menuButton("Mirar", () => this.host.practiceAim("preparacao"), { foco: "mirar" }),
        menuButton("Voltar ao mapa", () => this.host.go("mapa"), { foco: "voltar" }),
      ),
    );
  }
}
