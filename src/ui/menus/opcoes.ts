/** Opções em abas: controle, som e imagem, acessibilidade e supervisor. */

import {
  adjustNumber,
  applyCalmPreset,
  applyVisiblePreset,
  flightLimitLabel,
  nextFlightLimit,
  nextChallengeSeed,
  challengeLabel,
  percentText,
  steppedControl,
  toggleOption,
} from "../../app/optionsModel";
import type { BooleanOption, NumberOption } from "../../app/optionsModel";
import { SCREEN_SFX } from "../../audio/events";
import { PROFILE_SLOT_LIMIT } from "../../save/store";
import { h } from "../dom";
import { ControlPicker, controlLabel } from "../controle";
import { formatDuration } from "../result";
import { MenuView, menuButton } from "./base";
import type { MenuHost } from "./base";

type Tab = "controle" | "som" | "acessibilidade" | "supervisor";
const TABS: readonly (readonly [Tab, string])[] = [
  ["controle", "Controle"],
  ["som", "Som e imagem"],
  ["acessibilidade", "Acessibilidade"],
  ["supervisor", "Supervisor"],
];

const HISTORY_SHOWN = 10;

function dateText(value: string | number | undefined): string {
  if (typeof value !== "string") return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export class OptionsView extends MenuView {
  private tab: Tab = "controle";
  private villageTab: Tab = "controle";
  private onBack: (() => void) | null = null;
  private picker?: ControlPicker;

  constructor(host: MenuHost) {
    super(host, "opcoes", "Opções", "vila", true);
  }

  openPaused(onBack: () => void): void {
    this.villageTab = this.tab;
    this.onBack = onBack;
    this.tab = "controle";
    this.show(true);
  }

  override back(): void {
    if (this.onBack) this.onBack();
    else super.back();
  }

  override show(visible: boolean): void {
    if (!visible && this.onBack) {
      this.onBack = null;
      this.tab = this.villageTab;
    }
    super.show(visible);
  }

  protected render(): void {
    const tabs = h("div", { class: "abas", role: "tablist", "aria-label": "Tipos de opção" });
    for (const [key, label] of TABS) {
      if (this.onBack && key === "supervisor") continue;
      const on = key === this.tab;
      const tab = h(
        "button",
        {
          class: on ? "aba aba--ativa" : "aba",
          type: "button",
          role: "tab",
          "aria-selected": String(on),
          "data-foco": `aba-${key}`,
        },
        label,
      );
      tab.addEventListener("click", () => {
        this.tab = key;
        this.refresh();
      });
      tabs.append(tab);
    }
    const panel = h("div", { class: "opcoes", role: "tabpanel" });
    if (this.tab === "controle") this.controlTab(panel);
    else if (this.tab === "som") this.soundTab(panel);
    else if (this.tab === "acessibilidade") this.accessibilityTab(panel);
    else this.supervisorTab(panel);
    this.content.replaceChildren(
      tabs,
      panel,
      h(
        "div",
        { class: "menu__acoes" },
        menuButton(this.onBack ? "Voltar à pausa" : "Voltar", () => this.back(), { kind: "primario", foco: "voltar" }),
      ),
    );
  }

  // ----------------------------------------------------------- linhas
  private stepper(
    label: string,
    value: string,
    foco: string,
    change: (direction: -1 | 1) => void,
    hint = "",
  ): HTMLElement {
    const minus = menuButton("−", () => change(-1), { foco: `${foco}-`, className: "botao--passo", silent: true });
    const plus = menuButton("+", () => change(1), { foco: `${foco}+`, className: "botao--passo", silent: true });
    minus.setAttribute("aria-label", `Diminuir ${label}`);
    plus.setAttribute("aria-label", `Aumentar ${label}`);
    return h(
      "div",
      { class: "linha", role: "group", "aria-label": label },
      h("span", { class: "linha__rotulo" }, label, hint === "" ? "" : h("small", {}, hint)),
      minus,
      h("output", { class: "linha__valor", "data-opcao": foco }, value),
      plus,
    );
  }

  private toggle(label: string, name: BooleanOption, hint = ""): HTMLElement {
    const on = this.host.profile.opcoes[name];
    const button = h(
      "button",
      {
        class: on ? "botao botao--sec botao--chave botao--escolhido" : "botao botao--sec botao--chave",
        type: "button",
        role: "switch",
        "aria-label": label,
        "aria-checked": String(on),
        "data-foco": `chave-${name}`,
        "data-sem-som": "",
      },
      on ? "Ligado" : "Desligado",
    );
    button.addEventListener("click", () => {
      toggleOption(this.host.profile.opcoes, name);
      if (name === "telaCheia") this.host.setFullscreen(this.host.profile.opcoes.telaCheia);
      this.changed();
    });
    return h(
      "div",
      { class: "linha" },
      h("span", { class: "linha__rotulo" }, label, hint === "" ? "" : h("small", {}, hint)),
      button,
    );
  }

  private number(label: string, name: NumberOption, format: (value: number) => string, hint = ""): HTMLElement {
    return this.stepper(
      label,
      format(this.host.profile.opcoes[name]),
      name,
      (direction) => {
        adjustNumber(this.host.profile.opcoes, name, direction);
        if (name.startsWith("volume")) this.host.sfx(SCREEN_SFX.foco);
        this.changed();
      },
      hint,
    );
  }

  private changed(): void {
    this.host.optionsChanged();
    this.refresh();
  }

  // ------------------------------------------------------------ abas
  private controlTab(panel: HTMLElement): void {
    const seconds = (value: number): string => `${value.toFixed(2).replace(".", ",").replace(/0$/, "")} s`;
    if (this.onBack) {
      this.picker ??= new ControlPicker((key) => this.host.selectControl(key), "pausa-controle-titulo");
      this.picker.select(this.host.controlKey);
      panel.append(this.picker.el);
    } else {
      panel.append(
        this.stepper("Segmento de controle", controlLabel(this.host.controlKey), "segmento", (direction) => {
          this.host.selectControl(steppedControl(this.host.controlKey, direction));
          this.refresh();
        }),
      );
    }
    panel.append(
      this.number(
        "Sensibilidade",
        "sensibilidade",
        (v) => `${v.toFixed(1).replace(".", ",")}x`,
        "Alcance do movimento",
      ),
      this.stepper(
        "Controle do avião",
        this.host.profile.opcoes.controlePosicao ? "Posição" : "Velocidade",
        "posicao",
        () => {
          toggleOption(this.host.profile.opcoes, "controlePosicao");
          this.changed();
        },
        "Posição: o corpo mostra onde o avião fica. Velocidade: para onde ele vai.",
      ),
      this.toggle("Trocar cima e baixo", "inverterVertical"),
      this.toggle("Trocar esquerda e direita", "inverterHorizontal"),
      this.number("Permanência nos botões", "permanencia", seconds, "Tempo parado sobre o botão"),
    );
    if (this.onBack) return;
    panel.append(
      this.number("Permanência nos editores", "permanenciaEditor", seconds, "Piloto e hangar, mais devagar"),
      h(
        "div",
        { class: "menu__acoes" },
        menuButton("Rever voo", () => this.host.practiceFlight("opcoes"), { foco: "treino" }),
        menuButton("Mirar", () => this.host.practiceAim("opcoes"), { foco: "dwell_treino" }),
      ),
    );
  }

  private soundTab(panel: HTMLElement): void {
    panel.append(
      this.number("Volume geral", "volumeGeral", percentText),
      this.number("Música", "volumeMusica", percentText),
      this.number("Efeitos", "volumeEfeitos", percentText),
      this.toggle("Silêncio", "silencio", "Desliga todo o som"),
      this.toggle("Tela cheia", "telaCheia"),
    );
  }

  private accessibilityTab(panel: HTMLElement): void {
    panel.append(
      this.toggle("Alto contraste", "altoContraste", "Cores fortes e contornos grossos"),
      this.toggle("Efeitos fortes", "efeitosFortes", "Clarão e tremor na batida"),
      this.toggle("Reduzir movimento", "reduzirMovimento", "Menos animação nas telas"),
    );
    const actions = h("div", { class: "menu__acoes" });
    if (!this.onBack) {
      panel.append(this.toggle("Abertura automática", "aberturaAutomatica"));
      actions.append(
        menuButton(
          "Ajuste calmo",
          () => {
            applyCalmPreset(this.host.profile.opcoes);
            this.host.notify("Ajuste calmo salvo.", "ok");
            this.changed();
          },
          { foco: "calmo", silent: true },
        ),
      );
    }
    actions.append(
      menuButton(
        "Mais visível",
        () => {
          applyVisiblePreset(this.host.profile.opcoes);
          this.host.notify("Mais visível salvo.", "ok");
          this.changed();
        },
        { foco: "visivel", silent: true },
      ),
    );
    panel.append(actions);
  }

  private supervisorTab(panel: HTMLElement): void {
    const o = this.host.profile.opcoes;
    panel.append(
      this.toggle("Modo exploração", "modoExploracao", "Sem eliminação; as batidas contam"),
      this.toggle("Com apoio", "assistenciaPrevisivel", "5 vidas e proteção maior depois da batida"),
      this.stepper(
        "Limite de voo",
        flightLimitLabel(o.limiteVooS),
        "limite",
        () => {
          o.limiteVooS = nextFlightLimit(o.limiteVooS);
          this.changed();
        },
        "Toque para mudar",
      ),
      this.stepper(
        "Desafio",
        challengeLabel(o.sementeDesafio),
        "desafio",
        () => {
          o.sementeDesafio = nextChallengeSeed(o.sementeDesafio);
          this.changed();
        },
        "Próximo desafio · a região vem do mapa",
      ),
      h(
        "div",
        { class: "menu__acoes" },
        menuButton("Exportar este piloto", () => void this.exportCurrent(), { foco: "exportar", silent: true }),
      ),
      h(
        "p",
        { class: "menu__dica" },
        `Importar um piloto: na tela "Trocar de piloto" (até ${PROFILE_SLOT_LIMIT} pilotos).`,
      ),
      this.history(),
    );
  }

  private async exportCurrent(): Promise<void> {
    const id = this.host.profileId;
    if (id !== null) await this.host.exportProfile(id);
  }

  private history(): HTMLElement {
    const entries = this.host.profile.historico.slice(-HISTORY_SHOWN).reverse();
    const list = h("ol", { class: "historico", "aria-label": "Últimos voos" });
    for (const entry of entries) {
      const stars = Number(entry["estrelas"] ?? 0);
      const text = [
        dateText(entry["data"]),
        String(entry["fase"] ?? ""),
        String(entry["modo"] ?? ""),
        `${stars} ${stars === 1 ? "estrela" : "estrelas"}`,
        `${Number(entry["pontos"] ?? 0).toLocaleString("pt-BR")} pontos`,
        formatDuration(Number(entry["duracao_s"] ?? 0)),
      ]
        .filter((part) => part !== "")
        .join(" · ");
      list.append(h("li", {}, text));
    }
    return h(
      "section",
      { class: "historico-secao" },
      h("h3", {}, "Histórico de voos"),
      entries.length === 0 ? h("p", { class: "menu__dica" }, "Ainda não há voos.") : list,
    );
  }
}
