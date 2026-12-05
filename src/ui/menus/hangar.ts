/** Hangar: aviões, cores, padrões (loja com pontos) e peças (melhorias com recursos). */

import {
  buyPart,
  chooseColor,
  choosePattern,
  choosePlane,
  failureMessage,
  partCost,
  patternOwned,
  patternPrice,
} from "../../app/economy";
import {
  MAX_PART_LEVEL,
  PLANE_COLORS,
  PLANE_MODELS,
  PLANE_PARTS,
  PLANE_PATTERNS,
  colorLabel,
  patternLabel,
} from "../../content";
import { SCREEN_SFX } from "../../audio/events";
import { planeColor, planePattern } from "../../save/profile";
import { h } from "../dom";
import { paperColor, patternBackground, planePreview } from "./art";
import { paintedPlane } from "./paintedArt";
import { MenuView, menuButton, resourceChips } from "./base";
import type { MenuHost } from "./base";

type Tab = "modelo" | "cor" | "padrao" | "pecas";
const TABS: readonly (readonly [Tab, string])[] = [
  ["modelo", "Aviões"],
  ["cor", "Cores"],
  ["padrao", "Padrões"],
  ["pecas", "Peças"],
];

export class HangarView extends MenuView {
  private tab: Tab = "modelo";

  constructor(host: MenuHost) {
    super(host, "hangar", "Hangar de papel", "vila", true);
  }

  override get editor(): boolean {
    return true;
  }

  protected render(): void {
    const profile = this.host.profile;
    const plane = profile.aviao;
    const color = planeColor(profile, plane);
    const pattern = planePattern(profile, plane);
    const modelName = PLANE_MODELS.find(([key]) => key === plane)?.[1] ?? plane;
    const paint = pattern !== "liso" ? patternLabel(pattern) : colorLabel(color);

    const preview = h(
      "div",
      { class: "hangar__previa" },
      paintedPlane({ model: plane, color, pattern }, profile.piloto, planePreview(plane, color, pattern)),
      h("strong", { class: "hangar__nome" }, modelName),
      h("span", { class: "hangar__tinta" }, paint),
      h("span", { class: "hangar__nota" }, "A forma muda; o controle é o mesmo."),
      h(
        "span",
        { class: "hangar__carteira", "data-pontos": String(profile.pontos) },
        `${profile.pontos.toLocaleString("pt-BR")} pontos`,
      ),
    );

    const tabs = h("div", { class: "abas", role: "tablist", "aria-label": "O que mudar" });
    for (const [key, label] of TABS) {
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

    let panel: HTMLElement;
    if (this.tab === "modelo") panel = this.models(plane);
    else if (this.tab === "cor") panel = this.colors(color);
    else if (this.tab === "padrao") panel = this.patterns(pattern);
    else panel = this.parts();

    this.content.replaceChildren(
      h("div", { class: "editor editor--hangar" }, preview, h("div", { class: "editor__escolhas" }, tabs, panel)),
      h(
        "div",
        { class: "menu__acoes" },
        menuButton("Voltar", () => this.host.go("vila"), { kind: "primario", foco: "voltar" }),
      ),
    );
  }

  private models(current: string): HTMLElement {
    const profile = this.host.profile;
    const grid = h("div", { class: "cartoes cartoes--avioes", role: "group", "aria-label": "Aviões" });
    for (const [key, label] of PLANE_MODELS) {
      const on = key === current;
      const button = h(
        "button",
        {
          class: on ? "cartao-opcao cartao-opcao--escolhido" : "cartao-opcao",
          type: "button",
          "aria-pressed": String(on),
          "data-foco": `aviao-${key}`,
          "data-sem-som": "",
        },
        paintedPlane(
          { model: key, color: planeColor(profile, key), pattern: planePattern(profile, key) },
          null,
          planePreview(key, planeColor(profile, key), planePattern(profile, key), "aviao aviao--mini"),
        ),
        h("span", {}, label),
      );
      button.addEventListener("click", () => {
        choosePlane(profile, key);
        this.picked();
      });
      grid.append(button);
    }
    return grid;
  }

  private colors(current: string): HTMLElement {
    const profile = this.host.profile;
    const grid = h("div", { class: "cartoes cartoes--cores", role: "group", "aria-label": "Cores" });
    for (const [key, label] of PLANE_COLORS) {
      const on = key === current;
      const swatch = h("span", { class: "amostra amostra--grande", "aria-hidden": "true" });
      swatch.style.background = paperColor(key);
      const button = h(
        "button",
        {
          class: on ? "cartao-opcao cartao-opcao--escolhido" : "cartao-opcao",
          type: "button",
          "aria-pressed": String(on),
          "data-foco": `cor-${key}`,
          "data-sem-som": "",
        },
        swatch,
        h("span", {}, label),
      );
      button.addEventListener("click", () => {
        chooseColor(profile, key);
        this.picked();
      });
      grid.append(button);
    }
    return grid;
  }

  private patterns(current: string): HTMLElement {
    const profile = this.host.profile;
    const grid = h("div", { class: "cartoes cartoes--padroes", role: "group", "aria-label": "Padrões" });
    for (const [key, label] of PLANE_PATTERNS) {
      const on = key === current;
      const price = patternPrice(profile, key);
      const swatch = h("span", { class: "amostra amostra--padrao", "aria-hidden": "true" });
      const bg = patternBackground(key);
      swatch.style.background = `${bg === "none" ? "" : `${bg}, `}#f7f1e3`;
      const tag = patternOwned(profile, key)
        ? ""
        : h("span", { class: "etiqueta-preco", "data-preco": String(price) }, `${price.toLocaleString("pt-BR")} pts`);
      const button = h(
        "button",
        {
          class: on ? "cartao-opcao cartao-opcao--escolhido" : "cartao-opcao",
          type: "button",
          "aria-pressed": String(on),
          "aria-label": price > 0 ? `${label}, ${price} pontos` : label,
          "data-foco": `padrao-${key}`,
          "data-sem-som": "",
        },
        swatch,
        h("span", {}, label),
        tag,
      );
      button.addEventListener("click", () => this.pickPattern(key));
      grid.append(button);
    }
    return grid;
  }

  private parts(): HTMLElement {
    const profile = this.host.profile;
    const list = h("ul", { class: "pecas" });
    for (const part of PLANE_PARTS) {
      const level = profile.pecas[part.key] ?? 0;
      const cost = partCost(profile, part.key);
      const maxed = level >= MAX_PART_LEVEL || cost === null;
      list.append(
        h(
          "li",
          { class: "peca", "data-peca": part.key },
          h(
            "div",
            { class: "peca__texto" },
            h("strong", {}, part.name),
            h("span", {}, part.description),
            h("span", { class: "peca__nivel" }, `Nível ${level} / ${MAX_PART_LEVEL}`),
          ),
          maxed ? h("span", { class: "peca__max" }, "Completa!") : resourceChips(profile.recursos, cost),
          maxed
            ? ""
            : menuButton("Instalar", () => this.install(part.key, part.name), {
                kind: "primario",
                foco: `peca-${part.key}`,
                silent: true,
              }),
        ),
      );
    }
    return h(
      "section",
      { class: "pecas-secao", "aria-label": "Peças do avião" },
      list,
      h(
        "p",
        { class: "menu__dica" },
        "Peças ajudam a conquistar a 3ª estrela; o controle é confortável desde o primeiro voo.",
      ),
    );
  }

  private picked(): void {
    this.host.sfx(SCREEN_SFX.selecao);
    this.host.save();
    this.refresh();
  }

  private pickPattern(key: string): void {
    const { result, bought } = choosePattern(this.host.profile, key);
    if (!result.ok) {
      this.host.notify(failureMessage(result, { patternKey: key }), "aviso");
      return;
    }
    if (bought) {
      this.host.sfx(SCREEN_SFX.compra);
      this.host.notify(`${patternLabel(key)} agora é seu!`, "ok");
    } else {
      this.host.sfx(SCREEN_SFX.selecao);
    }
    this.host.save();
    this.refresh();
  }

  private install(key: string, name: string): void {
    const result = buyPart(this.host.profile, key);
    if (!result.ok) {
      this.host.notify(failureMessage(result), "aviso");
      return;
    }
    this.host.sfx(SCREEN_SFX.compra);
    this.host.save();
    this.host.notify(`${name} instalada!`, "ok");
    this.refresh();
  }
}
