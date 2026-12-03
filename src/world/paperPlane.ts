import { BufferGeometry, Float32BufferAttribute } from "three";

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
