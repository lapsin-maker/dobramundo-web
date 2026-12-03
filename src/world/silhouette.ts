/**
 * Silhuetas de floresta e cidade ao longe, em camadas: faixas de malha com recortes simples.
 * O ponto de troca por aquarelas PNG (etapa 5) é `SilhouetteLayer.material.map`.
 */

import { BufferGeometry, Float32BufferAttribute } from "three";
import { createRng } from "../rules/rng";

export type SilhouetteKind = "forest" | "city" | "solar";

/**
 * Alturas (0..1) em `n` colunas. Floresta: copas arredondadas; cidade: blocos com chaminés;
 * solarpunk: blocos baixos com torres finas e telhados em ponta.
 */
export function silhouetteProfile(kind: SilhouetteKind, n: number, seed: number): number[] {
  const rng = createRng(seed);
  const out: number[] = new Array<number>(n).fill(0);
  if (kind === "forest") {
    // soma de lombadas arredondadas (copas) sobre uma base ondulada
    for (let i = 0; i < n; i++) out[i] = 0.28 + 0.1 * Math.sin(i * 0.11 + seed) + 0.06 * Math.sin(i * 0.37);
    const crowns = Math.floor(n / 5);
    for (let c = 0; c < crowns; c++) {
      const centre = rng.random() * n;
      const radius = rng.uniform(2.5, 7);
      const height = rng.uniform(0.12, 0.42);
      for (let i = Math.max(0, Math.floor(centre - radius)); i < Math.min(n, Math.ceil(centre + radius)); i++) {
        const d = (i - centre) / radius;
        const h = 0.3 + height * Math.sqrt(Math.max(0, 1 - d * d));
        out[i] = Math.max(out[i] ?? 0, h);
      }
    }
    return out.map((v) => Math.min(1, Math.max(0.1, v)));
  }
  let i = 0;
  while (i < n) {
    const w = rng.randint(2, 6);
    let h = rng.uniform(0.18, 0.62);
    if (kind === "city" && rng.random() < 0.12) h = rng.uniform(0.7, 0.95); // chaminé ou torre
    const narrow = (kind === "city" && h > 0.68) || (kind === "solar" && rng.random() < 0.18);
    const width = narrow ? 1 : w;
    if (kind === "solar" && narrow) h = rng.uniform(0.7, 1);
    for (let k = 0; k < width && i + k < n; k++) {
      let v = h;
      if (kind === "solar" && !narrow) v = h * (k === 0 || k === width - 1 ? 0.9 : 1); // quinas suaves
      out[i + k] = v;
    }
    i += width + (rng.random() < 0.4 ? 1 : 0);
  }
  return out;
}

/**
 * Faixa de triângulos: base em y = 0, topo em profile[i] * height; largura total `width`,
 * centrada em x = 0. Colunas em degraus (blocos) ou rampas (copas), conforme `stepped`.
 */
export function buildSilhouetteGeometry(
  profile: readonly number[],
  width: number,
  height: number,
  stepped: boolean,
): BufferGeometry {
  const n = profile.length;
  const dx = width / n;
  const pos: number[] = [];
  const push = (x: number, y: number): void => {
    pos.push(x, y, 0);
  };
  for (let i = 0; i < n; i++) {
    const x0 = -width / 2 + i * dx;
    const x1 = x0 + dx;
    const h0 = (profile[i] ?? 0) * height;
    const h1 = stepped ? h0 : (profile[Math.min(n - 1, i + 1)] ?? 0) * height;
    push(x0, 0);
    push(x1, 0);
    push(x0, h0);
    push(x1, 0);
    push(x1, h1);
    push(x0, h0);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
