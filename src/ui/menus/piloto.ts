/** Oficina do piloto e controles compartilhados com o hangar. */

import "./oficina.css";
import { chooseOption, PILOT_PAGES, selectedValue, shuffleLook, UNSELECTED } from "../../app/pilotModel";
import type { PilotPage } from "../../app/pilotModel";
import { SCREEN_SFX } from "../../audio/events";
import { h, icon } from "../dom";
import { artUrl } from "./aquarela";
import { pilotPortrait } from "./art";
import { paintedPilot } from "./paintedArt";
import { MenuView, menuButton } from "./base";
import type { MenuHost } from "./base";

/** Trocar de aba não refaz a aquarela nem desloca o foco do botão. */
export function workshopTabs<T extends { field: string; label: string }>(
  id: string,
  entries: readonly T[],
  current: T["field"],
  choices: (entry: T) => HTMLElement,
): HTMLElement {
  const tabs = h("div", { class: "abas", role: "tablist", "aria-label": "O que mudar" });
  const panel = h("div", { class: "oficina__opcoes", id: `${id}-opcoes`, role: "tabpanel" });
  const buttons = entries.map((entry, index) => {
    const { field: key, label } = entry;
    const tab = h(
      "button",
      {
        class: "aba",
        type: "button",
        id: `${id}-${key}`,
        role: "tab",
        "aria-controls": panel.id,
        "data-foco": `aba-${key}`,
      },
      label,
    );
    const activate = (): void => {
      current = key;
      panel.setAttribute("aria-labelledby", tab.id);
      panel.replaceChildren(choices(entry));
      tab.tabIndex = 0;
      tab.classList.add("aba--ativa");
      tab.setAttribute("aria-selected", "true");
    };
    if (key === current) activate();
    else {
      tab.tabIndex = -1;
      tab.setAttribute("aria-selected", "false");
    }
    tab.addEventListener("click", () => {
      if (key === current) return;
      const previous = tabs.querySelector<HTMLButtonElement>(".aba--ativa");
      if (previous) {
        previous.tabIndex = -1;
        previous.classList.remove("aba--ativa");
        previous.setAttribute("aria-selected", "false");
      }
      activate();
    });
    tab.addEventListener("keydown", (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      let next: number;
      if (event.key === "ArrowRight") next = (index + 1) % buttons.length;
      else if (event.key === "ArrowLeft") next = (index + buttons.length - 1) % buttons.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = buttons.length - 1;
      else return;
      event.preventDefault();
      buttons[next]?.focus();
      buttons[next]?.click();
    });
    return tab;
  });
  tabs.append(...buttons);
  return h("div", { class: "editor__escolhas" }, tabs, panel);
}

export class PilotView extends MenuView {
  private page = "pele";

  constructor(host: MenuHost) {
    super(host, "piloto", "Piloto", "vila", true);
    this.el.classList.add("oficina");
    this.el.style.setProperty("--oficina-cena", `url("${artUrl("fundo_amazonia")}")`);
  }

  override get editor(): boolean {
    return true;
  }

  private get firstTime(): boolean {
    return !this.host.profile.pilotoMontado;
  }

  /** Esc fecha o editor, como "Pronto!". */
  override back(): void {
    this.host.finishPilot();
  }

  protected render(): void {
    const look = this.host.profile.piloto;
    this.setTitle(this.firstTime ? "Monte o seu piloto" : "Piloto");
    const preview = h(
      "div",
      { class: "oficina__arte", role: "img", "aria-label": "Prévia do piloto" },
      paintedPilot(look, h("div", { class: "piloto-previa" }, pilotPortrait(look))),
    );
    const choices = workshopTabs(this.heading.id, PILOT_PAGES, this.page, (page) => {
      this.page = page.field;
      return this.options(page);
    });
    const shuffle = menuButton("Surpresa!", () => this.shuffle(), { foco: "surpresa", silent: true });
    shuffle.prepend(
      icon(
        "M10 0l2.5 7.5L20 10l-7.5 2.5L10 20l-2.5-7.5L0 10l7.5-2.5ZM19 14l1.5 3.5L24 19l-3.5 1.5L19 24l-1.5-3.5L14 19l3.5-1.5Z",
        "oficina__brilho",
      ),
    );
    const finish = menuButton(this.firstTime ? "Pronto!" : "Voltar", () => this.back(), {
      kind: "primario",
      foco: "pronto",
    });
    this.content.replaceChildren(
      h("div", { class: "editor" }, preview, choices),
      h("div", { class: "menu__acoes" }, shuffle, finish),
    );
  }

  private options(page: PilotPage): HTMLElement {
    const look = this.host.profile.piloto;
    const grid = h("div", { class: "opcoes-grade", role: "group", "aria-label": page.label, "data-campo": page.field });
    const selected = selectedValue(look, page.field);
    for (const option of page.options) {
      const button = menuButton(option.label, () => this.choose(option.key), {
        className: "botao--opcao",
        pressed: option.key === selected,
        foco: `op-${option.key}`,
        silent: true,
      });
      if (option.key === UNSELECTED) button.classList.add("oficina__depois");
      else if (option.color !== null) {
        const sample = h("span", { class: "amostra", "aria-hidden": "true" });
        sample.style.backgroundColor = `rgb(${option.color.join(",")})`;
        button.prepend(sample);
      }
      grid.append(button);
    }
    if (page.field === "cor_cabelo" && look.cabelo === UNSELECTED) {
      grid.append(h("p", { class: "oficina__dica" }, "Escolha um cabelo para ver a cor."));
    }
    return grid;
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
}
