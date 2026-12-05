/**
 * Avião e piloto em aquarela nas telas de menu (hangar e editor do piloto), como na versão Python.
 * A prévia desenhada aparece na hora; quando a pintura fica pronta, ela troca o desenho. Se algum
 * arquivo faltar, o desenho fica.
 */

import { PaintedPlaneArt } from "../../world/paintedPlaneArt";
import type { PlaneLook } from "../../world/sceneConfig";

type Look = Readonly<Record<string, string>>;

const art = new PaintedPlaneArt();
const MAX_CACHE = 40;
const cache = new Map<string, Promise<HTMLCanvasElement | null>>();

function remember(key: string, make: () => Promise<HTMLCanvasElement | null>): Promise<HTMLCanvasElement | null> {
  let job = cache.get(key);
  if (job === undefined) {
    job = make().catch(() => null);
    cache.set(key, job);
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value as string);
  }
  return job;
}

/** Cópia do canvas pronto (um mesmo canvas não pode ficar em dois lugares da tela). */
function copyOf(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  canvas.getContext("2d")?.drawImage(source, 0, 0);
  canvas.className = "pintura";
  canvas.setAttribute("aria-hidden", "true");
  return canvas;
}

/** Troca o conteúdo de `holder` pela pintura assim que ela chega (se o elemento ainda existir). */
function paintInto(holder: HTMLElement, job: Promise<HTMLCanvasElement | null>): HTMLElement {
  void job.then((canvas) => {
    if (canvas === null) return;
    holder.replaceChildren(copyOf(canvas));
    holder.classList.add("pintado");
  });
  return holder;
}

/** Avião do hangar em aquarela (com o piloto montado quando `look` vem), sobre a prévia desenhada. */
export function paintedPlane(plane: PlaneLook, look: Look | null, fallback: HTMLElement): HTMLElement {
  const key = JSON.stringify(["aviao", plane, look]);
  return paintInto(
    fallback,
    remember(key, () => art.compose(plane, look, "menu")),
  );
}

/** Piloto de frente em aquarela, sobre o retrato desenhado. */
export function paintedPilot(look: Look, holder: HTMLElement): HTMLElement {
  const key = JSON.stringify(["piloto", look]);
  return paintInto(
    holder,
    remember(key, () => art.menuPilotCanvas(look)),
  );
}
