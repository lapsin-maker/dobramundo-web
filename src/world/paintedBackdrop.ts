/**
 * Paisagem pintada do voo, como na versão Python: a aquarela do bioma no estágio atual cobre o
 * fundo da tela (céu, cidade e margens distantes), e o chão e as margens próximas são desenhados
 * por cima. Entre estágios, a pintura nova chega primeiro pelo alto e desce até o avião
 * (`backdropBandAlpha`). Desenhada num quadro de tela cheia, antes de tudo e sem profundidade.
 */

import { LinearFilter, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector2 } from "three";
import type { Texture } from "three";
import { HEIGHT, HORIZON_Y, WIDTH } from "../rules/config";
import { clamp } from "../rules/util";
import type { CameraSetup } from "./coords";
import { paintedStageMix } from "./paintedRoute";

/** Tamanho das pinturas (1132 x 650): 16 px de folga de cada lado para o leve deslize. */
export const PAINTING_WIDTH = WIDTH + 32;
export const PAINTING_HEIGHT = HEIGHT;
/** Deslize máximo, em pixels da pintura (como no Python). */
const MAX_SHIFT = 14;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D tA;
uniform sampler2D tB;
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
  vec4 a = texture2D(tA, uv);
  vec4 b = texture2D(tB, uv);
  float band = clamp(progress * 1.5 - (py / painting.y) * 0.5, 0.0, 1.0);
  gl_FragColor = vec4(mix(a.rgb, b.rgb, band), 1.0);
  #include <colorspace_fragment>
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
  private readonly textures = new Map<string, Texture>();
  private readonly pending = new Map<string, Promise<void>>();
  private readonly failed = new Set<string>();

  constructor(
    private readonly baseUrl: string = `${import.meta.env.BASE_URL}art/voo/`,
    private readonly loader: (url: string) => Promise<Texture> = (url) => new TextureLoader().loadAsync(url),
  ) {
    this.material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tA: { value: null },
        tB: { value: null },
        progress: { value: 0 },
        screen: { value: new Vector2(WIDTH, HEIGHT) },
        horizon: { value: HORIZON_Y },
        k: { value: 1 },
        shift: { value: 0 },
        painting: { value: new Vector2(PAINTING_WIDTH, PAINTING_HEIGHT) },
        refHorizon: { value: HORIZON_Y },
      },
    });
    this.mesh = new Mesh(new PlaneGeometry(2, 2), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.visible = false;
  }

  /** Carrega as três pinturas do bioma; nunca rejeita (sem elas, o voo fica no céu desenhado). */
  ensure(biome: string): Promise<void> {
    return Promise.all([0, 1, 2].map((stage) => this.one(`fundo_${biome}_${stage}`))).then(() => undefined);
  }

  ready(biome: string): boolean {
    return [0, 1, 2].every((stage) => this.textures.has(`fundo_${biome}_${stage}`));
  }

  private one(name: string): Promise<void> {
    if (this.textures.has(name) || this.failed.has(name)) return Promise.resolve();
    const running = this.pending.get(name);
    if (running !== undefined) return running;
    const job = this.loader(`${this.baseUrl}${name}.webp`)
      .then((texture) => {
        texture.colorSpace = SRGBColorSpace;
        texture.minFilter = LinearFilter;
        texture.magFilter = LinearFilter;
        texture.generateMipmaps = false;
        texture.needsUpdate = true;
        this.textures.set(name, texture);
      })
      .catch((error: unknown) => {
        this.failed.add(name);
        console.warn(`Pintura ${name} não carregou; o voo usa o céu desenhado.`, error);
      })
      .finally(() => this.pending.delete(name));
    this.pending.set(name, job);
    return job;
  }

  /** Escolhe as pinturas do estágio e posiciona; devolve false se ainda não há pintura para mostrar. */
  update(setup: CameraSetup, biome: string, visual: number, camX: number, distance: number, reduced: boolean): boolean {
    const [a, b, progress] = paintedStageMix(visual);
    const ta = this.textures.get(`fundo_${biome}_${a}`);
    const tb = this.textures.get(`fundo_${biome}_${b}`);
    if (ta === undefined || tb === undefined) {
      this.mesh.visible = false;
      return false;
    }
    const u = this.material.uniforms;
    (u.tA as { value: Texture }).value = ta;
    (u.tB as { value: Texture }).value = tb;
    (u.progress as { value: number }).value = a === b ? 0 : progress;
    (u.screen as { value: Vector2 }).value.set(setup.width, setup.height);
    (u.horizon as { value: number }).value = setup.horizonPx;
    (u.k as { value: number }).value = backdropScale(setup);
    (u.shift as { value: number }).value = backdropShift(camX, distance, reduced);
    this.mesh.visible = true;
    return true;
  }

  hide(): void {
    this.mesh.visible = false;
  }

  dispose(): void {
    for (const texture of this.textures.values()) texture.dispose();
    this.textures.clear();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
