/**
 * Fauna regional no cenário 3D: o encontro de `RegionalLife` vira duas placas em pé (as duas poses
 * que se alternam), com transparência e a base no chão, ao lado da pista. As texturas são WebP
 * cortados do atlas aquarelado e chegam por bioma (nada vai para o download inicial). Em alto
 * contraste cada pose ganha uma placa escura logo atrás, no lugar do contorno.
 */

import { DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { PENCIL_COLOR } from "./contrast";
import type { Color as Rgb } from "../rules/util";
import type { CutoutLibrary } from "./cutoutLibrary";
import { FAUNA_FRAMES, FAUNA_SIZES, RegionalLife, faunaFlipped, faunaWorldHeight } from "./regionalLife";
import type { FaunaWorld } from "./regionalLife";

const ALPHA_CUT = 0.04;
const OUTLINE_SCALE = 1.06;
/** A segunda pose fica um pouco à frente da primeira, para não brigar na profundidade. */
const POSE_OFFSET = 0.5;

interface Pose {
  mesh: Mesh;
  material: MeshBasicMaterial;
  outline: Mesh;
  outlineMaterial: MeshBasicMaterial;
}

export class FaunaLayer {
  readonly group = new Group();
  private readonly geometry = new PlaneGeometry(1, 1);
  private readonly life = new RegionalLife();
  private readonly poses: Pose[] = [];
  private visible = true;
  private outlines = false;
  private reduced = false;

  constructor(private readonly library: CutoutLibrary) {
    for (let i = 0; i < 2; i++) this.poses.push(this.makePose());
    this.setOutline(false, PENCIL_COLOR);
    this.hideAll();
  }

  private makePose(): Pose {
    const material = new MeshBasicMaterial({
      transparent: true,
      alphaTest: ALPHA_CUT,
      depthWrite: false,
      side: DoubleSide,
    });
    const outlineMaterial = new MeshBasicMaterial({
      transparent: true,
      alphaTest: ALPHA_CUT,
      depthWrite: false,
      side: DoubleSide,
    });
    const outline = new Mesh(this.geometry, outlineMaterial);
    const mesh = new Mesh(this.geometry, material);
    for (const m of [outline, mesh]) {
      m.frustumCulled = false;
      m.renderOrder = -5;
      this.group.add(m);
    }
    return { mesh, material, outline, outlineMaterial };
  }

  /** "Baixa" qualidade esconde a fauna. */
  setVisible(visible: boolean): void {
    this.visible = visible;
  }

  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
  }

  /** Alto contraste: placa escura (cor `edge`, sRGB 0..255) atrás do bicho. */
  setOutline(visible: boolean, edge: Rgb): void {
    this.outlines = visible;
    for (const pose of this.poses)
      pose.outlineMaterial.color.setRGB(edge[0] / 255, edge[1] / 255, edge[2] / 255, "srgb");
  }

  private hideAll(): void {
    for (const pose of this.poses) {
      pose.mesh.visible = false;
      pose.outline.visible = false;
    }
  }

  update(world: FaunaWorld): void {
    if (!this.visible) {
      this.hideAll();
      return;
    }
    const event = this.life.encounter(world, this.reduced);
    this.hideAll();
    if (event === null || event.opacity < 0.01) return;
    const height = faunaWorldHeight(event.z);
    const weights = [1 - event.mix, event.mix] as const;
    for (let i = 0; i < 2; i++) {
      const pose = this.poses[i] as Pose;
      const frame = event.pair[i] as number;
      const texture = this.library.get(FAUNA_FRAMES[frame] as string);
      const weight = weights[i] as number;
      if (texture === undefined || weight < 0.01) continue;
      const size = FAUNA_SIZES[frame] as readonly [number, number];
      const width = (height * size[0]) / size[1];
      const flip = faunaFlipped(event.side, frame) ? -1 : 1;
      const opacity = event.opacity * weight;
      pose.material.map = texture;
      pose.outlineMaterial.map = texture;
      pose.material.opacity = opacity;
      pose.outlineMaterial.opacity = opacity;
      const z = -(event.z + i * POSE_OFFSET);
      pose.mesh.position.set(event.x, event.y + height / 2, z);
      pose.mesh.scale.set(width * flip, height, 1);
      pose.mesh.visible = true;
      pose.outline.position.set(event.x, event.y + height / 2, z - 0.25);
      pose.outline.scale.set(width * flip * OUTLINE_SCALE, height * OUTLINE_SCALE, 1);
      pose.outline.visible = this.outlines;
    }
  }

  dispose(): void {
    for (const pose of this.poses) {
      pose.material.dispose(); // a textura é da biblioteca
      pose.outlineMaterial.dispose();
    }
    this.geometry.dispose();
  }
}
