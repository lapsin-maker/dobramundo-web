import { describe, expect, it } from "vitest";
import { KeyboardControl, flightKey, isPauseKey } from "./keys";

describe("teclado do voo", () => {
  it("mapeia setas, WASD e Espaço como no Python", () => {
    expect(flightKey("ArrowLeft")).toBe("left");
    expect(flightKey("KeyA")).toBe("left");
    expect(flightKey("ArrowRight")).toBe("right");
    expect(flightKey("KeyD")).toBe("right");
    expect(flightKey("ArrowUp")).toBe("up");
    expect(flightKey("KeyW")).toBe("up");
    expect(flightKey("Space")).toBe("up");
    expect(flightKey("ArrowDown")).toBe("down");
    expect(flightKey("KeyS")).toBe("down");
    expect(flightKey("KeyQ")).toBeNull();
    expect(flightKey("toString")).toBeNull();
  });

  it("P e Esc pausam", () => {
    expect(isPauseKey("KeyP")).toBe(true);
    expect(isPauseKey("Escape")).toBe(true);
    expect(isPauseKey("Enter")).toBe(false);
  });

  it("calcula os eixos e anula direções opostas", () => {
    const keys = new KeyboardControl();
    expect(keys.axes()).toEqual([0, 0]);
    keys.down("ArrowRight");
    keys.down("ArrowUp");
    expect(keys.axes()).toEqual([1, 1]);
    keys.down("ArrowLeft");
    expect(keys.axes()).toEqual([0, 1]);
    keys.up("ArrowLeft");
    keys.down("KeyS");
    expect(keys.axes()).toEqual([1, 0]);
    expect(keys.held).toBe(true);
    keys.clear();
    expect(keys.held).toBe(false);
    expect(keys.axes()).toEqual([0, 0]);
  });

  it("ignora teclas que não voam e junta duas teclas da mesma direção", () => {
    const keys = new KeyboardControl();
    expect(keys.down("KeyQ")).toBe(false);
    expect(keys.held).toBe(false);
    keys.down("KeyA");
    keys.down("ArrowLeft");
    keys.up("KeyA");
    expect(keys.axes()).toEqual([-1, 0]);
    keys.up("ArrowLeft");
    expect(keys.axes()).toEqual([0, 0]);
  });
});
