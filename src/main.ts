import "./style.css";
import { Game } from "./app/game";
import { AudioEngine } from "./audio/audio";
import { IndexedDbProfileRepository, MemoryProfileRepository } from "./save/store";
import type { ProfileRepository } from "./save/store";
import { parseParams } from "./app/params";
import { FlightView } from "./world/flightView";
import type { ViewFactory } from "./app/view";
import { SyntheticPoseSource } from "./input/syntheticPose";
import { WebcamPoseSource } from "./input/webcam";
import { registerServiceWorker } from "./pwa";
import { revealTitle } from "./ui/capa";

function element<T extends Element>(id: string): T {
  const found = document.querySelector<T>(`#${id}`);
  if (found === null) throw new Error(`elemento #${id} não encontrado`);
  return found;
}

// Cena 3D do voo (src/world/flightView.ts).
const createView: ViewFactory = (canvas, biome) => new FlightView(canvas, biome);

const params = parseParams(window.location.search);

// Fonte de pontos: a webcam (MediaPipe, só depois do consentimento) ou, nos testes, a sintética.
const synthetic = params.poseSintetica ? new SyntheticPoseSource() : null;

// Pilotos: IndexedDB; com ?teste=1&memoria=1, só em memória.
const repo: ProfileRepository = params.memoria ? new MemoryProfileRepository() : new IndexedDbProfileRepository();

// Som: o navegador só libera depois do primeiro gesto (o jogo chama unlock).
const audio = new AudioEngine();
audio.watchVisibility();

const title = element<HTMLElement>("capa");
const canvas = element<HTMLCanvasElement>("mundo");

new Game(
  {
    canvas,
    start: title,
    startButton: element("voar"),
    startError: element("erro-3d"),
    ui: element("ui"),
  },
  createView,
  params,
  () => synthetic ?? new WebcamPoseSource(undefined, canvas),
  { repo, audio },
).init();

element("versao").textContent = `Versão ${__APP_VERSION__}`;
void revealTitle(title, element("marca"), element("paisagem"), element("carregamento"));
registerServiceWorker();
