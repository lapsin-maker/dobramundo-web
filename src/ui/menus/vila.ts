/** Vila: a praça, os destinos e o caderno de obras dos moradores. */

import "./vila.css";
import { buyVillageUpgrade, failureMessage } from "../../app/economy";
import { ensureVillageRequests, missingText, nextBuild, villageProgress, VILLAGE_REQUESTS } from "../../app/village";
import { BIOME_ORDER, VILLAGE_UPGRADES, canAfford, missing } from "../../content";
import type { VillageUpgrade } from "../../content";
import { SCREEN_SFX } from "../../audio/events";
import { totalStars } from "../../save/profile";
import type { Profile } from "../../save/profile";
import { h, icon, STAR_PATH } from "../dom";
import { TIPS } from "../texts";
import { villageScene } from "./art";
import { paintedVillage } from "./aquarela";
import { obrasLayer, upgradePicture } from "./vilaObras";
import { MenuView, WASTE_NAMES, menuButton, progressBar, resourceChips } from "./base";
import type { MenuHost } from "./base";

const DESTINATIONS = [
  ["hangar", "Hangar", "M2 21V8l10-5 10 5v13H2Zm4 0V10h12v11M6 14h12M6 17h12"],
  ["piloto", "Piloto", "M7 8a5 5 0 1 0 10 0A5 5 0 0 0 7 8ZM3 21c0-9 18-9 18 0Z"],
  ["opcoes", "Opções", "M3 7h3m6 0h9M3 17h9m6 0h3M6 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0Zm6 10a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z"],
  ["perfis", "Trocar de piloto", "M3 8h17l-5-5m6 13H4l5 5"],
] as const;

export class VillageView extends MenuView {
  private selected: VillageUpgrade | null = null;
  private drawn: Set<string> | null = null;

  constructor(host: MenuHost) {
    super(host, "vila", "Sua vila", null, true);
  }

  override back(): void {
    if (this.selected === null) return;
    const key = this.selected.key;
    this.selected = null;
    this.refresh();
    this.content.querySelector<HTMLButtonElement>(`[data-obra="${key}"]`)?.focus();
  }

  override show(visible: boolean): void {
    const opening = visible && !this.shown;
    if (opening) {
      this.selected = null;
      this.drawn = null;
      if (ensureVillageRequests(this.host.profile)) this.host.save();
    }
    super.show(visible);
    if (opening) this.el.scrollTop = 0;
  }

  protected render(): void {
    const profile = this.host.profile;
    const progress = villageProgress(profile);
    const percent = Math.round(progress * 100);
    const count = `${profile.vila.length} de ${VILLAGE_UPGRADES.length}`;
    const stars = totalStars(profile);
    const total = 3 * BIOME_ORDER.length;
    const next = nextBuild(profile);
    const header = h(
      "div",
      { class: "vila__topo" },
      this.heading,
      h(
        "div",
        { class: "vila__resumo" },
        h(
          "span",
          { role: "img", "aria-label": `${stars} de ${total} estrelas` },
          icon(STAR_PATH, "estrela estrela--ganha"),
          `${stars}/${total}`,
        ),
        h("span", {}, `${profile.pontos.toLocaleString("pt-BR")} pontos`),
      ),
      resourceChips(profile.recursos),
    );
    const plaza = h(
      "div",
      { class: "vila__praca" },
      header,
      this.scene(profile, progress, percent, this.selected ?? next),
      this.navigation(),
      h("p", { class: "menu__dica" }, TIPS[profile.voos % TIPS.length] ?? ""),
    );
    const book = h(
      "section",
      { class: "obras-secao", "aria-label": "Melhorias da vila" },
      h("h3", {}, "Obras da vila", h("span", {}, count)),
      h(
        "div",
        { class: "vila__progresso" },
        progressBar(progress, "Progresso da vila", `${percent}% sustentável, ${count} obras`),
        h("strong", {}, `${percent}% sustentável`),
      ),
      this.selected === null ? this.list(next) : this.detail(this.selected),
    );
    this.content.replaceChildren(plaza, book);
  }

  private navigation(): HTMLElement {
    const fly = menuButton("Voar", () => this.host.go("mapa"), {
      kind: "primario",
      foco: "voar",
      className: "botao--grande",
    });
    fly.prepend(icon("M1 10 23 2l-7 20-5-7 8-10L8 13Zm8 5 2 2-3 3Z", "vila__aviao"));
    const nav = h("nav", { class: "vila__destinos", "aria-label": "Aonde ir" }, fly);
    for (const [screen, label, path] of DESTINATIONS) {
      const button = menuButton(label, () => this.host.go(screen), { foco: screen });
      button.prepend(icon(path, "vila__icone"));
      nav.append(button);
    }
    return nav;
  }

  private scene(profile: Profile, progress: number, percent: number, highlight: VillageUpgrade | null): HTMLElement {
    const recent = new Set<string>();
    if (this.drawn !== null) for (const key of profile.vila) if (!this.drawn.has(key)) recent.add(key);
    this.drawn = new Set(profile.vila);
    const painted = paintedVillage(progress, `Desenho da vila, ${percent}% sustentável`, () =>
      villageScene(profile.vila, progress),
    );
    const layer = obrasLayer({
      vila: profile.vila,
      pedidos: profile.pedidosVila,
      highlight: highlight?.key ?? null,
      recent,
    });
    const stage = h("div", { class: "vila__cena recorte" }, painted, layer);
    // O desenho de reserva já traz as obras.
    painted.addEventListener("error", () => layer.remove(), { capture: true, once: true });
    return stage;
  }

  private list(next: VillageUpgrade | null): HTMLElement {
    const profile = this.host.profile;
    const list = h("ul", { class: "obras" });
    for (const upgrade of VILLAGE_UPGRADES) {
      const owned = profile.vila.includes(upgrade.key);
      const affordable = !owned && canAfford(profile.recursos, upgrade.cost);
      const status = owned ? "Pronta" : affordable ? "Materiais prontos" : "Ver materiais";
      const mark = owned ? "✓" : affordable ? "+" : next === upgrade ? "?" : "›";
      const button = h(
        "button",
        {
          class: "obra-card",
          type: "button",
          disabled: owned,
          "data-obra": upgrade.key,
          "data-foco": `obra-${upgrade.key}`,
          "aria-label": `${upgrade.name}, ${status}`,
          title: status,
        },
        upgradePicture(upgrade.key, owned),
        h("strong", { class: "obra-card__nome" }, upgrade.name),
        h("span", { class: "obra-card__estado", "aria-hidden": "true" }, mark),
      );
      if (next === upgrade) button.classList.add("obra-card--proxima");
      if (owned) button.classList.add("obra-card--pronta");
      if (affordable) button.classList.add("obra-card--pode");
      button.addEventListener("click", () => {
        this.selected = upgrade;
        this.refresh();
        const detail = this.content.querySelector<HTMLElement>(".obra-detalhe");
        detail?.focus({ preventScroll: true });
        detail?.scrollIntoView({ block: "nearest" });
      });
      list.append(h("li", {}, button));
    }
    return list;
  }

  private detail(upgrade: VillageUpgrade): HTMLElement {
    const profile = this.host.profile;
    const lacking = missing(profile.recursos, upgrade.cost);
    const can = Object.keys(lacking).length === 0;
    return h(
      "section",
      { class: "obra-detalhe", "aria-label": upgrade.name, tabindex: -1 },
      upgradePicture(upgrade.key, false),
      h("h4", {}, upgrade.name),
      h("p", { class: "obra-detalhe__pedido" }, `“${VILLAGE_REQUESTS[upgrade.key]}”`),
      h("p", {}, upgrade.description),
      h("strong", {}, "Materiais necessários"),
      resourceChips(profile.recursos, upgrade.cost),
      can
        ? h("p", { class: "menu__ok" }, "Tudo pronto para construir!")
        : h("p", { class: "menu__aviso" }, `Faltam ${missingText(lacking, WASTE_NAMES)}. Voe para coletar mais.`),
      h(
        "div",
        { class: "menu__acoes" },
        menuButton("Construir", () => this.build(upgrade), {
          kind: "primario",
          foco: "construir",
          disabled: !can,
          silent: true,
        }),
        menuButton("Voltar à lista", () => this.back(), { foco: "lista" }),
      ),
    );
  }

  private build(upgrade: VillageUpgrade): void {
    const result = buyVillageUpgrade(this.host.profile, upgrade.key);
    if (!result.ok) {
      this.host.notify(failureMessage(result), "aviso");
      this.back();
      return;
    }
    this.host.sfx(SCREEN_SFX.compra);
    this.host.save();
    this.host.notify(`Obra ${upgrade.name} pronta! ${upgrade.description}`, "ok");
    this.selected = null;
    this.refresh();
    this.el.scrollTop = 0;
    this.content.querySelector<HTMLButtonElement>('[data-foco="voar"]')?.focus({ preventScroll: true });
  }
}
