import { expect as baseExpect, test } from "@playwright/test";
import { PILOTO_PRONTO, estado, irParaPreparacao, tela } from "./ajuda";

test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 30_000 });

test("o supervisor escolhe um desafio comunitário e o voo anuncia o tema", async ({ page }) => {
  await page.goto(`/?teste=1&qualidade=baixa&${PILOTO_PRONTO}`);
  await page.getByRole("button", { name: "Jogar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("vila");
  await page.getByRole("button", { name: "Opções" }).click();
  await expect.poll(() => tela(page)).toBe("opcoes");
  await page.getByRole("tab", { name: "Supervisor" }).click();
  await page.getByRole("button", { name: "Aumentar Desafio" }).click();
  await expect(page.locator('[data-opcao="desafio"]')).toHaveText("Desafio comunitário 1 · semente 20261025");

  await page.getByRole("tab", { name: "Controle" }).click();
  await page.getByRole("button", { name: "Aumentar Controle do avião" }).click();
  await expect(page.locator('[data-opcao="posicao"]')).toHaveText("Velocidade");
  expect(await page.evaluate(() => window.__dobramundo?.perfil?.opcoes.controlePosicao)).toBe(false);

  await page.getByRole("button", { name: "Voltar" }).click();
  await expect.poll(() => tela(page)).toBe("vila");
  await page.getByRole("button", { name: "Voar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("mapa");
  await page.getByRole("button", { name: "Voar em Manaus" }).click();
  await expect.poll(() => estado(page)).toBe("preparacao");
  await expect(page.locator("[data-desafio]")).toContainText("Encontro das águas");

  await page.getByRole("button", { name: "Decolar" }).click();
  await expect.poll(() => estado(page)).toBe("voo");
  await expect(page.getByText("Desafio comunitário · semente 20261025")).toBeVisible();
  expect(await page.evaluate(() => window.__dobramundo?.run?.seed)).toBe(20261025);
});

test("no voo aleatório a preparação não mostra desafio", async ({ page }) => {
  await page.goto(`/?teste=1&qualidade=baixa&${PILOTO_PRONTO}`);
  await irParaPreparacao(page);
  await expect(page.locator("[data-desafio]")).toHaveCount(0);
});
