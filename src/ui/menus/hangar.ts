/** Hangar: aviões, cores, padrões (loja com pontos) e peças (melhorias com recursos). */

import "./oficina.css";
import {
  buyPart,
  chooseColor,
  choosePattern,
  choosePlane,
  failureMessage,
  partCost,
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
import { artUrl } from "./aquarela";
import { paperColor, patternBackground, planePreview } from "./art";
import { paintedPlane } from "./paintedArt";
import { MenuView, menuButton, resourceChips } from "./base";
import type { MenuHost } from "./base";
import { workshopTabs } from "./piloto";

const TABS = [
  { field: "modelo", label: "Aviões" },
  { field: "cor", label: "Cores" },
  { field: "padrao", label: "Padrões" },
  { field: "pecas", label: "Peças" },
] as const;
type Tab = (typeof TABS)[number]["field"];
const PATTERNS_PER_PAGE = 9;

export class HangarView extends MenuView {
  private tab: Tab = "modelo";

  constructor(host: MenuHost) {
    super(host, "hangar", "Hangar de papel", "vila", true);
    this.el.classList.add("oficina");
    this.el.style.setProperty("--oficina-cena", `url("${artUrl("fundo_caatinga")}")`);
  }

  override get editor(): boolean {
    return true;
  }

  protected render(): void {
    const choices = workshopTabs(this.heading.id, TABS, this.tab, ({ field }) => {
      this.tab = field;
      const profile = this.host.profile;
      const plane = profile.aviao;
      if (field === "pecas") return this.parts();
      if (field === "padrao") return this.patterns(planePattern(profile, plane));
      const models = field === "modelo";
      return h(
        "div",
        { class: "hangar__folha" },
        models ? this.models(plane) : this.colors(planeColor(profile, plane)),
        h(
          "p",
          { class: "oficina__dica hangar__nota" },
          models ? "Todos os aviões têm o mesmo controle." : "Ao escolher uma cor, o papel volta a ser liso.",
        ),
      );
    });
    this.content.replaceChildren(
      h("div", { class: "editor editor--hangar" }, this.preview(), choices),
      h(
        "div",
        { class: "menu__acoes" },
        menuButton("Voltar", () => this.back(), { kind: "primario", foco: "voltar" }),
      ),
    );
  }

  private preview(): HTMLElement {
    const profile = this.host.profile;
    const plane = profile.aviao;
    const color = planeColor(profile, plane);
    const pattern = planePattern(profile, plane);
    const modelName = PLANE_MODELS.find(([key]) => key === plane)?.[1] ?? plane;
    const paint = pattern === "liso" ? colorLabel(color) : `${colorLabel(color)} · ${patternLabel(pattern)}`;
    return h(
      "div",
      { class: "hangar__previa" },
      h(
        "div",
        { class: "oficina__arte" },
        h(
          "div",
          { class: "hangar__dobradura" },
          paintedPlane({ model: plane, color, pattern }, profile.piloto, planePreview(plane, color, pattern)),
        ),
      ),
      h(
        "div",
        { class: "hangar__legenda" },
        h("strong", { class: "hangar__nome" }, modelName),
        h("span", { class: "hangar__tinta" }, paint),
        h(
          "span",
          { class: "hangar__carteira", "data-pontos": String(profile.pontos) },
          `${profile.pontos.toLocaleString("pt-BR")} ${profile.pontos === 1 ? "ponto" : "pontos"}`,
        ),
      ),
    );
  }

  private models(current: string): HTMLElement {
    const profile = this.host.profile;
    const grid = h("div", { class: "cartoes cartoes--avioes", role: "group", "aria-label": "Aviões" });
    for (const [key, label] of PLANE_MODELS) {
      const on = key === current;
      const color = planeColor(profile, key);
      const pattern = planePattern(profile, key);
      const mini = planePreview(key, color, pattern, "aviao aviao--mini");
      mini.setAttribute("aria-hidden", "true");
      const button = h(
        "button",
        {
          class: on ? "cartao-opcao cartao-opcao--escolhido" : "cartao-opcao",
          type: "button",
          "aria-pressed": String(on),
          "data-foco": `aviao-${key}`,
          "data-sem-som": "",
        },
        paintedPlane({ model: key, color, pattern }, null, mini),
        h("span", {}, label),
      );
      button.addEventListener("click", () => {
        choosePlane(profile, key);
        this.picked(button);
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
        this.picked(button);
      });
      grid.append(button);
    }
    return grid;
  }

  private patterns(current: string): HTMLElement {
    const profile = this.host.profile;
    const grid = h("div", { class: "cartoes cartoes--padroes", role: "group", "aria-label": "Padrões" });
    const pages = Math.ceil(PLANE_PATTERNS.length / PATTERNS_PER_PAGE);
    const paper = paperColor(planeColor(profile, profile.aviao));
    const counter = h("span", { class: "hangar__pagina", "aria-live": "polite", "aria-atomic": "true" });
    let page = Math.floor(PLANE_PATTERNS.findIndex(([key]) => key === current) / PATTERNS_PER_PAGE);
    const display = (step: number): void => {
      page = (page + step + pages) % pages;
      counter.textContent = `${page + 1} de ${pages}`;
      grid.replaceChildren();
      const start = page * PATTERNS_PER_PAGE;
      for (const [key, label] of PLANE_PATTERNS.slice(start, start + PATTERNS_PER_PAGE)) {
        const on = key === current;
        const price = patternPrice(profile, key);
        const swatch = h("span", { class: "amostra amostra--padrao", "aria-hidden": "true" });
        const bg = patternBackground(key);
        swatch.style.background = bg === "none" ? paper : `${bg}, ${paper}`;
        const tag =
          price > 0
            ? h(
                "span",
                { class: "etiqueta-preco", "data-preco": String(price) },
                `${price.toLocaleString("pt-BR")} pts`,
              )
            : h("span", { class: "hangar__livre" }, on ? "Em uso" : "Usar");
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
    };
    display(0);
    return h(
      "div",
      { class: "hangar__folha" },
      h("p", { class: "oficina__dica" }, "Escolha um padrão com preço para comprar e usar."),
      grid,
      h(
        "div",
        { class: "hangar__paginas" },
        menuButton("Anterior", () => display(-1), { foco: "padroes-anterior" }),
        counter,
        menuButton("Próxima", () => display(1), { foco: "padroes-proxima" }),
      ),
    );
  }

  private parts(): HTMLElement {
    const profile = this.host.profile;
    const list = h("ul", { class: "pecas" });
    for (const part of PLANE_PARTS) {
      const level = profile.pecas[part.key] ?? 0;
      const cost = partCost(profile, part.key);
      const maxed = level >= MAX_PART_LEVEL || cost === null;
      const id = `${this.heading.id}-${part.key}`;
      const text = h(
        "div",
        { class: "peca__texto", id },
        h("strong", {}, part.name),
        h("span", { class: "peca__nivel" }, `Nível ${level} / ${MAX_PART_LEVEL}`),
        h("span", { class: "peca__descricao" }, part.description),
      );
      const row = h("li", { class: "peca", "data-peca": part.key }, text);
      if (maxed) {
        row.append(h("span", { class: "peca__max" }, "Completa!"));
      } else {
        const chips = resourceChips(profile.recursos, cost);
        chips.id = `${id}-custo`;
        const install = menuButton("Instalar", () => this.install(part.key, part.name), {
          kind: "primario",
          foco: `peca-${part.key}`,
          silent: true,
        });
        install.setAttribute("aria-describedby", `${id} ${chips.id}`);
        row.append(chips, install);
      }
      list.append(row);
    }
    return h(
      "section",
      { class: "pecas-secao", "aria-label": "Peças do avião" },
      h("p", { class: "oficina__dica" }, "As peças ajudam a ganhar a 3ª estrela. Materiais: quanto você tem / custo."),
      list,
    );
  }

  private picked(button: HTMLButtonElement): void {
    this.host.sfx(SCREEN_SFX.selecao);
    this.host.save();
    const previous = this.content.querySelector(".cartao-opcao--escolhido");
    previous?.classList.remove("cartao-opcao--escolhido");
    previous?.setAttribute("aria-pressed", "false");
    button.classList.add("cartao-opcao--escolhido");
    button.setAttribute("aria-pressed", "true");
    this.content.querySelector(".hangar__previa")?.replaceWith(this.preview());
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
