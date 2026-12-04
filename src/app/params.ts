/** Parâmetros de teste da URL: `?teste=1&semente=7&pose=sintetica` (só valem com teste=1). */
export interface TestParams {
  /** Expõe window.__dobramundo. */
  teste: boolean;
  /** Semente fixa do voo (32 bits). */
  semente: number | null;
  /** Troca a webcam por uma fonte sintética, alimentada por window.__dobramundo.pose(...). */
  poseSintetica: boolean;
  /** Pilotos só em memória (não toca o IndexedDB). */
  memoria: boolean;
  /** "Jogar" abre um piloto já montado (aviso aceito, abertura vista) e vai direto à vila. */
  perfilPronto: boolean;
  /** Fixa a qualidade da cena (alta, media ou baixa) e desliga o ajuste automático: medições e capturas. */
  qualidade: "alta" | "media" | "baixa" | null;
}

function qualidadeDe(raw: string | null): TestParams["qualidade"] {
  return raw === "alta" || raw === "media" || raw === "baixa" ? raw : null;
}

export function parseParams(search: string): TestParams {
  const params = new URLSearchParams(search);
  if (params.get("teste") !== "1")
    return { teste: false, semente: null, poseSintetica: false, memoria: false, perfilPronto: false, qualidade: null };
  const raw = params.get("semente");
  const seed = raw !== null && /^\d{1,10}$/.test(raw) ? Number(raw) : null;
  return {
    teste: true,
    semente: seed !== null && seed <= 0xffffffff ? seed : null,
    poseSintetica: params.get("pose") === "sintetica",
    memoria: params.get("memoria") === "1",
    perfilPronto: params.get("perfil") === "pronto",
    qualidade: qualidadeDe(params.get("qualidade")),
  };
}
