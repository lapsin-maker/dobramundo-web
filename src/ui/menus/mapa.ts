/** Mapa dos biomas: destino, estrelas e transformação da cidade. Amazônia e Caatinga voam; os demais aparecem "em breve". */

import { biomeCards } from "../../app/mapModel";
import { LOCKED_BIOMES } from "../../content";
import { h } from "../dom";
import { artImage } from "./aquarela";
import type { ArtName } from "./aquarela";
import { brazilMap } from "./art";
import { MenuView, menuButton, progressBar, starsRow } from "./base";
import type { MenuHost } from "./base";

/** Miniatura pintada da viagem de cada bioma (só Amazônia e Caatinga têm aquarela). */
function travelArt(key: string): Node | "" {
  const name: ArtName | null = key === "amazonia" ? "viagem_amazonia" : key === "caatinga" ? "viagem_caatinga" : null;
  return name === null ? "" : artImage(name, "bioma__viagem");
}

export class MapView extends MenuView {
  constructor(host: MenuHost) {
    super(host, "mapa", "Mapa dos biomas", "vila", true);
  }

  protected render(): void {
    const profile = this.host.profile;
    const cards = biomeCards(profile);
    const list = h("ul", { class: "biomas" });
    for (const card of cards) {
      const parts = h("ul", { class: "biomas__pecas", "aria-label": "Peças para a 3ª estrela" });
      for (const part of card.requiredParts) {
        parts.append(
          h(
            "li",
            { class: part.owned ? "peca-req peca-req--ok" : "peca-req" },
            `${part.name}, nível ${part.level}: ${part.owned ? "instalada" : "falta instalar"}`,
          ),
        );
      }
      const action = card.playable
        ? menuButton(`Voar em ${card.city}`, () => this.host.chooseBiome(card.key), {
            kind: "primario",
            foco: `voar-${card.key}`,
            className: "botao--grande",
          })
        : menuButton("Em breve", () => undefined, { foco: `breve-${card.key}`, disabled: true });
      list.append(
        h(
          "li",
          { class: card.playable ? "bioma" : "bioma bioma--breve", "data-bioma": card.key },
          travelArt(card.key),
          h("h3", {}, `${card.city} · ${card.name}`),
          starsRow(card.stars),
          h("span", { class: "bioma__cidade" }, `Cidade transformada ${card.percent}%`),
          progressBar(card.percent / 100, `Transformação de ${card.city}`, `${card.percent}% transformada`),
          card.requiredParts.length > 0 ? h("span", { class: "bioma__dica" }, "Para a 3ª estrela:") : "",
          card.requiredParts.length > 0 ? parts : "",
          action,
        ),
      );
    }
    const others = h(
      "p",
      { class: "menu__dica" },
      `Outros biomas, em breve: ${LOCKED_BIOMES.map((b) => b.name).join(", ")}.`,
    );
    this.content.replaceChildren(
      h(
        "div",
        { class: "mapa" },
        h("div", { class: "mapa__figura" }, brazilMap(cards[0]?.key ?? null, profile.estrelas)),
        h("div", { class: "mapa__lado" }, list, others),
      ),
      h(
        "div",
        { class: "menu__acoes" },
        menuButton("Voltar", () => this.host.go("vila"), { foco: "voltar" }),
      ),
    );
  }
}
