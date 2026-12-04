/** Vila: recursos, melhorias (pedir e concluir) e as portas para mapa, hangar, piloto e opções. */

import { buyVillageUpgrade, failureMessage } from "../../app/economy";
import { ensureVillageRequests, nextBuild, villageProgress, VILLAGE_REQUESTS } from "../../app/village";
import { BIOME_ORDER, VILLAGE_UPGRADES, canAfford, missing } from "../../content";
import type { VillageUpgrade } from "../../content";
import { SCREEN_SFX } from "../../audio/events";
import { totalStars } from "../../save/profile";
import { h } from "../dom";
import { TIPS } from "../texts";
import { upgradeBadge, villageScene } from "./art";
import { paintedVillage } from "./aquarela";
import { MenuView, WASTE_NAMES, menuButton, progressBar, resourceChips, starsRow } from "./base";
import type { MenuHost } from "./base";

export class VillageView extends MenuView {
  private selected: string | null = null;

  constructor(host: MenuHost) {
    super(host, "vila", "Sua vila", null, true);
  }

  /** Esc fecha o detalhe da obra, se aberto. */
  override back(): void {
    if (this.selected !== null) {
      this.selected = null;
      this.refresh();
    }
  }

  override show(visible: boolean): void {
    if (visible && !this.shown) {
      this.selected = null;
      if (ensureVillageRequests(this.host.profile)) this.host.save();
    }
    super.show(visible);
  }

  protected render(): void {
    const profile = this.host.profile;
    const progress = villageProgress(profile);
    const percent = Math.round(progress * 100);
    const header = h(
      "div",
      { class: "vila__topo" },
      h(
        "div",
        { class: "vila__progresso" },
        h("strong", {}, `${percent}% sustentável`),
        progressBar(
          progress,
          "Progresso da vila",
          `${percent}% sustentável, ${profile.vila.length} de ${VILLAGE_UPGRADES.length} obras`,
        ),
      ),
      h(
        "div",
        { class: "vila__resumo" },
        starsRow(totalStars(profile), 3 * BIOME_ORDER.length),
        h("span", { class: "vila__pontos" }, `${profile.pontos.toLocaleString("pt-BR")} pontos`),
      ),
      resourceChips(profile.recursos),
    );

    const body = this.selected === null ? this.grid() : this.detail(this.selected);
    const nav = h(
      "nav",
      { class: "menu__acoes menu__acoes--nav", "aria-label": "Aonde ir" },
      menuButton("Voar", () => this.host.go("mapa"), { kind: "primario", foco: "voar", className: "botao--grande" }),
      menuButton("Hangar", () => this.host.go("hangar"), { foco: "hangar" }),
      menuButton("Piloto", () => this.host.go("piloto"), { foco: "piloto" }),
      menuButton("Opções", () => this.host.go("opcoes"), { foco: "opcoes" }),
      menuButton("Trocar de piloto", () => this.host.go("perfis"), { foco: "perfis" }),
    );
    const tip = TIPS[profile.voos % TIPS.length] ?? "";
    this.content.replaceChildren(
      header,
      h(
        "div",
        { class: "vila__cena recorte" },
        paintedVillage(progress, `Desenho da vila, ${percent}% sustentável`, () =>
          villageScene(profile.vila, progress),
        ),
      ),
      body,
      nav,
      h("p", { class: "menu__dica" }, tip),
    );
  }

  private grid(): HTMLElement {
    const profile = this.host.profile;
    const list = h("ul", { class: "obras" });
    const next = nextBuild(profile);
    for (const upgrade of VILLAGE_UPGRADES) {
      const owned = profile.vila.includes(upgrade.key);
      const request =
        profile.pedidosVila[upgrade.key] === "concluida" || owned
          ? "Pedido atendido!"
          : (VILLAGE_REQUESTS[upgrade.key] ?? "A vila pede ajuda!");
      const affordable = !owned && canAfford(profile.recursos, upgrade.cost);
      const button = h(
        "button",
        {
          class: owned ? "obra-card obra-card--pronta" : affordable ? "obra-card obra-card--pode" : "obra-card",
          type: "button",
          disabled: owned,
          "data-obra": upgrade.key,
          "data-foco": `obra-${upgrade.key}`,
          "aria-label": owned ? `${upgrade.name}, pronta` : `${upgrade.name}. ${request}`,
        },
        upgradeBadge(upgrade.key, owned),
        h("strong", { class: "obra-card__nome" }, upgrade.name),
        h("span", { class: "obra-card__pedido" }, request),
        owned ? h("span", { class: "obra-card__estado" }, "Pronta") : resourceChips(profile.recursos, upgrade.cost),
      );
      if (next?.key === upgrade.key) button.classList.add("obra-card--proxima");
      button.addEventListener("click", () => {
        this.selected = upgrade.key;
        this.refresh();
      });
      list.append(h("li", {}, button));
    }
    return h("section", { class: "obras-secao", "aria-label": "Melhorias da vila" }, list);
  }

  private detail(key: string): HTMLElement {
    const profile = this.host.profile;
    const upgrade = VILLAGE_UPGRADES.find((u) => u.key === key) as VillageUpgrade;
    const lacking = missing(profile.recursos, upgrade.cost);
    const can = Object.keys(lacking).length === 0;
    const lackText = Object.entries(lacking)
      .map(([k, n]) => `${n} de ${(WASTE_NAMES[k] ?? k).toLowerCase()}`)
      .join(", ");
    return h(
      "section",
      { class: "obra-detalhe", "aria-label": upgrade.name },
      upgradeBadge(upgrade.key, false),
      h(
        "div",
        { class: "obra-detalhe__texto" },
        h("h3", {}, upgrade.name),
        h("p", { class: "obra-detalhe__pedido" }, VILLAGE_REQUESTS[upgrade.key] ?? ""),
        h("p", {}, upgrade.description),
        h("h4", {}, "Materiais necessários"),
        resourceChips(profile.recursos, upgrade.cost),
        can
          ? h("p", { class: "menu__ok" }, "Tudo pronto para construir!")
          : h("p", { class: "menu__aviso" }, `Faltam ${lackText}. Faça outro voo para coletar mais.`),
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
      ),
    );
  }

  private build(upgrade: VillageUpgrade): void {
    const result = buyVillageUpgrade(this.host.profile, upgrade.key);
    if (!result.ok) {
      this.host.notify(failureMessage(result), "aviso");
      this.selected = null;
      this.refresh();
      return;
    }
    this.host.sfx(SCREEN_SFX.compra);
    this.host.save();
    this.host.notify(`${upgrade.name} pronta! A vila ganhou uma nova obra.`, "ok");
    this.selected = null;
    this.refresh();
  }
}
