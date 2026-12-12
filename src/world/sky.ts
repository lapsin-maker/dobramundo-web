/**
 * Céu e fundo distante: gradiente, sol, nuvens e três camadas de silhuetas (floresta, cidade
 * industrial, torres solarpunk). Tudo fica atrás da pista; a neblina da pista termina na cor
 * do horizonte, então a emenda some.
 *
 * Ponto de troca para as aquarelas PNG (etapa 5): cada camada de silhueta tem `material.map`
 * (hoje nulo) e o céu pode receber um `scene.background` de textura.
 */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
} from "three";
import type { CanvasTexture } from "three";
import { CAMERA_HEIGHT, FOV, SKY_DRIFT_PX } from "../rules/config";
import { smoothstep } from "../rules/util";
import type { ScenePalette } from "./palette";
import { buildSilhouetteGeometry, silhouetteProfile } from "./silhouette";
import type { SilhouetteKind } from "./silhouette";
import { softDiscTexture } from "./textures";

const SKY_Z = 3350;
const SKY_HALF_WIDTH = 12000;
/** [altura do mundo, mistura 0 = horizonte .. 1 = topo], de baixo para cima. */
const SKY_STOPS: readonly (readonly [number, number])[] = [
  [-500, 0],
  [CAMERA_HEIGHT, 0],
  [420, 0.3],
  [1000, 0.62],
  [1700, 0.88],
  [2700, 1],
];

interface LayerSpec {
  z: number;
  /** Altura em pixels (tela de referência) acima do horizonte para um perfil de 0,5. */
  px: number;
  /** Quanto o ar encobre a camada (0 = cor própria, 1 = cor do horizonte). */
  haze: number;
  seed: number;
}

// De trás para frente. O material ignora a neblina da cena e mistura com o horizonte por conta própria.
const LAYERS: readonly LayerSpec[] = [
  { z: 2950, px: 30, haze: 0.74, seed: 11 },
  { z: 2550, px: 46, haze: 0.55, seed: 23 },
  { z: 2150, px: 64, haze: 0.36, seed: 37 },
];

function skyGeometry(): BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  SKY_STOPS.forEach(([y], r) => {
    positions.push(-SKY_HALF_WIDTH, y, 0, SKY_HALF_WIDTH, y, 0);
    if (r > 0) indices.push(r * 2 - 2, r * 2 - 1, r * 2, r * 2 - 1, r * 2 + 1, r * 2);
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  return g;
}

class SilhouetteLayer {
  readonly forest: Mesh;
  readonly city: Mesh;
  readonly solar: Mesh;
  readonly meshes: Mesh[];

  constructor(
    readonly spec: LayerSpec,
    index: number,
  ) {
    const height = (CAMERA_HEIGHT + (spec.px * spec.z) / FOV) / 0.5;
    const width = spec.z * 7;
    const columns = 150;
    const make = (kind: SilhouetteKind, stepped: boolean): Mesh => {
      const geometry = buildSilhouetteGeometry(silhouetteProfile(kind, columns, spec.seed), width, height, stepped);
      const material = new MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        depthWrite: false,
        fog: false,
        side: DoubleSide,
      });
      const mesh = new Mesh(geometry, material);
      mesh.position.set(0, 0, -spec.z);
      mesh.renderOrder = -90 + index;
      mesh.frustumCulled = false;
      return mesh;
    };
    this.forest = make("forest", false);
    this.city = make("city", true);
    this.solar = make("solar", true);
    this.meshes = [this.forest, this.city, this.solar];
  }

  tint(mesh: Mesh, base: Color, horizon: Color, opacity: number): void {
    const material = mesh.material as MeshBasicMaterial;
    material.color.copy(base).lerp(horizon, this.spec.haze);
    material.opacity = opacity;
    mesh.visible = opacity > 0.01;
  }
}

export class SkyBackdrop {
  readonly group = new Group();
  private readonly gradient: Mesh;
  private readonly gradientColors: BufferAttribute;
  private readonly glow: Mesh;
  private readonly core: Mesh;
  private readonly clouds: Mesh[] = [];
  private readonly layers: SilhouetteLayer[];
  private readonly disc: CanvasTexture;
  private readonly tmpA = new Color();
  private readonly tmpB = new Color();
  private cloudsVisible = true;
  private reducedMotion = false;

  constructor() {
    const geometry = skyGeometry();
    this.gradientColors = new BufferAttribute(new Float32Array(SKY_STOPS.length * 2 * 3), 3);
    geometry.setAttribute("color", this.gradientColors);
    this.gradient = new Mesh(
      geometry,
      new MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false, depthTest: false }),
    );
    this.gradient.position.set(0, 0, -SKY_Z);
    this.gradient.renderOrder = -100;
    this.gradient.frustumCulled = false;
    this.group.add(this.gradient);

    this.disc = softDiscTexture(128);
    const discMaterial = (): MeshBasicMaterial =>
      new MeshBasicMaterial({
        map: this.disc,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        fog: false,
        blending: AdditiveBlending,
      });
    const quad = new PlaneGeometry(1, 1);
    this.glow = new Mesh(quad, discMaterial());
    this.glow.renderOrder = -99;
    this.core = new Mesh(quad, discMaterial());
    this.core.renderOrder = -98;
    this.group.add(this.glow, this.core);

    for (let i = 0; i < 7; i++) {
      const material = new MeshBasicMaterial({
        map: this.disc,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        fog: false,
      });
      const cloud = new Mesh(quad, material);
      cloud.renderOrder = -97;
      cloud.userData["seed"] = i;
      this.clouds.push(cloud);
      this.group.add(cloud);
    }

    this.layers = LAYERS.map((spec, i) => new SilhouetteLayer(spec, i));
    for (const layer of this.layers) this.group.add(...layer.meshes);
  }

  setCloudsVisible(visible: boolean): void {
    this.cloudsVisible = visible;
  }

  /** Movimento reduzido: as nuvens ficam paradas. */
  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  update(p: ScenePalette, camX: number, time: number, green: number, solar: number): void {
    // gradiente: cada linha mistura horizonte e topo; só reenvia o buffer quando alguma cor mudou
    const colors = this.gradientColors.array as Float32Array;
    let changed = false;
    for (let r = 0; r < SKY_STOPS.length; r++) {
      const stop = SKY_STOPS[r] as readonly [number, number];
      this.tmpA.copy(p.skyHorizon).lerp(p.skyTop, stop[1]);
      const i = r * 6;
      const cr = Math.fround(this.tmpA.r);
      const cg = Math.fround(this.tmpA.g);
      const cb = Math.fround(this.tmpA.b);
      if (
        colors[i] !== cr ||
        colors[i + 1] !== cg ||
        colors[i + 2] !== cb ||
        colors[i + 3] !== cr ||
        colors[i + 4] !== cg ||
        colors[i + 5] !== cb
      ) {
        this.gradientColors.setXYZ(r * 2, this.tmpA.r, this.tmpA.g, this.tmpA.b);
        this.gradientColors.setXYZ(r * 2 + 1, this.tmpA.r, this.tmpA.g, this.tmpA.b);
        changed = true;
      }
    }
    if (changed) this.gradientColors.needsUpdate = true;
    this.gradient.position.x = camX;

    // sol: um pouco acima do horizonte, à direita
    const sunX = camX * 0.97 + 1500;
    const sunY = CAMERA_HEIGHT + 640;
    this.glow.position.set(sunX, sunY, -3200);
    this.glow.scale.set(2600, 2600, 1);
    (this.glow.material as MeshBasicMaterial).color.copy(p.sun).multiplyScalar(0.32 * p.sunStrength);
    this.core.position.set(sunX, sunY, -3199);
    this.core.scale.set(820, 820, 1);
    (this.core.material as MeshBasicMaterial).color.copy(p.sun).multiplyScalar(0.9 * p.sunStrength);

    // nuvens: manchas largas que deslizam devagar
    for (const cloud of this.clouds) {
      cloud.visible = this.cloudsVisible;
      if (!this.cloudsVisible) continue;
      const i = cloud.userData["seed"] as number;
      const cz = 3050 - (i % 3) * 120;
      const span = cz * 3.2;
      const drift = ((this.reducedMotion ? 0 : time) * (SKY_DRIFT_PX * 3000 + i * 4) + i * 1130) % span;
      cloud.position.set(camX * 0.95 - span / 2 + drift, CAMERA_HEIGHT + 500 + ((i * 337) % 900), -cz);
      cloud.scale.set(1300 + (i % 4) * 300, 280 + (i % 3) * 90, 1);
      const material = cloud.material as MeshBasicMaterial;
      material.color.copy(p.skyHorizon).lerp(this.tmpB.set(0xffffff), 0.55);
      material.opacity = 0.26 + 0.2 * p.clarity;
    }

    // silhuetas
    for (let i = 0; i < this.layers.length; i++) {
      const layer = this.layers[i] as SilhouetteLayer;
      const near = i / (this.layers.length - 1); // 0 distante, 1 perto
      // floresta: sempre na camada distante; nas outras cresce com o verde (Amazônia)
      const forestOpacity = i === 0 ? 1 : smoothstep(0.25 + 0.75 * green * (1 - 0.2 * near));
      const cityOpacity = i === 0 ? 0 : (1 - smoothstep(green * 1.4)) * (i === 2 ? 0.9 : 1);
      const solarOpacity = i === 0 ? 0 : solar;
      layer.tint(layer.forest, p.forestFar, p.skyHorizon, Math.min(1, forestOpacity));
      layer.tint(layer.city, p.cityFar, p.skyHorizon, cityOpacity);
      layer.tint(layer.solar, p.solarFar, p.skyHorizon, solarOpacity);
      for (const mesh of layer.meshes) mesh.position.x = camX * 0.9;
    }
  }

  dispose(): void {
    this.disc.dispose();
    this.group.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        (o.material as MeshBasicMaterial).dispose();
      }
    });
  }
}
