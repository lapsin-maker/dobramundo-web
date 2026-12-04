/**
 * Fauna regional (puro, testável): pequenos encontros ao lado da pista, sem colisão e fora do corredor
 * de reação, como `RegionalLife` da versão Python (engine/regional_life.py). Um animal aparece a cada
 * PERIOD unidades de mundo, alternando de lado; some enquanto o jogador está ocupado com um obstáculo.
 */

import { FOV, PLAYER_Z } from "../rules/config";
import { clamp, smoothstep } from "../rules/util";

/** Distância entre dois encontros (unidades de mundo). */
export const FAUNA_PERIOD = 3600;
/** Os seis desenhos do atlas (3 colunas x 2 linhas): 0-1 rio, 2 e 5 boto, 3-4 sertão. */
export const FAUNA_FRAMES = ["fauna_0", "fauna_1", "fauna_2", "fauna_3", "fauna_4", "fauna_5"] as const;
/** Largura e altura (px) de cada desenho em public/art/fauna/manifesto.json (um teste confere). */
export const FAUNA_SIZES: readonly (readonly [number, number])[] = [
  [252, 256],
  [279, 256],
  [366, 256],
  [269, 256],
  [232, 256],
  [273, 256],
];
/** O encontro só começa depois desta transformação visual e aparece aos poucos ao longo de 10 pontos. */
export const FAUNA_MIN_VISUAL = 25;
const FAUNA_FADE_VISUAL = 10;
const FAUNA_BOOST = 1.15;
/** Altura de referência do bicho (px na tela de referência, limitada a 10..70). */
const REFERENCE_HEIGHT = 110;

/** Desenhos que o bioma pode mostrar (para carregar sob demanda). */
export function faunaFramesFor(river: boolean): string[] {
  return (river ? [0, 1, 2, 5] : [3, 4]).map((i) => FAUNA_FRAMES[i] as string);
}

/** O que a fauna lê do mundo (World satisfaz). */
export interface FaunaWorld {
  distance: number;
  visual: number;
  biome: { key: string };
  challengeTheme: { decorations: readonly string[] } | null;
  entities: readonly { kind: string; z: number }[];
}

export interface FaunaEncounter {
  /** Posição no mundo (x lateral, y da base do bicho, z à frente da câmera). */
  x: number;
  y: number;
  z: number;
  /** Índices dos dois quadros que se alternam, e a mistura 0..1 do segundo. */
  pair: readonly [number, number];
  mix: number;
  opacity: number;
  /** -1 esquerda, 1 direita. */
  side: number;
  dolphin: boolean;
}

/**
 * Parcela de presença 0..1: diminui quando um obstáculo (por cima, por baixo ou de lado) está perto
 * do avião; nada vira moeda, prêmio ou alvo de colisão. Suave antes e depois do avião.
 */
export function quietShare(entities: readonly { kind: string; z: number }[]): number {
  let quiet = 1;
  for (const entity of entities) {
    if (entity.kind !== "low" && entity.kind !== "gate" && entity.kind !== "tower") continue;
    const amount =
      entity.z >= PLAYER_Z
        ? smoothstep(clamp((entity.z - PLAYER_Z - 140) / 700, 0, 1))
        : smoothstep(clamp((PLAYER_Z - entity.z) / 70, 0, 1));
    quiet = Math.min(quiet, amount);
  }
  return quiet;
}

/** Altura (mundo) do bicho à profundidade z: 110 px de referência, limitada a 10..70 px na tela (como no Python). */
export function faunaWorldHeight(z: number): number {
  const scale = FOV / Math.max(20, z);
  const px = clamp(Math.round(REFERENCE_HEIGHT * scale), 10, 70);
  return px / scale;
}

/** Cada uma das duas poses é desenhada espelhada quando o bicho está à esquerda; a 2ª pose do boto olha ao contrário. */
export function faunaFlipped(side: number, frame: number): boolean {
  return side < 0 !== (frame === 5);
}

export class RegionalLife {
  private world: object | null = null;
  private distance = 0;
  private quiet = 1;

  /** Encontro do quadro, ou null se não há um à vista. `reduced`: movimento reduzido (sem mistura nem pulo). */
  encounter(world: FaunaWorld, reduced: boolean): FaunaEncounter | null {
    const target = quietShare(world.entities);
    if (this.world !== world || world.distance < this.distance) {
      this.world = world;
      this.quiet = target;
    } else {
      // se o obstáculo some por colisão, a fauna só volta devagar; distância parada não avança a volta
      this.quiet = Math.min(target, this.quiet + Math.max(0, world.distance - this.distance) / 220);
    }
    this.distance = world.distance;
    const sequence = Math.floor(world.distance / FAUNA_PERIOD);
    const z = sequence * FAUNA_PERIOD + 1850 - world.distance;
    if (!(z > 260 && z < 1500) || world.visual < FAUNA_MIN_VISUAL) return null;
    const river = world.biome.key === "amazonia";
    const dolphin = river && sequence % 3 === 2;
    const pair: readonly [number, number] = dolphin ? [2, 5] : river ? [0, 1] : [3, 4];
    const side = sequence % 2 === 1 ? -1 : 1;
    const x = side * (dolphin ? 330 : 500);
    let y = dolphin ? 12 : 36;
    const phase = reduced ? 0 : (world.distance / 125) % 1;
    const mix = reduced ? 0 : 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
    if (dolphin && !reduced) y += 22 * Math.sin(phase * Math.PI);
    let opacity = smoothstep(clamp((1500 - z) / 220, 0, 1));
    opacity *= smoothstep(clamp((z - 260) / 160, 0, 1));
    opacity *= smoothstep(clamp((world.visual - FAUNA_MIN_VISUAL) / FAUNA_FADE_VISUAL, 0, 1));
    if (world.challengeTheme?.decorations.includes("fauna") === true) opacity = Math.min(1, opacity * FAUNA_BOOST);
    return { x, y, z, pair, mix, opacity: opacity * this.quiet, side, dolphin };
  }
}
