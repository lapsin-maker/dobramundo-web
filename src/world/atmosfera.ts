import { MeshBasicMaterial } from "three";
import type { Color, Texture } from "three";
import { FOG_END, FOG_START } from "../rules/config";
import { clamp, smoothstep } from "../rules/util";
import type { InstancePool } from "./instancePool";
import type { PaintedPlacement } from "./paintedRoute";

/** Duas aquarelas de 512 × 256 no mesmo atlas: margem industrial em cima, recuperada embaixo. */
export function shoreMaterial(texture: Texture): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, fog: true });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
          vec2 uv = vec2(mix(vMapUv.x, 1.0 - vMapUv.x, vColor.g), vMapUv.y * 0.5);
          vec4 oldShore = texture2D(map, uv + vec2(0.0, 0.5));
          vec4 newShore = texture2D(map, uv);
          diffuseColor = mix(oldShore, newShore, vColor.r);
          diffuseColor.a *= vColor.b;
        `,
      )
      .replace("#include <color_fragment>", "");
  };
  material.customProgramCacheKey = () => "painted-shore";
  return material;
}

/** A mancha assenta a fileira da frente no chão. O lado interno fica fora das três faixas de voo. */
export function placeShore(
  pool: InstancePool,
  item: PaintedPlacement,
  half: number,
  river: boolean,
  recovery: number,
  color: Color,
): void {
  const fade = 1 - smoothstep(clamp((item.z - FOG_START) / (FOG_END - FOG_START), 0, 1));
  if (fade <= 0.01) return;
  // As casas alternam entre três recuos; varia a escala da vegetação, sem mover a linha d'água.
  const scale = 0.9 + (Math.abs(item.x) - 530) / 640;
  const x = half + (river ? 169 : 200) * scale;
  color.setRGB(recovery, item.side < 0 ? 1 : 0, fade);
  pool.add(item.side * x, 1, -item.z, 512 * scale, 256 * scale, 1, color, 0, -Math.PI / 2);
}
