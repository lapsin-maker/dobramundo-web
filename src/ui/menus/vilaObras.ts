/** Camadas das obras prontas, dos fantasmas "?" e dos moradores sobre a aquarela da vila (public/art/vila_obras/). */

import { neighbors, sceneItems } from "../../app/villageScene";
import type { PercentBox } from "../../app/villageScene";
import { h, icon, STAR_PATH } from "../dom";
import { upgradeBadge } from "./art";

function url(name: string): string {
  return `${import.meta.env.BASE_URL}art/vila_obras/${name}.webp`;
}

function place(el: HTMLElement, box: PercentBox): void {
  el.style.left = `${box.left.toFixed(3)}%`;
  el.style.top = `${box.top.toFixed(3)}%`;
  el.style.width = `${box.width.toFixed(3)}%`;
  el.style.height = `${box.height.toFixed(3)}%`;
}

function picture(name: string, className: string, alt: string): HTMLImageElement {
  return h("img", {
    class: className,
    src: url(name),
    alt,
    decoding: "async",
    draggable: "false",
  });
}

/** A mesma ilustração no caderno, no balão do morador e na praça. */
export function upgradePicture(key: string, owned: boolean): HTMLImageElement {
  const image = picture(`obra_${key}`, "obra-miniatura", "");
  image.addEventListener("error", () => image.replaceWith(upgradeBadge(key, owned)), { once: true });
  return image;
}

export interface ObrasLayerOptions {
  vila: readonly string[];
  pedidos: Readonly<Record<string, string>>;
  /** Obra em destaque (aberta ou a próxima): aparece como fantasma se ainda não estiver pronta. */
  highlight: string | null;
  /** Obras que acabaram de ficar prontas: entram com a animação suave (some com "reduzir movimento"). */
  recent: ReadonlySet<string>;
}

/**
 * Lista posicionada sobre a pintura (o contêiner tem a proporção do quadro de 1100x650). Cada obra é um item de lista
 * com texto alternativo; moradores e balões idem. Os botões ficam no caderno, fora da pintura.
 */
export function obrasLayer(options: ObrasLayerOptions): HTMLElement {
  const list = h("ul", { class: "vila-obras", "aria-label": "Obras e moradores da vila" });
  for (const item of sceneItems(options.vila, options.highlight)) {
    const ghost = item.kind === "fantasma";
    const li = h("li", {
      class: ghost ? "vila-obra vila-obra--fantasma" : "vila-obra",
      "data-obra-cena": item.key,
      "data-estado": ghost ? "fantasma" : "pronta",
    });
    place(li, item.box);
    li.append(picture(`obra_${item.key}`, "vila-obra__img", item.label));
    if (ghost) {
      li.append(h("span", { class: "vila-obra__interrogacao", "aria-hidden": "true" }, "?"));
    } else if (options.recent.has(item.key)) {
      li.classList.add("vila-obra--nova");
      for (let i = 0; i < 3; i++) li.append(icon(STAR_PATH, "vila-obra__brilho"));
    }
    list.append(li);
  }
  for (const [index, neighbor] of neighbors(options.pedidos).entries()) {
    const li = h("li", {
      class: neighbor.state === "concluida" ? "vila-morador vila-morador--feliz" : "vila-morador",
      "data-morador": neighbor.key,
      "data-estado": neighbor.state === "concluida" ? "atendido" : "pedido",
      style: `--vila-atraso: ${(index * -0.9).toFixed(1)}s`,
    });
    // o item é só semântico (sem posição): corpo e balão se posicionam em relação à lista, que cobre a pintura
    const body = picture(`morador_${neighbor.person}_${neighbor.pose}`, "vila-morador__corpo", neighbor.label);
    place(body, neighbor.resident);
    const bubble = h("span", { class: "vila-balao", "aria-hidden": "true" }, picture(`obra_${neighbor.key}`, "", ""));
    place(bubble, neighbor.bubble);
    if (neighbor.state === "concluida") bubble.append(h("span", { class: "vila-balao__ok" }));
    li.append(body, bubble);
    list.append(li);
  }
  return list;
}
