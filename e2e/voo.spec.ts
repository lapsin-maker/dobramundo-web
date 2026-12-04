import { expect as baseExpect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PILOTO_PRONTO, irParaVoo } from "./ajuda";

// A cena 3D roda em renderização por software no Chromium de teste, com vários testes juntos: dá folga às esperas.
test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 30_000 });

const estado = (page: Page) => page.evaluate(() => window.__dobramundo?.estado);

async function abrirEVoar(page: Page, cidade = "Manaus", extra = ""): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  // Qualidade média (sem o pós-processamento, lento por software); o primeiro teste pede a alta.
  await page.goto(
    `/?teste=1&semente=7&${extra.includes("qualidade=") ? "" : "qualidade=media&"}${PILOTO_PRONTO}${extra}`,
  );
  await irParaVoo(page, cidade);
  return errors;
}

test("segurar a seta move o avião e o HUD acompanha (qualidade alta, com o acabamento a lápis)", async ({ page }) => {
  const errors = await abrirEVoar(page, "Manaus", "&qualidade=alta");
  await expect(page.getByRole("progressbar", { name: "Transformação da cidade" })).toBeVisible();
  await expect(page.getByRole("img", { name: /Vidas: \d de \d/ })).toBeVisible();
  const antes = await page.evaluate(() => ({
    x: window.__dobramundo?.run.player.x ?? 0,
    t: window.__dobramundo?.run.flightTime ?? 0,
  }));

  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(1200);
  await page.keyboard.up("ArrowRight");

  const depois = await page.evaluate(() => ({
    x: window.__dobramundo?.run.player.x ?? 0,
    t: window.__dobramundo?.run.flightTime ?? 0,
  }));
  expect(depois.x).toBeGreaterThan(antes.x + 20);
  expect(depois.t).toBeGreaterThan(antes.t);
  await expect(page.locator(".hud__pct")).not.toHaveText("0%");
  expect(errors).toEqual([]);
});

test("P pausa e retoma; o tempo de voo para durante a pausa", async ({ page }) => {
  const errors = await abrirEVoar(page);
  await page.waitForTimeout(300);
  await page.keyboard.press("p");
  await expect.poll(() => estado(page)).toBe("pausa");
  await expect(page.getByRole("dialog", { name: "Pausado" })).toBeVisible();
  const t1 = await page.evaluate(() => window.__dobramundo?.run.flightTime ?? 0);
  await page.waitForTimeout(400);
  const t2 = await page.evaluate(() => window.__dobramundo?.run.flightTime ?? 0);
  expect(t2).toBe(t1);

  await page.keyboard.press("p");
  await expect.poll(() => estado(page)).toBe("voo");
  await expect(page.getByRole("dialog", { name: "Pausado" })).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__dobramundo?.run.flightTime ?? 0)).toBeGreaterThan(t2);

  await page.keyboard.press("Escape");
  await expect.poll(() => estado(page)).toBe("pausa");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect.poll(() => estado(page)).toBe("voo");
  expect(errors).toEqual([]);
});

test("o voo termina na tela de resultado, que deixa voar de novo ou voltar à vila", async ({ page }) => {
  const errors = await abrirEVoar(page);
  const final = await page.evaluate(() => window.__dobramundo?.acelerar(900));
  expect(final).toBe("resultado");

  const resultado = page.getByRole("dialog", { name: /floresceu|reparos|Bom voo|encerrado|Tempo combinado/ });
  await expect(resultado).toBeVisible();
  await expect(resultado.getByRole("img", { name: /de 3 estrelas/ })).toBeVisible();
  await expect(resultado.getByText("Cidade transformada")).toBeVisible();
  await expect(resultado.locator("[data-recurso]")).toHaveCount(4);
  const estrelas = await page.evaluate(() => window.__dobramundo?.run.stars ?? -1);
  await expect(resultado.getByRole("img", { name: `${estrelas} de 3 estrelas` })).toBeVisible();

  await resultado.getByRole("button", { name: "Voar de novo" }).click();
  await expect.poll(() => estado(page)).toBe("voo");
  expect(await page.evaluate(() => window.__dobramundo?.run.finished)).toBe(false);

  await page.keyboard.press("p");
  await page.getByRole("button", { name: "Encerrar voo" }).click();
  await expect.poll(() => estado(page)).toBe("resultado");
  await page.getByRole("button", { name: "Voltar à vila" }).click();
  await expect.poll(() => estado(page)).toBe("menu");
  await expect(page.getByRole("button", { name: "Hangar" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a Caatinga voa até o resultado, com a cena do bioma e sem erros no console", async ({ page }) => {
  const errors = await abrirEVoar(page, "Petrolina");
  expect(await page.evaluate(() => window.__dobramundo?.bioma)).toBe("caatinga");
  await page.evaluate(() => window.__dobramundo?.carregado());
  expect(await page.evaluate(() => window.__dobramundo?.acelerar(900))).toBe("resultado");
  await expect(page.getByRole("dialog", { name: /floresceu|reparos|Bom voo|encerrado|Tempo combinado/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test("sem teste=1 a página não expõe o gancho de testes", async ({ page }) => {
  await page.goto("/?semente=7");
  expect(await page.evaluate(() => window.__dobramundo === undefined)).toBe(true);
});
