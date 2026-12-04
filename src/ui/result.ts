/** Modelo da tela de resultado, a partir de FlightRun.summary(). */

import { WASTE_TYPES } from "../content";

export type ResultMood = "feliz" | "calmo" | "curioso";

export interface ResultCell {
  key: string;
  name: string;
  amount: number;
  /** Cor da lixeira (CSS). */
  color: string;
}

export interface ResultModel {
  title: string;
  mood: ResultMood;
  stars: number;
  restorationText: string;
  scoreText: string;
  cells: ResultCell[];
  /** Linhas curtas de detalhe: duração, batidas, momentos de foco, modos. */
  details: string[];
  /** Estrelas conquistadas pela primeira vez neste voo. */
  newStars: number;
  /** Bateu o recorde de pontos da fase e do modo. */
  newRecord: boolean;
  /** "Recorde: 1.234 pontos" (null se ainda não há recorde). */
  recordText: string | null;
}

/** O que o assentamento do voo no perfil informa à tela. */
export interface ResultExtra {
  newStars: number;
  newRecord: boolean;
  record: number;
}

/** O que a tela lê do FlightRun. */
export interface ResultSource {
  summary(): Record<string, number | string>;
  biome: { city: string };
  complete: boolean;
  gameOver: boolean;
  timeout: boolean;
  interrupted: boolean;
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function num(value: number | string | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function resultTitle(
  run: Pick<ResultSource, "complete" | "gameOver" | "timeout" | "interrupted" | "biome">,
): string {
  if (run.complete) return `${run.biome.city} floresceu!`;
  if (run.gameOver) return "Seu avião precisa de reparos";
  if (run.timeout) return "Tempo combinado: voo terminado";
  if (run.interrupted) return "Voo encerrado por agora";
  return "Bom voo!";
}

export function resultModel(run: ResultSource, extra: ResultExtra | null = null): ResultModel {
  const s = run.summary();
  const stars = Math.min(3, Math.max(0, Math.trunc(num(s["estrelas"]))));
  const details: string[] = [`Tempo de voo ${formatDuration(num(s["duracao_s"]))}`];
  const hits = num(s["batidas"]);
  details.push(hits === 1 ? "1 batida" : `${hits} batidas`);
  const focusTotal = num(s["foco_total"]);
  if (focusTotal > 0) details.push(`Momentos de foco: ${num(s["foco_acertos"])} de ${focusTotal}`);
  if (num(s["exploracao"])) details.push("Explorar");
  if (num(s["assistencia_previsivel"])) details.push("Com apoio");
  const limit = num(s["limite_s"]);
  if (limit) details.push(`Tempo combinado: ${Math.round(limit / 60)} min`);
  return {
    title: resultTitle(run),
    mood: run.gameOver || run.interrupted ? "calmo" : run.complete ? "feliz" : "curioso",
    stars,
    restorationText: `Cidade transformada ${Math.floor(num(s["transformacao"]) + 1e-6)}%`,
    scoreText: `+${num(s["pontos"]).toLocaleString("pt-BR")} pontos`,
    cells: WASTE_TYPES.map((waste) => ({
      key: waste.key,
      name: waste.name,
      amount: num(s[`recurso_${waste.key}`]),
      color: `rgb(${waste.color.join(",")})`,
    })),
    details,
    newStars: extra?.newStars ?? 0,
    newRecord: extra?.newRecord ?? false,
    recordText: extra !== null && extra.record > 0 ? `Recorde: ${extra.record.toLocaleString("pt-BR")} pontos` : null,
  };
}
