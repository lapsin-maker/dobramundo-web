/** Parâmetros de teste da URL: `?teste=1&semente=7` (só valem com teste=1). */
export interface TestParams {
  /** Expõe window.__dobramundo. */
  teste: boolean;
  /** Semente fixa do voo (32 bits). */
  semente: number | null;
}

export function parseParams(search: string): TestParams {
  const params = new URLSearchParams(search);
  if (params.get("teste") !== "1") return { teste: false, semente: null };
  const raw = params.get("semente");
  const seed = raw !== null && /^\d{1,10}$/.test(raw) ? Number(raw) : null;
  return { teste: true, semente: seed !== null && seed <= 0xffffffff ? seed : null };
}
