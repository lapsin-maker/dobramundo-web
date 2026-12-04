import "./style.css";
import { Game } from "./app/game";
import { parseParams } from "./app/params";
import { FlightView } from "./world/flightView";
import type { ViewFactory } from "./app/view";
import { SyntheticPoseSource } from "./input/syntheticPose";
import { WebcamPoseSource } from "./input/webcam";

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (found === null) throw new Error(`elemento #${id} não encontrado`);
  return found as T;
}

// Cena 3D do voo (src/world/flightView.ts).
const createView: ViewFactory = (canvas, biome) => new FlightView(canvas, biome);

const params = parseParams(window.location.search);

// Fonte de pontos: a webcam (MediaPipe, só depois do consentimento) ou, nos testes, a sintética.
const synthetic = params.poseSintetica ? new SyntheticPoseSource() : null;

new Game(
  {
    canvas: element<HTMLCanvasElement>("mundo"),
    start: element("capa"),
    startButton: element<HTMLButtonElement>("voar"),
    startError: element("erro-3d"),
    cameraError: element("erro-camera"),
    controlSlot: element("controle-slot"),
    ui: element("ui"),
  },
  createView,
  params,
  () => synthetic ?? new WebcamPoseSource(),
).init();
