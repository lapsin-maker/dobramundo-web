/** Avião de papel, piloto, sombra e escudo. Pose: posição do jogador, rolagem, balanço e manobra. */

import {
  BoxGeometry,
  Color,
  DoubleSide,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  SphereGeometry,
} from "three";
import type { DataTexture } from "three";
import { MANEUVER_STYLES } from "../content";
import {
  HIT_FLASH_S,
  MAX_VERTICAL_SPEED,
  PAPER_FLUTTER_DEG,
  PITCH_STRETCH,
  PLANE_WIDTH,
  PLAYER_Z,
} from "../rules/config";
import type { FlightRun } from "../rules/run";
import { clamp } from "../rules/util";
import { paperPlaneGeometry } from "./paperPlane";
import { groundDisc } from "./shapes";

const DEG = Math.PI / 180;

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
  const pose = player.maneuverPose();
  out.x = player.x;
  out.y = player.y + bob;
  out.z = PLAYER_Z;
  out.depthScale = 1;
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
    }
  }
  return out;
}

export class PlaneActor {
  readonly group = new Group();
  readonly shadow: Mesh;
  private readonly body = new Group();
  private readonly paper: MeshToonMaterial;
  private readonly bubble: Mesh;
  private readonly pose: PlanePose = { x: 0, y: 0, z: PLAYER_Z, roll: 0, pitch: 0, depthScale: 1 };
  private readonly flash = new Color();
  private calm = false;

  constructor(gradient: DataTexture) {
    const geometry = paperPlaneGeometry(PLANE_WIDTH * 0.78, 100, 18);
    this.paper = new MeshToonMaterial({ color: 0xf7f1e3, gradientMap: gradient, side: DoubleSide });
    const wings = new Mesh(geometry, this.paper);
    const edges = new LineSegments(new EdgesGeometry(geometry, 20), new LineBasicMaterial({ color: 0x27345c }));
    this.body.add(wings, edges);

    // piloto: cabeça e mochila laranja, só para dar escala
    const skin = new MeshToonMaterial({ color: 0x6b4328, gradientMap: gradient });
    const bag = new MeshToonMaterial({ color: 0xff8a3d, gradientMap: gradient });
    const head = new Mesh(new SphereGeometry(9, 10, 8), skin);
    head.position.set(0, 20, 8);
    const torso = new Mesh(new BoxGeometry(17, 13, 14), bag);
    torso.position.set(0, 9, 14);
    this.body.add(head, torso);
    this.group.add(this.body);

    this.bubble = new Mesh(
      new SphereGeometry(1, 18, 14),
      new MeshBasicMaterial({ color: 0x40c4ff, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    this.bubble.scale.set(92, 62, 92);
    this.bubble.visible = false;
    this.group.add(this.bubble);

    this.shadow = new Mesh(
      groundDisc(),
      new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
    );
    this.shadow.renderOrder = -4;
  }

  /** Modo calmo (movimento reduzido ou qualidade baixa): sem balanço nem piscar. */
  setCalm(calm: boolean): void {
    this.calm = calm;
  }

  update(run: FlightRun, time: number): void {
    const p = planePose(run.player, time, this.calm, this.pose);
    this.group.position.set(p.x, p.y, -p.z);
    this.body.rotation.set(p.pitch, 0, p.roll);

    // pisca depois da colisão (como o Python); em modo calmo, só o clarão avermelhado
    const blink = !this.calm && run.invulnerableTimer > 0 && Math.floor(time * 14) % 2 === 1;
    this.group.visible = !blink;
    const hit = clamp(run.hitFlashTimer / HIT_FLASH_S, 0, 1);
    this.flash.setRGB(0.9 * hit, 0.1 * hit, 0.05 * hit);
    this.paper.emissive.copy(this.flash);

    const shield = run.shieldTimer > 0;
    this.bubble.visible = shield && (run.shieldTimer > 1.2 || Math.floor(time * 8) % 2 === 0);

    // sombra no chão: menor e mais fraca com a altura
    const width = PLANE_WIDTH * (1.1 - run.player.y / 800) * 0.5;
    this.shadow.position.set(p.x, 0.9, -PLAYER_Z);
    this.shadow.scale.set(width, 1, width * 0.62);
    (this.shadow.material as MeshBasicMaterial).opacity = (clamp(150 - run.player.y * 0.5, 40, 150) / 255) * 0.7;
    this.shadow.visible = this.group.visible || this.calm;
  }
}
