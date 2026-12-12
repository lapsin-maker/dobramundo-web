import AxeBuilder from "@axe-core/playwright";
import { expect as baseExpect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PILOTO_PRONTO, estado, tela } from "./ajuda";

// Auditoria automática (axe-core) das telas, com as regras WCAG 2.1 A e AA, no modo normal e no
// alto contraste. A cena 3D é um canvas decorativo (aria-hidden) e fica de fora.
test.describe.configure({ timeout: 180_000 });
const expect = baseExpect.configure({ timeout: 30_000 });

const REGRAS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function auditar(page: Page, nome: string): Promise<string[]> {
  const resultado = await new AxeBuilder({ page }).withTags(REGRAS).exclude("#mundo").analyze();
  return resultado.violations.map(
    (v) => `${nome}: ${v.id} (${v.impact ?? "?"}) — ${v.help} — ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`,
  );
}

async function percorrer(page: Page, contraste: boolean): Promise<string[]> {
  const falhas: string[] = [];
  await page.goto(`/?teste=1&semente=7&qualidade=baixa&${PILOTO_PRONTO}`);
  if (contraste) {
    await page.evaluate(() => document.documentElement.classList.add("alto-contraste"));
  }
  falhas.push(...(await auditar(page, "capa")));

  await page.getByRole("button", { name: "Jogar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("vila");
  if (contraste) {
    await page.evaluate(() => {
      const perfil = window.__dobramundo?.perfil;
      if (perfil) perfil.opcoes.altoContraste = true;
    });
  }
  falhas.push(...(await auditar(page, "vila")));

  await page.getByRole("button", { name: "Hangar" }).click();
  await expect.poll(() => tela(page)).toBe("hangar");
  falhas.push(...(await auditar(page, "hangar")));
  await page.getByRole("button", { name: "Voltar" }).click();

  await page.getByRole("button", { name: "Piloto", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("piloto");
  falhas.push(...(await auditar(page, "piloto")));
  await page.getByRole("button", { name: "Voltar" }).click();
  await expect.poll(() => tela(page)).toBe("vila");

  await page.getByRole("button", { name: "Opções" }).click();
  await expect.poll(() => tela(page)).toBe("opcoes");
  for (const aba of ["Controle", "Som e imagem", "Acessibilidade", "Supervisor"]) {
    await page.getByRole("tab", { name: aba }).click();
    falhas.push(...(await auditar(page, `opções › ${aba}`)));
  }
  await page.getByRole("button", { name: "Voltar" }).click();
  await expect.poll(() => tela(page)).toBe("vila");

  await page.getByRole("button", { name: "Voar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("mapa");
  falhas.push(...(await auditar(page, "mapa")));
  await page.getByRole("button", { name: "Voar em Manaus" }).click();
  await expect.poll(() => estado(page)).toBe("preparacao");
  falhas.push(...(await auditar(page, "preparação")));

  await page.getByRole("button", { name: "Decolar" }).click();
  await expect.poll(() => estado(page)).toBe("voo");
  falhas.push(...(await auditar(page, "voo")));
  await page.keyboard.press("Escape");
  falhas.push(...(await auditar(page, "pausa")));
  await page.getByRole("button", { name: "Opções", exact: true }).click();
  falhas.push(...(await auditar(page, "pausa › controle")));
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Continuar" }).click();
  expect(await page.evaluate(() => window.__dobramundo?.acelerar(900))).toBe("resultado");
  await expect(page.locator('[aria-labelledby="resultado-titulo"]')).toBeVisible();
  falhas.push(...(await auditar(page, "resultado")));
  return falhas;
}

test("as telas passam na auditoria WCAG 2.1 AA", async ({ page }) => {
  const falhas = await percorrer(page, false);
  expect(falhas, falhas.join("\n")).toEqual([]);
});

test("as telas passam na auditoria WCAG 2.1 AA com alto contraste", async ({ page }) => {
  const falhas = await percorrer(page, true);
  expect(falhas, falhas.join("\n")).toEqual([]);
});
