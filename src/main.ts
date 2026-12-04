import "./style.css";
import { Game } from "./app/game";
import { parseParams } from "./app/params";
import { FlightView } from "./world/flightView";
import type { ViewFactory } from "./app/view";

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (found === null) throw new Error(`elemento #${id} não encontrado`);
  return found as T;
}

// Cena 3D do voo (src/world/flightView.ts).
const createView: ViewFactory = (canvas, biome) => new FlightView(canvas, biome);

new Game(
  {
    canvas: element<HTMLCanvasElement>("mundo"),
    start: element("capa"),
    startButton: element<HTMLButtonElement>("voar"),
    startError: element("erro-3d"),
    ui: element("ui"),
  },
  createView,
  parseParams(window.location.search),
).init();
