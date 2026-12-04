import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

/** Parâmetros dos testes que não passam pelo cadastro: piloto pronto, só em memória. */
export const PILOTO_PRONTO = "perfil=pronto&memoria=1";

export const estado = (page: Page) => page.evaluate(() => window.__dobramundo?.estado);
export const tela = (page: Page) => page.evaluate(() => window.__dobramundo?.tela);

/** Da capa à tela de preparação: Jogar, Voar (vila), Voar em Manaus ou em Petrolina (mapa). Pede ?perfil=pronto. */
export async function irParaPreparacao(page: Page, cidade = "Manaus"): Promise<void> {
  await page.getByRole("button", { name: "Jogar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("vila");
  await page.getByRole("button", { name: "Voar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("mapa");
  await page.getByRole("button", { name: `Voar em ${cidade}` }).click();
  await expect.poll(() => estado(page)).toBe("preparacao");
}

/** Da capa ao voo com teclado e mouse. */
export async function irParaVoo(page: Page, cidade = "Manaus"): Promise<void> {
  await irParaPreparacao(page, cidade);
  await page.getByRole("button", { name: "Decolar" }).click();
  await expect.poll(() => estado(page)).toBe("voo");
}
