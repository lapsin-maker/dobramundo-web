/** Mapa dos biomas: destino, estrelas e transformação da cidade. Amazônia e Caatinga voam; os demais aparecem "em breve". */

import "./viagem.css";
import { biomeCards } from "../../app/mapModel";
import { LOCKED_BIOMES } from "../../content";
import { h } from "../dom";
import { artImage } from "./aquarela";
import type { ArtName } from "./aquarela";
import { brazilMap } from "./art";
import { MenuView, menuButton, progressBar, starsRow } from "./base";
import type { MenuHost } from "./base";

/** O mesmo cartão-postal acompanha a escolha da cidade e a preparação do voo. */
export function travelArt(key: string): HTMLImageElement | "" {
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
    const list = h("ul", { class: "biomas", "aria-label": "Escolha uma cidade para voar" });
    for (const card of cards) {
      const parts = h("ul", { class: "biomas__pecas", "aria-label": "Peças para a 3ª estrela" });
      for (const part of card.requiredParts) {
        parts.append(
          h(
            "li",
            { class: part.owned ? "peca-req peca-req--ok" : "peca-req" },
            h("strong", {}, part.owned ? "Já tem: " : "Falta: "),
            `${part.name}, nível ${part.level}`,
          ),
        );
      }
      const action = card.playable
        ? menuButton(`Voar em ${card.city}`, () => this.host.chooseBiome(card.key), {
            kind: "primario",
            foco: `voar-${card.key}`,
            className: "bioma__voar botao--grande",
          })
        : menuButton("Em breve", () => undefined, {
            foco: `breve-${card.key}`,
            disabled: true,
            className: "bioma__voar",
          });
      action.prepend(travelArt(card.key));
      const destination = `${card.city} · ${card.name}`;
      list.append(
        h(
          "li",
          { class: card.playable ? "bioma" : "bioma bioma--breve", "data-bioma": card.key },
          action,
          h(
            "div",
            { class: "bioma__legenda" },
            h(
              "div",
              { class: "bioma__titulo" },
              h("h3", { "aria-label": destination }, card.playable ? card.name : destination),
              starsRow(card.stars),
            ),
            h("span", { class: "bioma__cidade" }, "Cidade transformada ", h("strong", {}, `${card.percent}%`)),
            progressBar(card.percent / 100, `Transformação de ${card.city}`, `${card.percent}% transformada`),
            card.requiredParts.length > 0 ? h("strong", { class: "bioma__dica" }, "Para a 3ª estrela") : "",
            card.requiredParts.length > 0 ? parts : "",
          ),
        ),
      );
    }
    this.content.replaceChildren(
      h(
        "div",
        { class: "mapa" },
        list,
        h(
          "div",
          { class: "mapa__figura" },
          brazilMap(null, profile.estrelas),
          h("p", {}, h("strong", {}, "Em breve: "), `${LOCKED_BIOMES.map((b) => b.name).join(", ")}.`),
        ),
        menuButton("Voltar", () => this.host.go("vila"), { foco: "voltar", className: "viagem__voltar" }),
      ),
    );
  }
}
