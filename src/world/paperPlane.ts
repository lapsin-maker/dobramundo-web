import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from "three";
import { planeOutline, rightHalf } from "./planeShapes";

/**
 * Avião de papel dobrado: duas asas e a quilha central, em poucas faces planas.
 * Eixos: x para a direita, y para cima, z para trás (o nariz aponta para -z).
 */
export function paperPlaneGeometry(span = 1, length = 1.4, keelDepth = 0.18): BufferGeometry {
  const half = span / 2;
  const nose = [0, 0, -length / 2];
  const tail = [0, 0, length / 2];
  const keel = [0, -keelDepth, length / 2];
  const leftTip = [-half, 0.04, length / 2];
  const rightTip = [half, 0.04, length / 2];

  // Cada triângulo é uma face de papel; a ordem dos vértices define o lado da frente.
  const faces = [
    [nose, leftTip, tail],
    [nose, tail, rightTip],
    [nose, keel, tail],
    [nose, tail, keel],
  ];

  const positions = faces.flat(2);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Avião no formato da dobradura escolhida no hangar: a asa direita é o contorno recortado no eixo
 * (triangulado), a esquerda é o espelho; as asas sobem em V (`dihedral`) e uma quilha pende no
 * eixo, do nariz à cauda. As UV vão de 0 a 1 sobre a caixa do avião (padrão do papel).
 */
export function paperPlaneModelGeometry(
  model: string,
  span = 1,
  length = 1,
  keelDepth = 0.14,
  dihedral = 0.06,
): BufferGeometry {
  const half = rightHalf(planeOutline(model));
  const positions: number[] = [];
  const uvs: number[] = [];
  const push = (x: number, y: number, z: number, u: number, v: number): void => {
    positions.push(x, y, z);
    uvs.push(u, v);
  };
  const point = (side: number, p: readonly [number, number]): [number, number, number, number, number] => {
    const across = (p[0] - 0.5) * 2; // 0 no eixo, 1 na ponta da caixa
    return [
      side * across * (span / 2),
      across * span * dihedral,
      (p[1] - 0.5) * length,
      0.5 + side * across * 0.5,
      1 - p[1],
    ];
  };
  const contour = half.map((p) => new Vector2(p[0], p[1]));
  const triangles = ShapeUtils.triangulateShape(contour, []);
  let axisTail = 0;
  for (const p of half) if (p[0] <= 0.5 + 1e-9) axisTail = Math.max(axisTail, p[1]);
  for (const [i, j, k] of triangles as [number, number, number][]) {
    const a = half[i] as [number, number];
    const b = half[j] as [number, number];
    const c = half[k] as [number, number];
    // lado direito e o espelho (ordem trocada, para a frente das duas asas olhar para cima)
    for (const [side, order] of [
      [1, [a, b, c]],
      [-1, [a, c, b]],
    ] as const) {
      for (const p of order) push(...point(side, p));
    }
  }
  // quilha: nariz, ponto do eixo mais ao fundo e a ponta que pende
  const noseZ = (Math.min(...half.map((p) => p[1])) - 0.5) * length;
  const tailZ = (axisTail - 0.5) * length;
  const keelV = [1 - Math.min(...half.map((p) => p[1])), 1 - axisTail];
  push(0, 0, noseZ, 0.5, keelV[0] as number);
  push(0, -keelDepth * span, tailZ, 0.5, keelV[1] as number);
  push(0, 0, tailZ, 0.5, keelV[1] as number);
  push(0, 0, noseZ, 0.5, keelV[0] as number);
  push(0, 0, tailZ, 0.5, keelV[1] as number);
  push(0, -keelDepth * span, tailZ, 0.5, keelV[1] as number);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}
