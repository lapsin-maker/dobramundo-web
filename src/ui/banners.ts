/** Banners curtos do voo: escolhidos pelos eventos de run.takeEvents(), com os textos do Python. */

import { PART_BY_KEY, partsOk } from "../content";
import type { Biome } from "../content";
import { LESSONS, STAGE_MESSAGES, STAGE_NAMES } from "./texts";

export type BannerTone = "neutro" | "destaque" | "calmo";

export interface Banner {
  title: string;
  subtitle: string;
  tone: BannerTone;
  /** Segundos restantes na tela. */
  ttl: number;
  total: number;
  /** Estrelas desenhadas antes do título. */
  stars: number;
}

export interface BannerContext {
  biome: Pick<Biome, "city" | "name" | "requiredParts">;
  parts: Readonly<Record<string, number>>;
}

function make(title: string, subtitle: string, tone: BannerTone, ttl: number, stars = 0): Banner {
  return { title, subtitle, tone, ttl, total: ttl, stars };
}

/** Banner da decolagem (primeiro quadro do voo). */
export function departureBanner(
  biome: Pick<Biome, "city" | "name">,
  challenge: { title: string; seed: number } | null = null,
): Banner {
  if (challenge !== null)
    return make(challenge.title, `Desafio comunitário · semente ${challenge.seed}`, "neutro", 3.2);
  return make(`${biome.city} — ${biome.name}`, STAGE_MESSAGES[0], "neutro", 3.2);
}

/** Texto da meta cumprida (Mission.text com o alvo completo), sem depender da classe. */
function missionLine(data: unknown): string {
  const mission = data as { text?: (progress: number) => string; target?: number } | null;
  if (mission !== null && typeof mission === "object" && typeof mission.text === "function") {
    return mission.text(mission.target ?? 0);
  }
  return "";
}

/** Banner de um evento do voo, ou null quando o evento não tem aviso na tela. */
export function bannerFor(name: string, data: unknown, ctx: BannerContext): Banner | null {
  switch (name) {
    case "lesson": {
      const lesson = LESSONS[String(data)];
      return lesson === undefined ? null : make(lesson[0], lesson[1], "neutro", 2.6);
    }
    case "stage": {
      const stage = Math.min(2, Math.max(0, Number(data)));
      return make(STAGE_NAMES[stage] ?? "", STAGE_MESSAGES[stage] ?? "", "destaque", 3.4);
    }
    case "star": {
      if (data === 2 && !partsOk(ctx.biome.requiredParts, ctx.parts)) {
        const need = Object.keys(ctx.biome.requiredParts)
          .map((key) => PART_BY_KEY[key]?.name ?? key)
          .join(", ");
        return make("2 estrelas!", `Para a 3ª estrela aqui, instale: ${need}`, "destaque", 3.6);
      }
      return make(`Estrela ${String(data)}!`, "", "destaque", 2.2, Number(data));
    }
    case "mission":
      return make("Meta cumprida!", missionLine(data), "destaque", 2.4);
    case "mission_expired":
      return make("Outra meta vem aí", "Esta não deu; nenhum recurso foi perdido.", "calmo", 2.4);
    case "complete":
      return make(`${ctx.biome.city} solarpunk!`, "A cidade se transformou.", "destaque", 3.0);
    case "session_end":
      return make("Tempo combinado", "Este voo terminou. Veja as conquistas no resultado.", "calmo", 2.5);
    case "exploration_continue":
      return make("Vamos continuar", "No modo Explorar, as batidas não encerram o voo.", "calmo", 2.2);
    default:
      return null;
  }
}

/** Banners na tela: os mais novos por último; no máximo `limit` ao mesmo tempo. */
export class BannerList {
  items: Banner[] = [];

  constructor(readonly limit = 3) {}

  push(banner: Banner): void {
    this.items.push(banner);
    while (this.items.length > this.limit) this.items.shift();
  }

  /** Passa o tempo real; devolve true se a lista mudou. */
  tick(dt: number): boolean {
    const items = this.items;
    const before = items.length;
    let kept = 0;
    for (const banner of items) {
      banner.ttl -= dt;
      if (banner.ttl > 0) items[kept++] = banner;
    }
    items.length = kept;
    return kept !== before;
  }

  clear(): void {
    this.items = [];
  }
}
