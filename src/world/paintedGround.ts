/**
 * Texturas pintadas do chão do voo (como `PaintedGround` no Python): água do Negro e do Solimões,
 * solo do sertão e capim das margens. Cada célula se repete espelhada, então não há emenda, e
 * cobre 525 x 650 unidades do mundo (o ladrilho de 1024 px do Python cobre 1050 x 1300).
 */

import {
  LinearFilter,
  LinearMipmapLinearFilter,
  MirroredRepeatWrapping,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  UniformsLib,
  UniformsUtils,
  Vector2,
} from "three";
import type { Texture } from "three";

export const GROUND_CELL_X = 525;
export const GROUND_CELL_Z = 650;

export type GroundName = "negro" | "solimoes" | "solo" | "verde";
const NAMES: readonly GroundName[] = ["negro", "solimoes", "solo", "verde"];

/** As quatro texturas de chão, prontas para o Track copiar e ajustar a repetição. */
export type GroundSet = Readonly<Record<GroundName, Texture>>;

/**
 * Carrega a textura com a imagem já decodificada: sem isso o WebP só é decodificado no primeiro
 * `render()` que a usa, travando um quadro do voo. Se `decode()` falhar, fica a decodificação do envio.
 */
export function loadDecodedTexture(url: string): Promise<Texture> {
  return new TextureLoader().loadAsync(url).then((texture) =>
    (texture.image as HTMLImageElement).decode().then(
      () => texture,
      () => texture,
    ),
  );
}

/** Prepara a cópia de uma textura de chão para cobrir `width` x `length` unidades do mundo. */
export function groundCopy(source: Texture, width: number, length: number): Texture {
  const texture = source.clone();
  texture.wrapS = MirroredRepeatWrapping;
  texture.wrapT = MirroredRepeatWrapping;
  texture.repeat.set(width / GROUND_CELL_X, length / GROUND_CELL_Z);
  texture.needsUpdate = true;
  return texture;
}

/** Deslocamento da textura para a distância percorrida (o período espelhado é de duas células). */
export function groundOffset(distance: number): number {
  const period = (distance / GROUND_CELL_Z) % 2;
  return period < 0 ? period + 2 : period;
}

export class PaintedGround {
  private readonly textures = new Map<GroundName, Texture>();
  private loading: Promise<void> | null = null;
  private ground: GroundSet | null = null;
  private disposed = false;

  constructor(
    private readonly anisotropy: number = 1,
    private readonly baseUrl: string = `${import.meta.env.BASE_URL}art/voo/`,
    private readonly loader: (url: string) => Promise<Texture> = loadDecodedTexture,
  ) {}

  /** Carrega as quatro texturas; nunca rejeita (sem elas, o chão segue desenhado no código). */
  ensure(): Promise<void> {
    this.loading ??= Promise.all(
      NAMES.map((name) =>
        this.load(name)
          .then((texture) => {
            if (this.disposed) {
              texture.dispose();
              return;
            }
            texture.colorSpace = SRGBColorSpace;
            texture.anisotropy = this.anisotropy;
            texture.minFilter = LinearMipmapLinearFilter;
            texture.magFilter = LinearFilter;
            texture.generateMipmaps = true;
            texture.wrapS = MirroredRepeatWrapping;
            texture.wrapT = MirroredRepeatWrapping;
            this.textures.set(name, texture);
          })
          .catch((error: unknown) => console.warn(`Chão ${name} não carregou; fica o chão desenhado.`, error)),
      ),
    ).then(() => undefined);
    return this.loading;
  }

  private load(name: GroundName): Promise<Texture> {
    const original = `${this.baseUrl}chao_${name}.webp`;
    if (name !== "solo") return this.loader(original);
    // A camada de poeira e cascalho já está sobre a aquarela, sem outro passe ou textura na GPU.
    return this.loader(`${this.baseUrl}atmosfera_barro.webp`).catch(() => this.loader(original));
  }

  /** O conjunto completo, ou null enquanto falta alguma textura. */
  set(): GroundSet | null {
    if (this.ground !== null) return this.ground;
    const negro = this.textures.get("negro");
    const solimoes = this.textures.get("solimoes");
    const solo = this.textures.get("solo");
    const verde = this.textures.get("verde");
    if (negro === undefined || solimoes === undefined || solo === undefined || verde === undefined) return null;
    this.ground = { negro, solimoes, solo, verde };
    return this.ground;
  }

  dispose(): void {
    this.disposed = true;
    for (const texture of this.textures.values()) texture.dispose();
    this.textures.clear();
    this.ground = null;
  }
}

const RIVER_VERTEX = /* glsl */ `
#include <fog_pars_vertex>
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const RIVER_FRAGMENT = /* glsl */ `
#include <fog_pars_fragment>
uniform sampler2D tNegro;
uniform sampler2D tSolimoes;
uniform vec2 repeatUv;
uniform vec2 offsetUv;
uniform float travelled;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vec2 uv = vUv * repeatUv + offsetUv;
  // mesma curva da emenda do Python (painted_route.py), em unidades do mundo
  float s = travelled - vWorld.z;
  float seam = sin(s / 1100.0) * 45.0 + sin(s / 140.0) * 18.0 + sin(s / 170.0) * 32.0 + sin(s / 53.0) * 10.0;
  uv.x += seam * 0.00085;
  vec3 negro = texture2D(tNegro, uv).rgb;
  vec3 solimoes = texture2D(tSolimoes, uv).rgb;
  float t = smoothstep(seam - 10.0, seam + 10.0, vWorld.x);
  vec3 water = mix(negro, solimoes, t);

  // A luz do sol se quebra nas pinceladas claras do Solimões. A textura já tem mipmaps:
  // o brilho perde detalhe à distância junto com as ondas, sem ruído temporal.
  float reflection = vWorld.x - cameraPosition.x + 0.52 * vWorld.z + 85.0 * (solimoes.g - 0.56);
  float beam = 1.0 - smoothstep(0.0, 47.0 - 0.095 * vWorld.z, abs(reflection));
  float glint = smoothstep(0.55, 0.84, solimoes.g) * beam * t;
  water = mix(water, vec3(1.0, 0.93, 0.68), glint * 0.66);
  gl_FragColor = vec4(water, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

/** Lateral da emenda Negro/Solimões a `s` unidades do início do voo (a mesma conta do shader). */
export function riverSeam(s: number): number {
  return Math.sin(s / 1100) * 45 + Math.sin(s / 140) * 18 + Math.sin(s / 170) * 32 + Math.sin(s / 53) * 10;
}

/** Material do rio pintado: Negro à esquerda, Solimões à direita, emenda ondulada que corre com o voo. */
export function paintedRiverMaterial(set: GroundSet, width: number, length: number): ShaderMaterial {
  const uniforms = UniformsUtils.merge([
    UniformsLib.fog,
    {
      tNegro: { value: null },
      tSolimoes: { value: null },
      repeatUv: { value: new Vector2(width / GROUND_CELL_X, length / GROUND_CELL_Z) },
      offsetUv: { value: new Vector2() },
      travelled: { value: 0 },
    },
  ]);
  // merge clona os valores; as texturas entram depois para não serem copiadas
  (uniforms.tNegro as { value: Texture }).value = set.negro;
  (uniforms.tSolimoes as { value: Texture }).value = set.solimoes;
  return new ShaderMaterial({ vertexShader: RIVER_VERTEX, fragmentShader: RIVER_FRAGMENT, fog: true, uniforms });
}

/** Rola o rio pintado: `travelled` é a distância do voo, `sway` o leve balanço lateral da água. */
export function updatePaintedRiver(material: ShaderMaterial, travelled: number, offsetY: number, sway: number): void {
  const u = material.uniforms;
  (u.travelled as { value: number }).value = travelled;
  (u.offsetUv as { value: Vector2 }).value.set(sway, offsetY);
}
