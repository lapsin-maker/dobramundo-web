/** Aquarelas das telas fora do voo (WebP em public/art/, geradas por tools/converter_aquarelas.py). */

import type { MenuScreen } from "../../app/flow";
import { h } from "../dom";

/** Nome (sem extensão) de cada aquarela em public/art/. */
export type ArtName =
  | "vila_inicio"
  | "vila_meio"
  | "vila_final"
  | "mapa_pigmento"
  | "viagem_amazonia"
  | "viagem_caatinga"
  | "historia_cidade"
  | "historia_jornal"
  | "historia_dobra"
  | "historia_lancamento"
  | "fundo_amazonia"
  | "fundo_caatinga";

/** As quatro páginas da abertura, na ordem. */
export const STORY_ART: readonly ArtName[] = [
  "historia_cidade",
  "historia_jornal",
  "historia_dobra",
  "historia_lancamento",
];

/** Endereço público de uma aquarela (respeita a base do site, como no GitHub Pages). */
export function artUrl(name: ArtName): string {
  return `${import.meta.env.BASE_URL}art/${name}.webp`;
}

/** Imagem decorativa: carregamento preguiçoso, sem texto alternativo (o contêiner descreve a cena). */
export function artImage(name: ArtName, className: string): HTMLImageElement {
  return h("img", {
    class: className,
    src: artUrl(name),
    alt: "",
    loading: "lazy",
    decoding: "async",
    draggable: "false",
    "data-arte": name,
  });
}

/** Qual aquarela de vila entra em cada fase: estágio 0 (início), 1 (meio) e 2 (final). */
const VILLAGE_STAGES: readonly ArtName[] = ["vila_inicio", "vila_meio", "vila_final"];

/** Mistura em três estágios como no Python: 0 a 0,5 vai do início ao meio, 0,5 a 1 do meio ao final. */
export function villageLayers(progress: number): { name: ArtName; opacity: number }[] {
  const stage = Math.max(0, Math.min(2, progress * 2));
  const base = Math.min(1, Math.floor(stage));
  const local = stage - base;
  const blend = local * local * (3 - 2 * local);
  const layers: { name: ArtName; opacity: number }[] = [{ name: VILLAGE_STAGES[base] ?? "vila_inicio", opacity: 1 }];
  if (blend > 0.001) layers.push({ name: VILLAGE_STAGES[base + 1] ?? "vila_final", opacity: blend });
  return layers;
}

/** Diorama pintado da vila: só as camadas visíveis são baixadas. `onFail` troca pelo desenho de reserva. */
export function paintedVillage(progress: number, label: string, onFail: () => Node): HTMLElement {
  const box = h("div", { class: "vila-pintura", role: "img", "aria-label": label });
  for (const layer of villageLayers(progress)) {
    const img = artImage(layer.name, "vila-pintura__camada");
    img.style.opacity = String(layer.opacity);
    img.addEventListener("error", () => box.replaceChildren(onFail()), { once: true });
    box.append(img);
  }
  return box;
}

/** Aquarelas que valem a pena baixar enquanto a pessoa ainda está na tela anterior. */
const NEXT: Readonly<Partial<Record<MenuScreen, readonly ArtName[]>>> = {
  perfis: ["historia_cidade", "vila_inicio"],
  aviso: ["historia_cidade"],
  piloto: ["historia_cidade"],
  abertura: ["vila_inicio"],
  vila: ["mapa_pigmento", "viagem_amazonia", "viagem_caatinga"],
  mapa: ["vila_inicio"],
};

const requested = new Set<ArtName>();

/** Pede ao navegador, com baixa prioridade, as aquarelas da próxima tela provável. */
export function preload(names: readonly ArtName[]): void {
  for (const name of names) {
    if (requested.has(name)) continue;
    requested.add(name);
    const img = new Image();
    img.decoding = "async";
    img.fetchPriority = "low";
    img.src = artUrl(name);
  }
}

/** Chamado quando uma tela abre: aquece só o que a próxima tela usa. */
export function preloadAfter(screen: MenuScreen): void {
  const names = NEXT[screen];
  if (names === undefined) return;
  // espera a tela atual terminar de pintar, para o pré-carregamento não competir com ela
  const run = (): void => preload(names);
  if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 2000 });
  else setTimeout(run, 300);
}
