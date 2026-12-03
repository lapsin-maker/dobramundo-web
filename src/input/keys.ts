/** Teclado do voo: setas e WASD (e Espaço, como no Python) viram os eixos ix, iy (-1..1). */

export type FlightKey = "left" | "right" | "up" | "down";

const FLIGHT_KEYS: Readonly<Record<string, FlightKey>> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "up",
  KeyW: "up",
  Space: "up",
  ArrowDown: "down",
  KeyS: "down",
};

/** Direção de voo de uma tecla (event.code), ou null se a tecla não voa. */
export function flightKey(code: string): FlightKey | null {
  return Object.hasOwn(FLIGHT_KEYS, code) ? (FLIGHT_KEYS[code] ?? null) : null;
}

/** P e Esc pausam e retomam o voo. */
export function isPauseKey(code: string): boolean {
  return code === "KeyP" || code === "Escape";
}

/** Teclas apertadas agora. Duas teclas da mesma direção só soltam quando as duas soltam. */
export class KeyboardControl {
  private readonly pressed = new Set<string>();

  down(code: string): boolean {
    if (flightKey(code) === null) return false;
    this.pressed.add(code);
    return true;
  }

  up(code: string): void {
    this.pressed.delete(code);
  }

  clear(): void {
    this.pressed.clear();
  }

  get held(): boolean {
    return this.pressed.size > 0;
  }

  /** (ix, iy): direita/cima positivos; direções opostas se anulam. */
  axes(): [number, number] {
    const dirs = new Set<FlightKey>();
    for (const code of this.pressed) {
      const key = flightKey(code);
      if (key !== null) dirs.add(key);
    }
    const ix = (dirs.has("right") ? 1 : 0) - (dirs.has("left") ? 1 : 0);
    const iy = (dirs.has("up") ? 1 : 0) - (dirs.has("down") ? 1 : 0);
    return [ix, iy];
  }
}
