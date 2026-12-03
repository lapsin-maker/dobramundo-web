/** Gerador pseudoaleatório com semente (mulberry32); as regras não usam Math.random. */

export interface Rng {
  /** Número em [0, 1). */
  random(): number;
  /** Item sorteado; lança erro em lista vazia. */
  choice<T>(items: readonly T[]): T;
  /** Fisher–Yates no lugar. */
  shuffle<T>(items: T[]): void;
  /** Real em [a, b). */
  uniform(a: number, b: number): number;
  /** Inteiro em [a, b], inclusivo nos dois lados. */
  randint(a: number, b: number): number;
  getState(): number;
  setState(state: number): void;
}

/** FNV-1a de 32 bits: texto -> número de semente. */
function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function createRng(seed: number | string): Rng {
  let state = (typeof seed === "string" ? hashString(seed) : Math.trunc(seed)) >>> 0;

  const random = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    random,
    choice<T>(items: readonly T[]): T {
      if (items.length === 0) throw new Error("choice: lista vazia");
      return items[Math.floor(random() * items.length)] as T;
    },
    shuffle<T>(items: T[]): void {
      for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        const tmp = items[i] as T;
        items[i] = items[j] as T;
        items[j] = tmp;
      }
    },
    uniform: (a, b) => a + (b - a) * random(),
    randint: (a, b) => a + Math.floor(random() * (b - a + 1)),
    getState: () => state,
    setState(value: number) {
      state = Math.trunc(value) >>> 0;
    },
  };
}

/** Semente de 32 bits do gerador seguro do navegador, para voos sem semente escolhida. */
export function secureSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}
