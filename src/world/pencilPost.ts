/**
 * Acabamento de papel e aquarela em um único passe de tela cheia: contorno a lápis (diferença
 * de profundidade, uma tomada em cruz de 5 pontos), grão de papel e leve variação de pigmento.
 * A cena vai para um alvo com MSAA e textura de profundidade; o passe lê os dois e escreve na
 * tela. O QualityGovernor pode desligar tudo (a cena volta a ser desenhada direto na tela).
 */

import {
  BufferGeometry,
  Color,
  DepthTexture,
  Float32BufferAttribute,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  UnsignedIntType,
  Vector2,
  WebGLRenderTarget,
} from "three";
import type { Camera, WebGLRenderer } from "three";
import { FOG_END, FOG_START } from "../rules/config";
import { CAMERA_FAR, CAMERA_NEAR } from "./coords";
import { PENCIL_COLOR } from "./contrast";
import type { Color as Rgb } from "../rules/util";

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 texel;
uniform float nearPlane;
uniform float farPlane;
uniform float edgeStrength;
uniform float edgeWidth;
uniform vec3 edgeColor;
uniform float grain;
uniform float pigment;
uniform float fadeNear;
uniform float fadeFar;
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// 2*n*f / z: cresce com a proximidade e é afim na tela em superfícies planas (o chão não vira linha)
float invZ(float d) {
  return farPlane + nearPlane - (2.0 * d - 1.0) * (farPlane - nearPlane);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 wobble = (vec2(vnoise(px * 0.07), vnoise(px * 0.07 + 17.0)) - 0.5) * 1.1;
  vec2 uv = vUv + wobble * texel;
  vec2 o = texel * edgeWidth;
  float wc = invZ(texture2D(tDepth, uv).x);
  float wl = invZ(texture2D(tDepth, uv - vec2(o.x, 0.0)).x);
  float wr = invZ(texture2D(tDepth, uv + vec2(o.x, 0.0)).x);
  float wd = invZ(texture2D(tDepth, uv - vec2(0.0, o.y)).x);
  float wu = invZ(texture2D(tDepth, uv + vec2(0.0, o.y)).x);
  float lap = abs(wl + wr - 2.0 * wc) + abs(wu + wd - 2.0 * wc);
  float wnear = max(max(wc, wl), max(max(wr, wd), wu));
  float rel = lap / wnear;
  float zNear = 2.0 * nearPlane * farPlane / wnear;
  float e = smoothstep(0.08, 0.2, rel) * (1.0 - smoothstep(fadeNear, fadeFar, zNear));
  e *= edgeStrength * (0.72 + 0.56 * vnoise(px * 0.3));

  vec3 col = texture2D(tColor, vUv).rgb;
  col = mix(col, col * 0.35 + edgeColor * 0.65, clamp(e, 0.0, 1.0));

  // pigmento: manchas largas que mexem de leve na saturação e no brilho (ancoradas no papel).
  // Senos entortados, contínuos por construção: o ruído de valor em células largas deixava emendas retas no chão.
  float pn = 0.5
    + 0.18 * sin(px.x * 0.011 + 2.1 * sin(px.y * 0.0071))
    + 0.16 * sin(px.y * 0.013 + 1.7 * sin(px.x * 0.0057 + 1.3))
    + 0.12 * sin((px.x + px.y) * 0.029 + 1.9 * sin(px.x * 0.017 - px.y * 0.011));
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(lum), (pn - 0.5) * 0.3 * pigment);
  col *= 1.0 + (pn - 0.5) * 0.14 * pigment;

  // grão do papel: pontinhos e fibras
  float g = hash(floor(px)) - 0.5;
  float fib = vnoise(px * vec2(0.8, 0.11)) - 0.5;
  col *= 1.0 + (g * 0.8 + fib * 0.6) * grain;

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export interface PencilLook {
  edgeStrength: number;
  /** Largura do traço em pixels de CSS. */
  edgeWidth: number;
  edgeColor: Rgb;
}

export class PencilPost {
  private readonly target: WebGLRenderTarget;
  private readonly material: ShaderMaterial;
  private readonly uniforms;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: Mesh;
  private readonly size = new Vector2();
  private pixelRatio = 1;
  private edgeWidthCss = 1;
  /** O alvo foi liberado (passe desligado) e ainda não voltou a ser usado. */
  private released = false;

  constructor(
    private readonly renderer: WebGLRenderer,
    samples = 4,
  ) {
    this.target = PencilPost.makeTarget(1, 1, samples);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geometry.setAttribute("uv", new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.uniforms = {
      tColor: { value: this.target.texture },
      tDepth: { value: this.target.depthTexture },
      texel: { value: new Vector2(1, 1) },
      nearPlane: { value: CAMERA_NEAR },
      farPlane: { value: CAMERA_FAR },
      edgeStrength: { value: 0.75 },
      edgeWidth: { value: 1 },
      edgeColor: { value: new Color() },
      grain: { value: 0.07 },
      pigment: { value: 1 },
      fadeNear: { value: FOG_START },
      fadeFar: { value: FOG_END - 150 },
    };
    this.material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: this.uniforms,
    });
    this.quad = new Mesh(geometry, this.material);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.setLook({ edgeStrength: 0.85, edgeWidth: 1.7, edgeColor: PENCIL_COLOR });
  }

  private static makeTarget(width: number, height: number, samples: number): WebGLRenderTarget {
    const depthTexture = new DepthTexture(width, height);
    depthTexture.type = UnsignedIntType;
    const target = new WebGLRenderTarget(width, height, { samples, depthTexture, depthBuffer: true });
    target.texture.colorSpace = SRGBColorSpace;
    return target;
  }

  setLook(look: PencilLook): void {
    const u = this.uniforms;
    u.edgeStrength.value = look.edgeStrength;
    u.edgeColor.value.setRGB(look.edgeColor[0] / 255, look.edgeColor[1] / 255, look.edgeColor[2] / 255, SRGBColorSpace);
    this.edgeWidthCss = look.edgeWidth;
    this.applyWidth();
  }

  private applyWidth(): void {
    this.uniforms.edgeWidth.value = Math.max(1, this.edgeWidthCss * this.pixelRatio);
  }

  /**
   * Libera a memória de vídeo do alvo enquanto o passe está desligado; o three refaz o alvo,
   * com o mesmo tamanho e formato, no próximo uso.
   */
  release(): void {
    if (this.released) return;
    this.released = true;
    this.target.dispose();
  }

  /**
   * Prepara os programas da cena para o alvo do passe e o do próprio passe para a tela, sem
   * desenhar nada. Devolve o pedido assíncrono do three (programas prontos para uso).
   */
  compile(scene: Scene, camera: Camera): Promise<unknown> {
    const renderer = this.renderer;
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    try {
      renderer.compile(scene, camera);
    } finally {
      renderer.setRenderTarget(previous);
    }
    return renderer.compileAsync(this.scene, this.camera);
  }

  /** Acompanha o tamanho do buffer de desenho do renderizador. */
  sync(): void {
    this.renderer.getDrawingBufferSize(this.size);
    const w = Math.max(1, Math.floor(this.size.x));
    const h = Math.max(1, Math.floor(this.size.y));
    this.released = false;
    this.pixelRatio = this.renderer.getPixelRatio();
    if (w !== this.target.width || h !== this.target.height) {
      this.target.setSize(w, h);
      this.uniforms.texel.value.set(1 / w, 1 / h);
    }
    this.applyWidth();
  }

  render(scene: Scene, camera: Camera): void {
    const renderer = this.renderer;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.quad.geometry.dispose();
    this.material.dispose();
  }
}
