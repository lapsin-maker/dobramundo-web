/** Aplica um voo ao perfil uma única vez, fora da apresentação de resultado. */

import * as C from "./config";
import type { FlightRun, RunSettlement } from "./run";

/** O que o assentamento lê e grava do perfil (o perfil completo fica na persistência). */
export interface SettlementProfile {
  recursos: Record<string, number>;
  pontos: number;
  voos: number;
  voosFase: Record<string, number>;
  transformacaoCidades: Record<string, number>;
  historico: Record<string, number | string>[];
  controle: string;
  estrelas: Record<string, number>;
  recordes: Record<string, number>;
}

/** Data local em ISO sem fração (datetime.now().isoformat(timespec="seconds")). */
function localIsoSeconds(date: Date): string {
  const p = (n: number): string => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}` +
    `T${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`
  );
}

/** Credita recompensas e registra a transformação persistente da cidade. */
export function applyRun(profile: SettlementProfile, run: FlightRun): RunSettlement {
  if (run.settlement !== null) return { ...run.settlement };
  const key = run.biome.key;
  const bestBefore = profile.estrelas[key] ?? 0;
  for (const [waste, amount] of Object.entries(run.resources)) {
    profile.recursos[waste] = (profile.recursos[waste] ?? 0) + amount;
  }
  profile.pontos += run.score;
  profile.voos += 1;
  profile.voosFase[key] = (profile.voosFase[key] ?? 0) + 1;
  profile.transformacaoCidades[key] = Math.max(
    profile.transformacaoCidades[key] ?? C.START_RESTORATION,
    run.restoration,
  );
  const entry = run.summary();
  entry["data"] = localIsoSeconds(new Date());
  entry["controle"] = profile.controle;
  profile.historico = [...profile.historico, entry].slice(-C.HISTORY_LIMIT);
  if (run.stars > bestBefore) profile.estrelas[key] = run.stars;
  const recordKey = `${key}:${run.mode}`;
  const newRecord = run.score > (profile.recordes[recordKey] ?? 0);
  if (newRecord) profile.recordes[recordKey] = run.score;
  run.settlement = { newStars: Math.max(0, run.stars - bestBefore), newRecord };
  return { ...run.settlement };
}
