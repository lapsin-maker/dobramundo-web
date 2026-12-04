/**
 * Contorno de cada dobradura vista de cima (mesmos polígonos do hangar), em frações da caixa:
 * x da esquerda para a direita, y do nariz (0) à cauda (1). Puro, para montar a geometria 3D.
 */

export type Point = readonly [number, number];

const SHAPES: Readonly<Record<string, string>> = {
  dart: "50% 0%, 70% 78%, 56% 100%, 50% 90%, 44% 100%, 30% 78%",
  glider: "50% 0%, 96% 70%, 60% 100%, 50% 94%, 40% 100%, 4% 70%",
  stubby: "50% 0%, 88% 55%, 62% 100%, 50% 92%, 38% 100%, 12% 55%",
  binder: "50% 0%, 64% 20%, 66% 90%, 50% 100%, 34% 90%, 36% 20%",
  needle: "50% 0%, 60% 85%, 53% 100%, 50% 94%, 47% 100%, 40% 85%",
  hoverboard: "30% 0%, 70% 0%, 70% 100%, 30% 100%",
  crane: "50% 0%, 62% 34%, 100% 40%, 64% 62%, 70% 100%, 50% 80%, 30% 100%, 36% 62%, 0% 40%, 38% 34%",
  accordion:
    "50% 0%, 66% 20%, 54% 36%, 82% 56%, 56% 72%, 62% 100%, 50% 90%, 38% 100%, 44% 72%, 18% 56%, 46% 36%, 34% 20%",
  jetfighter: "50% 0%, 58% 40%, 100% 88%, 62% 82%, 56% 100%, 50% 94%, 44% 100%, 38% 82%, 0% 88%, 42% 40%",
  tailboom: "50% 0%, 74% 56%, 54% 62%, 54% 100%, 46% 100%, 46% 62%, 26% 56%",
  bis14: "10% 12%, 90% 12%, 90% 52%, 10% 52%, 10% 62%, 90% 62%, 90% 100%, 10% 100%",
};

function parse(text: string): Point[] {
  return text.split(",").map((pair) => {
    const [x, y] = pair
      .trim()
      .split(/\s+/)
      .map((v) => Number.parseFloat(v) / 100);
    return [x ?? 0, y ?? 0] as const;
  });
}

/** Contorno do modelo (o Jato Alongado se a chave não existe). */
export function planeOutline(model: string): Point[] {
  return parse(SHAPES[model] ?? (SHAPES["dart"] as string));
}

export const PLANE_OUTLINE_KEYS: readonly string[] = Object.keys(SHAPES);

/** Recorta o polígono no semiplano x >= 0,5 (Sutherland–Hodgman): a asa direita, com a dobra no eixo. */
export function rightHalf(polygon: readonly Point[]): Point[] {
  const out: Point[] = [];
  const inside = (p: Point): boolean => p[0] >= 0.5 - 1e-9;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i] as Point;
    const b = polygon[(i + 1) % polygon.length] as Point;
    if (inside(a)) out.push(a);
    if (inside(a) !== inside(b)) {
      const t = (0.5 - a[0]) / (b[0] - a[0]);
      out.push([0.5, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}
