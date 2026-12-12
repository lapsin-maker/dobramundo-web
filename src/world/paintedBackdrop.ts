/**
 * Paisagem pintada do voo, como na versão Python: a aquarela do bioma no estágio atual cobre o
 * fundo da tela (céu, cidade e margens distantes), e o chão e as margens próximas são desenhados
 * por cima. Entre estágios, a pintura nova chega primeiro pelo alto e desce até o avião
 * (`backdropBandAlpha`). O quadro termina na neblina do chão e não escreve profundidade.
 */

import {
  LinearFilter,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  Uniform,
  UniformsLib,
  UniformsUtils,
  Vector2,
} from "three";
import type { Texture } from "three";
import { CAMERA_HEIGHT, FOG_END, HEIGHT, HORIZON_Y, WIDTH } from "../rules/config";
import { clamp } from "../rules/util";
import { CAMERA_FAR } from "./coords";
import type { CameraSetup } from "./coords";
import { loadDecodedTexture } from "./paintedGround";
import { paintedStageMixInto } from "./paintedRoute";

/** Tamanho das pinturas (1132 x 650): 16 px de folga de cada lado para o leve deslize. */
export const PAINTING_WIDTH = WIDTH + 32;
export const PAINTING_HEIGHT = HEIGHT;
/** Deslize máximo, em pixels da pintura (como no Python). */
const MAX_SHIFT = 14;

const VERTEX = /* glsl */ `
uniform vec2 skyLimit;
varying vec2 vUv;
void main() {
  // O restante da tela já é coberto pelo chão.
  vUv = vec2(uv.x, 1.0 - (1.0 - uv.y) * skyLimit.x);
  gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D tA;
uniform sampler2D tB;
uniform sampler2D tBreeze;
uniform bool hasBreeze;
uniform float drift;
uniform float stage;
uniform vec2 skyLimit;
uniform vec3 fogColor;
uniform float progress;
uniform vec2 screen;
uniform float horizon;
uniform float k;
uniform float shift;
uniform vec2 painting;
uniform float refHorizon;
varying vec2 vUv;
void main() {
  float sx = vUv.x * screen.x;
  float sy = (1.0 - vUv.y) * screen.y;
  float px = (sx - screen.x * 0.5) / k + painting.x * 0.5 + shift;
  float py = (sy - horizon) / k + refHorizon;
  vec2 uv = vec2(clamp(px / painting.x, 0.0, 1.0), clamp(1.0 - py / painting.y, 0.0, 1.0));
  vec3 sky = texture2D(tA, uv).rgb;
  float band = clamp(progress * 1.5 - (py / painting.y) * 0.5, 0.0, 1.0);
  if (progress > 0.0) sky = mix(sky, texture2D(tB, uv).rgb, band);
  if (hasBreeze) {
    // Duas faixas de 1132 × 272: da fumaça das chaminés à volta das aves.
    vec2 wind = vec2((px + drift) / painting.x, (1.0 - clamp(py / 272.0, 0.0, 1.0)) * 0.5);
    vec4 veil = mix(texture2D(tBreeze, wind + vec2(0.0, 0.5)), texture2D(tBreeze, wind), (stage + band) * 0.5);
    sky = mix(sky, veil.rgb, veil.a);
  }
  gl_FragColor = vec4(sky, 1.0);
  #include <colorspace_fragment>
  // Mesma cor do chão distante, no mesmo espaço de cor de <fog_fragment>.
  gl_FragColor.rgb = mix(fogColor, gl_FragColor.rgb, smoothstep(0.0, 28.0, (skyLimit.y - sy) / k));
}
`;

/** Quanto a pintura desliza (pixels da pintura): segue um pouco a câmera e respira com a distância. */
export function backdropShift(camX: number, distance: number, reduced: boolean): number {
  if (reduced) return 0;
  return clamp(camX * 0.045 + Math.sin(distance / 1200) * 8, -MAX_SHIFT, MAX_SHIFT);
}

/** Pixels de tela por pixel da pintura: cobre a tela inteira com o horizonte no lugar. */
export function backdropScale(setup: CameraSetup): number {
  return Math.max(setup.width / WIDTH, setup.height / HEIGHT, setup.horizonPx / HORIZON_Y);
}

export class PaintedBackdrop {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;
  private readonly uniforms = {
    ...UniformsUtils.clone(UniformsLib.fog),
    tA: new Uniform<Texture | null>(null),
    tB: new Uniform<Texture | null>(null),
    tBreeze: new Uniform<Texture | null>(null),
    hasBreeze: { value: false },
    drift: { value: 0 },
    stage: { value: 0 },
    skyLimit: { value: new Vector2() },
    progress: { value: 0 },
    screen: { value: new Vector2(WIDTH, HEIGHT) },
    horizon: { value: HORIZON_Y },
    k: { value: 1 },
    shift: { value: 0 },
    painting: { value: new Vector2(PAINTING_WIDTH, PAINTING_HEIGHT) },
    refHorizon: { value: HORIZON_Y },
  };
  private readonly textures = new Map<string, Texture>();
  private readonly pending = new Map<string, Promise<void>>();
  private readonly failed = new Set<string>();
  private disposed = false;
  private readonly mix: [number, number, number] = [0, 0, 0];
  /** Nomes das pinturas por bioma (três estágios e a brisa), montados uma vez. */
  private readonly names = new Map<string, { stages: string[]; breeze: string }>();
  /** Entradas da última escrita dos uniformes de enquadramento (só mudam com a tela ou o bioma). */
  private readonly framed = { width: NaN, height: NaN, horizonPx: NaN, focalPx: NaN, biome: "" };

  constructor(
    private readonly baseUrl: string = `${import.meta.env.BASE_URL}art/voo/`,
    private readonly loader: (url: string) => Promise<Texture> = loadDecodedTexture,
  ) {
    this.material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      fog: true,
      uniforms: this.uniforms,
    });
    this.mesh = new Mesh(new PlaneGeometry(2, 2), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.visible = false;
  }

  private namesFor(biome: string): { stages: string[]; breeze: string } {
    let names = this.names.get(biome);
    if (names === undefined) {
      names = { stages: [0, 1, 2].map((stage) => `fundo_${biome}_${stage}`), breeze: `fundo_${biome}_brisa` };
      this.names.set(biome, names);
    }
    return names;
  }

  /** Carrega as três pinturas do bioma; nunca rejeita (sem elas, o voo fica no céu desenhado). */
  ensure(biome: string): Promise<void> {
    const names = this.namesFor(biome);
    const paintings = names.stages.map((name) => this.one(name));
    paintings.push(this.one(names.breeze));
    return Promise.all(paintings).then(() => undefined);
  }

  ready(biome: string): boolean {
    return this.namesFor(biome).stages.every((name) => this.textures.has(name));
  }

  private one(name: string): Promise<void> {
    if (this.textures.has(name) || this.failed.has(name)) return Promise.resolve();
    const running = this.pending.get(name);
    if (running !== undefined) return running;
    const job = this.loader(`${this.baseUrl}${name}.webp`)
      .then((texture) => {
        if (this.disposed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = SRGBColorSpace;
        texture.minFilter = LinearFilter;
        texture.magFilter = LinearFilter;
        texture.generateMipmaps = false;
        texture.needsUpdate = true;
        this.textures.set(name, texture);
      })
      .catch((error: unknown) => {
        this.failed.add(name);
        console.warn(`Pintura ${name} não carregou.`, error);
      })
      .finally(() => this.pending.delete(name));
    this.pending.set(name, job);
    return job;
  }

  /** Escolhe as pinturas do estágio e posiciona; devolve false se ainda não há pintura para mostrar. */
  update(setup: CameraSetup, biome: string, visual: number, camX: number, distance: number, reduced: boolean): boolean {
    const mix = paintedStageMixInto(visual, this.mix);
    const a = mix[0];
    const b = mix[1];
    const progress = mix[2];
    const names = this.namesFor(biome);
    const ta = this.textures.get(names.stages[a] as string);
    const tb = this.textures.get(names.stages[b] as string);
    if (ta === undefined || tb === undefined) {
      this.mesh.visible = false;
      return false;
    }
    const u = this.uniforms;
    u.tA.value = ta;
    u.tB.value = tb;
    const breeze = this.textures.get(names.breeze);
    u.tBreeze.value = breeze ?? null;
    u.hasBreeze.value = breeze !== undefined;
    u.drift.value = reduced ? 0 : Math.sin(distance / 2300) * 9;
    u.stage.value = a;
    u.progress.value = a === b ? 0 : progress;
    const framed = this.framed;
    if (
      framed.width !== setup.width ||
      framed.height !== setup.height ||
      framed.horizonPx !== setup.horizonPx ||
      framed.focalPx !== setup.focalPx ||
      framed.biome !== biome
    ) {
      framed.width = setup.width;
      framed.height = setup.height;
      framed.horizonPx = setup.horizonPx;
      framed.focalPx = setup.focalPx;
      framed.biome = biome;
      const ground = CAMERA_HEIGHT * setup.focalPx;
      u.skyLimit.value.set((setup.horizonPx + ground / FOG_END) / setup.height, setup.horizonPx + ground / CAMERA_FAR);
      // A linha d'água de Manaus está mais baixa na ilustração do que a ponte do São Francisco.
      u.refHorizon.value = biome === "amazonia" ? 237 : HORIZON_Y;
      u.screen.value.set(setup.width, setup.height);
      u.horizon.value = setup.horizonPx;
      u.k.value = backdropScale(setup);
    }
    u.shift.value = backdropShift(camX, distance, reduced);
    this.mesh.visible = true;
    return true;
  }

  hide(): void {
    this.mesh.visible = false;
  }

  dispose(): void {
    this.disposed = true;
    for (const texture of this.textures.values()) texture.dispose();
    this.textures.clear();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
