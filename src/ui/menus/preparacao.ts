/** Preparação do voo: ritmo (Normal ou Difícil), controle e decolagem. */

import "./viagem.css";
import { BIOMES } from "../../content";
import { KEYBOARD_CONTROL } from "../../app/bodyHub";
import { challengeLabel } from "../../app/optionsModel";
import { challengeThemeFor } from "../../rules/challenges";
import { MODE_LABELS } from "../../save/profile";
import { ControlPicker } from "../controle";
import { h, icon, setText } from "../dom";
import { MenuView, menuButton } from "./base";
import type { MenuHost } from "./base";
import { travelArt } from "./mapa";

const MODE_NOTES: Readonly<Record<string, string>> = {
  normal: "Voo calmo, com ajuda no início.",
  dificil: "Voo mais rápido.",
};

const HAND =
  "M6 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v8c0 9-10 9-13 4l-3-6q0-3 4 0Z";
const CONTROL_ICONS: Readonly<Record<string, string>> = {
  [KEYBOARD_CONTROL]: "M2 5h20v14H2zM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8",
  pes: "M4 13C0 2 10 0 10 8l-1 5ZM5 16h4v1a2 2 0 0 1-4 0ZM15 16l-1-5c0-8 10-6 6 5ZM15 19h4v1a2 2 0 0 1-4 0Z",
  tronco_pe: "M9.5 4a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0ZM5 14l2-5h10l2 5M9 10v5l-1 7M15 10v5l1 7M9 15h6",
  tronco_sentado: "M7.5 4a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0ZM10 9v5h7l2 7M5 8v10h9M6 18v4",
  mao_esquerda: HAND,
  mao_direita: HAND,
  cabeca: "M6 15a8 8 0 1 1 14-5l2 4h-3v4h-5v4H6ZM15 10h.1M9 13q-3-4 1-3",
};

export class PreparationView extends MenuView {
  private readonly picker: ControlPicker;
  private readonly error: HTMLElement;

  constructor(host: MenuHost) {
    super(host, "preparacao", "Preparar o voo", "mapa", true);
    this.picker = new ControlPicker((key) => host.selectControl(key));
    for (const button of this.picker.el.querySelectorAll("button")) {
      const key = button.dataset["controle"];
      if (key === undefined) continue;
      button.dataset["foco"] = `controle-${key}`;
      const path = CONTROL_ICONS[key];
      if (path) button.prepend(icon(path, "viagem__icone"));
      if (key === KEYBOARD_CONTROL) button.after(h("span", { class: "preparo__camera" }, "Ou jogue com a câmera"));
    }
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
    return h("p", { class: "preparo__desafio", "data-desafio": String(seed) }, text);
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
    const takeOff = menuButton("Decolar", () => this.host.takeOff(), {
      kind: "primario",
      foco: "decolar",
      className: "botao--grande preparo__decolar",
      silent: true,
    });
    takeOff.prepend(icon("M2 10L22 2l-7 20-4-8-9-4ZM11 14 22 2M11 14l-2 6 4-3", "viagem__icone"));
    const aim = menuButton("Mirar", () => this.host.practiceAim("preparacao"), {
      foco: "mirar",
      title: "Treinar a mira",
    });
    aim.prepend(icon("M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0ZM12 1v6m0 10v6M1 12h6m10 0h6M12 12h.1", "viagem__icone"));
    const keyboard = this.host.controlKey === KEYBOARD_CONTROL;
    this.content.replaceChildren(
      h(
        "div",
        { class: "preparo" },
        h(
          "div",
          { class: "preparo__destino" },
          travelArt(this.host.biomeKey),
          h(
            "div",
            {},
            biome === undefined ? "" : h("p", {}, "Destino: ", h("strong", {}, `${biome.city} · ${biome.name}`)),
            this.challengeNote(),
          ),
        ),
        h(
          "section",
          { class: "preparo__ritmo" },
          h("h3", { class: "controle__titulo" }, "Ritmo"),
          modes,
          h("p", {}, MODE_NOTES[profile.modo] ?? ""),
        ),
        h(
          "div",
          { class: "preparo__controle" },
          this.picker.el,
          this.error,
          h(
            "p",
            { class: "preparo__dica" },
            keyboard ? "Use as setas, WASD, o mouse ou o toque." : "Mova a parte do corpo escolhida para pilotar.",
            " Para pausar, use P ou Esc.",
          ),
        ),
      ),
      h(
        "div",
        { class: "menu__acoes" },
        takeOff,
        aim,
        menuButton("Voltar ao mapa", () => this.host.go("mapa"), { foco: "voltar", className: "viagem__voltar" }),
      ),
    );
  }
}
