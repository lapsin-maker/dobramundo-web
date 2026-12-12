/**
 * Avião de papel, piloto, sombra e escudo. Pose: posição do jogador, rolagem, balanço e manobra.
 *
 * Com o avião pintado pronto (`setPaintedSprite`), o voo mostra a ilustração em aquarela com o
 * piloto montado, como na versão Python: uma placa de frente para a câmera que gira com a
 * rolagem, estica com a subida e vira de cabeça para baixo no alto do looping. O avião 3D fica
 * só como reserva.
 */

import {
  Box3,
  BoxGeometry,
  CanvasTexture,
  DoubleSide,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
} from "three";
import type { DataTexture, Texture } from "three";
import { MANEUVER_STYLES } from "../content";
import {
  CAMERA_HEIGHT,
  HIT_FLASH_S,
  MANEUVER_MIN_THICKNESS,
  MAX_VERTICAL_SPEED,
  PAPER_FLUTTER_DEG,
  PITCH_STRETCH,
  PLANE_WIDTH,
  PLAYER_Z,
} from "../rules/config";
import type { FlightRun } from "../rules/run";
import { clamp } from "../rules/util";
import { PENCIL_COLOR } from "./contrast";
import type { ContrastLook } from "./contrast";
import { WingTrails } from "./flightEffects";
import type { ModelLibrary } from "./modelLibrary";
import { paperPlaneModelGeometry } from "./paperPlane";
import { FLIGHT_BODY_MODEL, pilotKey, pilotModels, pilotTints, tintForPart } from "./pilotLook";
import { paperCss, planeTexture } from "./planeTexture";
import { DEFAULT_PLANE_LOOK } from "./sceneConfig";
import type { PlaneLook } from "./sceneConfig";

const DEG = Math.PI / 180;
/** Metros do GLB do piloto para o mundo: uns 40 de altura sentado. */
const PILOT_SCALE = 21;
const PLANE_SPAN = PLANE_WIDTH * 0.78;
const PLANE_LENGTH = 100;
const KEEL_DEPTH = 0.18;
/** Altura máxima do avião pintado no mundo (o piloto alto não cobre a tela, como no Python). */
const PAINTED_MAX_HEIGHT = 120;
/** A ponta mais baixa passa acima da água e da sombra (y = 0,9). */
const GROUND_CLEARANCE = 2;

/** Profundidade da sombra no chão que aparece na tela com 18% da largura, como a elipse do Python. */
const SHADOW_DEPTH = (0.18 * PLAYER_Z) / CAMERA_HEIGHT;

/**
 * Sombra do avião no chão (`PlaneLayer.draw_player` + `shadow` do Python): largura que diminui com a
 * altura, elipse achatada e opacidade de 150 a 40 (de 255) conforme sobe.
 */
export function planeShadow(y: number): { width: number; depth: number; opacity: number } {
  const width = PLANE_WIDTH * (1.1 - y / 800);
  return { width, depth: width * SHADOW_DEPTH, opacity: clamp(150 - y * 0.5, 40, 150) / 255 };
}

/** Elipse suave da sombra: seis camadas concêntricas, cada uma mais escura, na cor do Python. */
function shadowTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  if (g === null) return null;
  for (let layer = 0; layer < 6; layer++) {
    g.fillStyle = `rgba(28, 45, 52, ${(layer + 1) * 0.065})`;
    g.beginPath();
    g.arc(size / 2, size / 2, (size / 2) * (1 - layer / 15), 0, Math.PI * 2);
    g.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Largura e altura do avião pintado com proporção `aspect` (altura/largura). */
export function paintedPlaneSize(aspect: number): { width: number; height: number } {
  let width = PLANE_WIDTH;
  let height = width * aspect;
  if (height > PAINTED_MAX_HEIGHT) {
    height = PAINTED_MAX_HEIGHT;
    width = height / Math.max(1e-6, aspect);
  }
  return { width, height };
}

export interface PlanePose {
  /** Posição no mundo (x lateral, y altura, profundidade z). */
  x: number;
  y: number;
  z: number;
  /** Ângulos em radianos. */
  roll: number;
  pitch: number;
  /** Escala de profundidade (manobra afasta o avião). */
  depthScale: number;
  /** Em manobra (a arfagem é o ângulo da manobra, não o da subida). */
  maneuver: boolean;
}

/** Pose do avião (pura, testável): voo normal com balanço, ou manobra por cima. */
export function planePose(
  player: {
    x: number;
    y: number;
    vy: number;
    roll: number;
    maneuver: string | null;
    maneuverPose(): readonly [number, number, number, number, number] | null;
  },
  time: number,
  calm: boolean,
  out: PlanePose,
): PlanePose {
  const bob = calm ? 0 : Math.sin(time * 3) * 3;
  const flutter = calm ? 0 : PAPER_FLUTTER_DEG * Math.sin(time * 7);
  const pose = calm ? null : player.maneuverPose();
  out.x = player.x;
  out.y = player.y + bob;
  out.z = PLAYER_Z;
  out.depthScale = 1;
  out.maneuver = false;
  out.roll = (player.roll + flutter) * DEG;
  out.pitch = clamp(player.vy / MAX_VERTICAL_SPEED, -1, 1) * PITCH_STRETCH * 2.2;
  if (pose !== null && player.maneuver !== null) {
    const [mRoll, mPitch, dx, dy, dz] = pose;
    const style = MANEUVER_STYLES[player.maneuver];
    if (style !== undefined) {
      out.x += dx * style.sway * PLANE_WIDTH;
      out.y += dy * style.lift * PLANE_WIDTH;
      out.z = PLAYER_Z * (1 + style.depth * dz);
      out.depthScale = 1;
      out.roll = (player.roll + mRoll) * DEG;
      out.pitch = mPitch * DEG;
      out.maneuver = true;
    }
  }
  return out;
}

export class PlaneActor {
  readonly group = new Group();
  readonly shadow: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly body = new Group();
  private readonly paper: MeshToonMaterial;
  private readonly wings: Mesh;
  private readonly edges: LineSegments;
  private readonly edgeMaterial = new LineBasicMaterial({ color: 0x27345c });
  private readonly pilot = new Group();
  private readonly fallbackPilot = new Group();
  private readonly fallbackBounds = new Box3();
  private readonly pilotBounds = new Box3();
  private readonly bodyBounds = new Box3();
  private readonly bubble: Mesh<SphereGeometry, MeshBasicMaterial>;
  private readonly trails = new WingTrails();
  private span = PLANE_SPAN;
  private readonly pose: PlanePose = { x: 0, y: 0, z: PLAYER_Z, roll: 0, pitch: 0, depthScale: 1, maneuver: false };
  private readonly gradient: DataTexture;
  private pilotMaterials: MeshToonMaterial[] = [];
  private texture: Texture | null = null;
  private planeKey = "";
  private pilotWanted = "";
  private pilotBuilt = "";
  private pilotChoice: Readonly<Record<string, string>> = {};
  private seenVersion = -1;
  private calm = false;
  private strong = true;
  private readonly sprite: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private spriteTexture: CanvasTexture | null = null;
  private spriteHeight = 0;

  constructor(
    gradient: DataTexture,
    private readonly library: ModelLibrary | null = null,
  ) {
    this.gradient = gradient;
    this.paper = new MeshToonMaterial({ color: 0xf7f1e3, gradientMap: gradient, side: DoubleSide });
    const geometry = paperPlaneModelGeometry("dart", PLANE_SPAN, PLANE_LENGTH, KEEL_DEPTH);
    this.wings = new Mesh(geometry, this.paper);
    this.edges = new LineSegments(new EdgesGeometry(geometry, 20), this.edgeMaterial);
    this.body.add(this.wings, this.edges);

    // piloto de reserva (enquanto os GLB não chegam): cabeça e mochila laranja, só para dar escala
    const skin = new MeshToonMaterial({ color: 0x6b4328, gradientMap: gradient });
    const bag = new MeshToonMaterial({ color: 0xff8a3d, gradientMap: gradient });
    const head = new Mesh(new SphereGeometry(9, 10, 8), skin);
    head.position.set(0, 20, 8);
    const torso = new Mesh(new BoxGeometry(17, 13, 14), bag);
    torso.position.set(0, 9, 14);
    this.fallbackPilot.add(head, torso);
    this.fallbackBounds.setFromObject(this.fallbackPilot);
    this.body.add(this.fallbackPilot, this.pilot);
    this.body.matrixAutoUpdate = false;
    this.group.add(this.body, this.trails.mesh);

    this.bubble = new Mesh(
      new SphereGeometry(1, 18, 14),
      new MeshBasicMaterial({ color: 0x49cce3, transparent: true, opacity: 0.2, depthWrite: false }),
    );
    this.bubble.scale.set(92, 62, 92);
    this.bubble.visible = false;
    this.group.add(this.bubble);

    this.shadow = new Mesh(
      new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ map: shadowTexture(), transparent: true, opacity: 0.3, depthWrite: false }),
    );
    this.shadow.renderOrder = -4;

    this.sprite = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ side: DoubleSide, alphaToCoverage: true, alphaTest: 0.2, fog: false }),
    );
    this.sprite.visible = false;
    this.group.add(this.sprite);
    this.setLook(DEFAULT_PLANE_LOOK, {});
  }

  /** Modo calmo (movimento reduzido ou qualidade baixa): sem balanço, acrobacia ou rastro. */
  setCalm(calm: boolean): void {
    this.calm = calm;
  }

  /** Efeitos fortes desligados: só um tom quente na batida, sem rastros. */
  setStrongEffects(strong: boolean): void {
    this.strong = strong;
  }

  /** Contorno do avião: mais escuro no alto contraste. */
  setContrast(look: ContrastLook): void {
    const c = look.enabled ? look.edgeColor : PENCIL_COLOR;
    this.edgeMaterial.color.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, "srgb");
  }

  /** Dobradura, cor e padrão do hangar e escolhas do piloto; só refaz o que mudou. */
  setLook(plane: PlaneLook, pilot: Readonly<Record<string, string>>): void {
    const key = `${plane.model}|${plane.color}|${plane.pattern}`;
    if (key !== this.planeKey) {
      this.planeKey = key;
      const geometry = paperPlaneModelGeometry(plane.model, PLANE_SPAN, PLANE_LENGTH, KEEL_DEPTH);
      this.wings.geometry.dispose();
      this.edges.geometry.dispose();
      this.wings.geometry = geometry;
      geometry.computeBoundingBox();
      if (geometry.boundingBox !== null) this.span = geometry.boundingBox.max.x - geometry.boundingBox.min.x;
      this.edges.geometry = new EdgesGeometry(geometry, 20);
      this.texture?.dispose();
      this.texture = planeTexture(plane.pattern, plane.color);
      this.paper.map = this.texture;
      if (this.texture === null) this.paper.color.set(paperCss(plane.color));
      else this.paper.color.set(0xffffff);
      this.paper.needsUpdate = true;
    }
    const wanted = pilotKey(pilot);
    if (wanted !== this.pilotWanted) {
      this.pilotWanted = wanted;
      this.pilotChoice = pilot;
      this.pilotBuilt = ""; // refaz o piloto no próximo quadro
    }
  }

  /** Avião pintado com o piloto (canvas já composto), ou null para voltar ao avião 3D. */
  setPaintedSprite(canvas: HTMLCanvasElement | null): void {
    this.spriteTexture?.dispose();
    this.spriteTexture = null;
    if (canvas === null) {
      this.sprite.material.map = null;
      this.sprite.visible = false;
      this.body.visible = true;
      return;
    }
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    this.spriteTexture = texture;
    this.sprite.material.map = texture;
    this.sprite.material.needsUpdate = true;
    const size = paintedPlaneSize(canvas.height / Math.max(1, canvas.width));
    this.sprite.scale.x = size.width;
    this.spriteHeight = size.height;
    this.sprite.visible = true;
    this.body.visible = false;
  }

  get painted(): boolean {
    return this.spriteTexture !== null;
  }

  /** Monta o piloto com os GLB que já chegaram; refaz quando chega modelo novo ou o visual muda. */
  private syncPilot(): void {
    const library = this.library;
    if (library === null) return;
    const names = pilotModels(this.pilotChoice).filter((name) => library.has(name));
    const built = `${this.pilotWanted}#${names.join(",")}`;
    if (built === this.pilotBuilt) return;
    this.pilotBuilt = built;
    this.clearPilot();
    if (!names.includes(FLIGHT_BODY_MODEL)) return; // sem corpo, fica o piloto de reserva
    const tints = pilotTints(this.pilotChoice);
    this.pilotBounds.makeEmpty();
    for (const name of names) {
      const model = library.get(name);
      if (model === undefined) continue;
      this.pilotBounds.union(model.box);
      for (const part of model.parts) {
        const tint = tintForPart(part.name, tints);
        const material = new MeshToonMaterial({ vertexColors: true, gradientMap: this.gradient, side: DoubleSide });
        if (tint !== null) material.color.setRGB(tint[0] / 255, tint[1] / 255, tint[2] / 255, "srgb");
        this.pilotMaterials.push(material);
        this.pilot.add(new Mesh(part.geometry, material));
      }
    }
    this.pilot.scale.setScalar(PILOT_SCALE);
    this.pilot.position.set(0, -this.pilotBounds.min.y * PILOT_SCALE + 2, 12);
    this.pilot.updateMatrix();
    this.pilotBounds.applyMatrix4(this.pilot.matrix);
    this.fallbackPilot.visible = false;
  }

  private clearPilot(): void {
    this.pilot.clear(); // as geometrias são da biblioteca
    for (const material of this.pilotMaterials) material.dispose();
    this.pilotMaterials = [];
    this.fallbackPilot.visible = true;
  }

  update(run: FlightRun, time: number): void {
    const library = this.library;
    if (library !== null && (library.version !== this.seenVersion || this.pilotBuilt === "")) {
      this.seenVersion = library.version;
      this.syncPilot();
    }
    const p = planePose(run.player, time, this.calm, this.pose);
    const bottom = this.painted ? this.placeSprite(p) : this.placeBody(p);
    // No rasante, aproximamos o conjunto pela linha de visão e reduzimos na mesma proporção.
    // Assim a asa não entra na água e a projeção continua alinhada com a colisão, mesmo nas curvas.
    const low = p.y + bottom;
    const scale = low < GROUND_CLEARANCE ? (CAMERA_HEIGHT - GROUND_CLEARANCE) / (CAMERA_HEIGHT - low) : 1;
    const camX = run.player.camX;
    this.group.scale.setScalar(scale);
    this.group.position.set(camX + (p.x - camX) * scale, CAMERA_HEIGHT + (p.y - CAMERA_HEIGHT) * scale, -p.z * scale);

    const span = this.painted ? this.sprite.scale.x : this.span;
    this.trails.update(run, p.roll, span, this.strong && !this.calm && !p.maneuver);

    // Lavagem coral localizada: a silhueta continua visível durante toda a invulnerabilidade.
    const impact = clamp(run.hitFlashTimer / HIT_FLASH_S, 0, 1);
    const recovery = run.invulnerableTimer / run.invulnerableDuration;
    const hit = 0.22 * recovery + (this.strong && !this.calm ? 0.78 : 0.18) * impact;
    this.paper.emissive.setRGB(0.5 * hit, 0.08 * hit, 0.03 * hit);
    this.sprite.material.color.setRGB(1, 1 - 0.5 * hit, 1 - 0.58 * hit);

    this.bubble.visible = run.shieldTimer > 0;
    this.bubble.material.opacity = 0.08 + 0.12 * Math.min(1, run.shieldTimer / 1.2);

    // sombra no chão: menor e mais fraca com a altura
    const shadow = planeShadow(p.y);
    this.shadow.position.set(p.x, 0.9, -p.z);
    this.shadow.scale.set(shadow.width, 1, shadow.depth);
    this.shadow.material.opacity = shadow.opacity;
  }

  /** Limite inferior da dobradura e do piloto no referencial do avião, depois de inclinar. */
  private placeBody(p: PlanePose): number {
    this.body.rotation.set(p.pitch, 0, p.roll);
    this.body.updateMatrix();
    this.bodyBounds.copy(this.fallbackPilot.visible ? this.fallbackBounds : this.pilotBounds);
    const wings = this.wings.geometry.boundingBox;
    if (wings !== null) this.bodyBounds.union(wings);
    return this.bodyBounds.applyMatrix4(this.body.matrix).min.y;
  }

  /**
   * Placa pintada: gira com a rolagem (no sentido da tela) e estica com a subida; na manobra, encolhe
   * na vertical com o cosseno da arfagem e vira de cabeça para baixo quando ele fica negativo.
   */
  private placeSprite(p: PlanePose): number {
    const vertical = Math.cos(p.pitch);
    const stretch = p.maneuver
      ? Math.max(MANEUVER_MIN_THICKNESS, Math.abs(vertical)) * (vertical < 0 ? -1 : 1)
      : 1 + p.pitch / 2.2;
    this.sprite.scale.y = this.spriteHeight * stretch;
    // pygame gira no sentido anti-horário para ângulos positivos, como o eixo z da cena visto da câmera
    this.sprite.rotation.set(0, 0, p.roll);
    const { x, y } = this.sprite.scale;
    return -(Math.abs(x * Math.sin(p.roll)) + Math.abs(y * Math.cos(p.roll))) / 2;
  }

  dispose(): void {
    this.trails.dispose();
    this.shadow.material.map?.dispose();
    this.shadow.material.dispose();
    this.shadow.geometry.dispose();
    this.bubble.material.dispose();
    this.bubble.geometry.dispose();
    for (const part of this.fallbackPilot.children) {
      if (part instanceof Mesh && part.material instanceof MeshToonMaterial) {
        part.geometry.dispose();
        part.material.dispose();
      }
    }
    this.spriteTexture?.dispose();
    this.sprite.geometry.dispose();
    this.sprite.material.dispose();
    this.clearPilot();
    this.texture?.dispose();
    this.wings.geometry.dispose();
    this.edges.geometry.dispose();
    this.paper.dispose();
    this.edgeMaterial.dispose();
  }
}
