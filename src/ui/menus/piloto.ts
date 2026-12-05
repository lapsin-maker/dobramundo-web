/** Editor do piloto: páginas de opções com prévia, "Surpresa!" e "Pronto!". */

import { chooseOption, PILOT_PAGES, selectedValue, shuffleLook } from "../../app/pilotModel";
import { SCREEN_SFX } from "../../audio/events";
import { h } from "../dom";
import { pilotPortrait } from "./art";
import { paintedPilot } from "./paintedArt";
import { MenuView, menuButton } from "./base";
import type { MenuHost } from "./base";

export class PilotView extends MenuView {
  private page = "pele";

  constructor(host: MenuHost) {
    super(host, "piloto", "Piloto", "vila");
  }

  override get editor(): boolean {
    return true;
  }

  private get firstTime(): boolean {
    return !this.host.profile.pilotoMontado;
  }

  /** Esc fecha o editor, como "Pronto!". */
  override back(): void {
    this.finish();
  }

  protected render(): void {
    const profile = this.host.profile;
    const look = profile.piloto;
    this.setTitle(this.firstTime ? "Monte o seu piloto" : "Piloto");

    const tabs = h("div", { class: "abas", role: "tablist", "aria-label": "O que mudar" });
    for (const page of PILOT_PAGES) {
      const on = page.field === this.page;
      const tab = h(
        "button",
        {
          class: on ? "aba aba--ativa" : "aba",
          type: "button",
          role: "tab",
          "aria-selected": String(on),
          "data-foco": `aba-${page.field}`,
        },
        page.label,
      );
      tab.addEventListener("click", () => {
        this.page = page.field;
        this.refresh();
      });
      tabs.append(tab);
    }

    const current = PILOT_PAGES.find((p) => p.field === this.page) ?? PILOT_PAGES[0];
    const grid = h("div", { class: "opcoes-grade", role: "group", "aria-label": current?.label ?? "" });
    const selected = selectedValue(look, this.page);
    for (const option of current?.options ?? []) {
      const on = option.key === selected;
      const swatch =
        option.color === null
          ? ""
          : h("span", { class: "amostra", style: `background:rgb(${option.color.join(",")})`, "aria-hidden": "true" });
      const button = h(
        "button",
        {
          class: on ? "botao botao--sec botao--opcao botao--escolhido" : "botao botao--sec botao--opcao",
          type: "button",
          "aria-pressed": String(on),
          "data-foco": `op-${option.key}`,
          "data-sem-som": "",
        },
        swatch,
        option.label,
      );
      button.addEventListener("click", () => this.choose(option.key));
      grid.append(button);
    }

    const preview = paintedPilot(look, h("div", { class: "piloto-previa" }, pilotPortrait(look)));
    this.content.replaceChildren(
      h("div", { class: "editor" }, preview, h("div", { class: "editor__escolhas" }, tabs, grid)),
      h(
        "div",
        { class: "menu__acoes" },
        menuButton("Surpresa!", () => this.shuffle(), { foco: "surpresa", silent: true }),
        menuButton(this.firstTime ? "Pronto!" : "Voltar", () => this.finish(), { kind: "primario", foco: "pronto" }),
      ),
    );
  }

  private choose(value: string): void {
    chooseOption(this.host.profile.piloto, this.page, value);
    this.host.sfx(SCREEN_SFX.selecao);
    this.host.save();
    this.refresh();
  }

  private shuffle(): void {
    shuffleLook(this.host.profile.piloto);
    this.host.sfx(SCREEN_SFX.powerup);
    this.host.save();
    this.refresh();
  }

  private finish(): void {
    this.host.finishPilot();
  }
}
