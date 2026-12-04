/** Vila: recursos, melhorias (pedir e concluir) e as portas para mapa, hangar, piloto e opções. */

import { buyVillageUpgrade, failureMessage } from "../../app/economy";
import { ensureVillageRequests, nextBuild, villageProgress, VILLAGE_REQUESTS } from "../../app/village";
import { BIOME_ORDER, VILLAGE_UPGRADES, canAfford, missing } from "../../content";
import type { VillageUpgrade } from "../../content";
import { SCREEN_SFX } from "../../audio/events";
import { totalStars } from "../../save/profile";
import type { Profile } from "../../save/profile";
import { h } from "../dom";
import { TIPS } from "../texts";
import { upgradeBadge, villageScene } from "./art";
import { paintedVillage } from "./aquarela";
import { obrasLayer } from "./vilaObras";
import { MenuView, WASTE_NAMES, menuButton, progressBar, resourceChips, starsRow } from "./base";
import type { MenuHost } from "./base";

export class VillageView extends MenuView {
  private selected: string | null = null;
  /** Obras já desenhadas na cena: só as que entram depois da primeira pintura ganham a animação de aparecer. */
  private drawn: Set<string> | null = null;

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
      this.drawn = null;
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
      this.scene(profile, progress, percent),
      body,
      nav,
      h("p", { class: "menu__dica" }, tip),
    );
  }

  /** Pintura da vila com as obras prontas, o fantasma "?" da obra em foco e os moradores por cima. */
  private scene(profile: Profile, progress: number, percent: number): HTMLElement {
    const recent = new Set<string>();
    if (this.drawn !== null) for (const key of profile.vila) if (!this.drawn.has(key)) recent.add(key);
    this.drawn = new Set(profile.vila);
    const painted = paintedVillage(progress, `Desenho da vila, ${percent}% sustentável`, () =>
      villageScene(profile.vila, progress),
    );
    const layer = obrasLayer({
      vila: profile.vila,
      pedidos: profile.pedidosVila,
      highlight: this.selected ?? nextBuild(profile)?.key ?? null,
      recent,
    });
    const stage = h("div", { class: "vila__cena recorte" }, painted, layer);
    // se a pintura falhar, o desenho de reserva já traz as obras: as camadas saem para não duplicar
    painted.addEventListener("error", () => layer.remove(), { capture: true, once: true });
    return stage;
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
          // sem aria-label: o nome lido é o texto do cartão (obra, pedido e custo ou "Pronta"), como se vê (WCAG 2.5.3)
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
