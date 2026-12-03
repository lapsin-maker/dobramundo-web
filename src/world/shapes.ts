/** Geometrias low-poly do cenário (poucas faces, normais planas) e o degradê do material toon. */

import {
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  Float32BufferAttribute,
  IcosahedronGeometry,
  NearestFilter,
  OctahedronGeometry,
  RedFormat,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
} from "three";
import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Degradê de 4 tons: sombra suave, sem preto, como papel iluminado. */
export function toonGradient(): DataTexture {
  const data = new Uint8Array([120, 170, 220, 255]);
  const t = new DataTexture(data, data.length, 1, RedFormat);
  t.minFilter = NearestFilter;
  t.magFilter = NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/** Pinta todos os vértices de uma cor RGB (0..1) para o material usar vertexColors. */
function paint(g: BufferGeometry, r: number, gr: number, b: number): BufferGeometry {
  const n = g.getAttribute("position").count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    colors[i * 3] = r;
    colors[i * 3 + 1] = gr;
    colors[i * 3 + 2] = b;
  }
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return g;
}

function flat(g: BufferGeometry): BufferGeometry {
  const out = g.index !== null ? g.toNonIndexed() : g;
  out.computeVertexNormals();
  return out;
}

function merge(parts: BufferGeometry[]): BufferGeometry {
  const prepared = parts.map((p) => {
    const q = flat(p);
    q.deleteAttribute("uv");
    return q;
  });
  const merged = mergeGeometries(prepared, false);
  if (merged === null) throw new Error("mergeGeometries falhou");
  return merged;
}

// ----------------------------------------------------------- resíduos (≈ 50 unidades)
export function wasteGeometry(key: string): BufferGeometry {
  switch (key) {
    case "papel": {
      const g = new IcosahedronGeometry(25, 0); // bola de papel amassada
      g.scale(1, 0.9, 1.05);
      return flat(g);
    }
    case "plastico": {
      const body = new CylinderGeometry(12, 13, 34, 8).translate(0, -4, 0);
      const neck = new CylinderGeometry(5, 10, 14, 8).translate(0, 20, 0);
      const cap = new CylinderGeometry(6, 6, 6, 8).translate(0, 29, 0);
      return merge([body, neck, cap]);
    }
    case "metal": {
      const can = new CylinderGeometry(15, 15, 34, 10);
      const rim = new CylinderGeometry(16.5, 16.5, 4, 10).translate(0, 17, 0);
      return merge([can, rim]);
    }
    default: {
      // vidro: pote facetado com tampa
      const jar = new OctahedronGeometry(22, 0).scale(1, 1.15, 1);
      return flat(jar);
    }
  }
}

// ----------------------------------------------------------------- power-ups
export function shieldGeometry(): BufferGeometry {
  return flat(new IcosahedronGeometry(26, 1));
}
export function magnetGeometry(): BufferGeometry {
  return flat(new TorusGeometry(19, 7, 6, 10));
}
export function plusGeometry(): BufferGeometry {
  const a = new BoxGeometry(44, 14, 14);
  const b = new BoxGeometry(14, 44, 14);
  return merge([a, b]);
}
export function bubbleGeometry(): BufferGeometry {
  return new SphereGeometry(1, 16, 12);
}

// ------------------------------------------------------------------ genéricos
/** Caixa unitária com base em y=0 (escala por instância). */
export function unitBox(): BufferGeometry {
  return new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
}
/** Disco deitado no chão (sombras). */
export function groundDisc(): BufferGeometry {
  return new CircleGeometry(1, 20).rotateX(-Math.PI / 2);
}
/** Anel virado para a câmera (respingo de coleta). */
export function splashRing(): BufferGeometry {
  return new RingGeometry(0.72, 1, 20);
}

// ------------------------------------------------------- margens (cores por vértice)
export function treeGeometry(): BufferGeometry {
  const trunk = paint(new CylinderGeometry(7, 9, 70, 6).translate(0, 35, 0), 0.4, 0.28, 0.18);
  const crownA = paint(new IcosahedronGeometry(52, 0).scale(1, 0.9, 1).translate(0, 100, 0), 0.62, 0.9, 0.62);
  const crownB = paint(new IcosahedronGeometry(38, 0).translate(24, 150, 6), 0.78, 1, 0.7);
  const crownC = paint(new ConeGeometry(30, 70, 6).translate(-26, 140, -4), 0.55, 0.85, 0.58);
  return merge([trunk, crownA, crownB, crownC]);
}

export function factoryGeometry(): BufferGeometry {
  const hall = paint(new BoxGeometry(140, 80, 90).translate(0, 40, 0), 0.62, 0.58, 0.55);
  const roof = paint(new BoxGeometry(150, 10, 100).translate(0, 85, 0), 0.4, 0.38, 0.38);
  const stack = paint(new CylinderGeometry(13, 17, 150, 8).translate(40, 155, -10), 0.5, 0.45, 0.42);
  const band = paint(new CylinderGeometry(14, 14, 12, 8).translate(40, 210, -10), 0.75, 0.3, 0.2);
  return merge([hall, roof, stack, band]);
}

/** Palafita solarpunk: casa colorida sobre pilares com telhado de painel solar inclinado. */
export function stiltHouseGeometry(): BufferGeometry {
  const posts = [-45, 45].flatMap((x) =>
    [-30, 30].map((z) => paint(new BoxGeometry(8, 50, 8).translate(x, 25, z), 0.5, 0.36, 0.22)),
  );
  const floor = paint(new BoxGeometry(120, 8, 90).translate(0, 54, 0), 0.7, 0.52, 0.3);
  const wall = paint(new BoxGeometry(104, 56, 76).translate(0, 86, 0), 1, 0.85, 0.35);
  const roof = paint(new BoxGeometry(130, 6, 96).rotateZ(-0.22).translate(0, 128, 0), 0.2, 0.4, 0.75);
  return merge([...posts, floor, wall, roof]);
}
