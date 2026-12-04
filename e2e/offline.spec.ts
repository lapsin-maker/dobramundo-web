import { expect as baseExpect, test } from "@playwright/test";
import { PILOTO_PRONTO, estado, irParaVoo } from "./ajuda";

test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 30_000 });

// O service worker só vale no Chromium (os outros navegadores rodam só a fumaça) e com ?sw=1 por causa do teste=1.
test.skip(({ browserName }) => browserName !== "chromium", "service worker testado só no Chromium");

test("depois da primeira visita, o jogo abre e voa sem internet", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto(`/?teste=1&sw=1&semente=7&qualidade=media&${PILOTO_PRONTO}`);
  // O service worker instala (pré-cache completo), ativa e assume a página.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  const guardados = await page.evaluate(async () => {
    const nomes = (await caches.keys()).filter((nome) => nome.startsWith("dobramundo-fixo-"));
    return nomes.length === 1 ? (await (await caches.open(nomes[0] as string)).keys()).length : -1;
  });
  expect(guardados).toBeGreaterThan(50);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("button", { name: "Jogar" })).toBeVisible();
  await expect(page.getByText(/^Versão \d+\.\d+\.\d+/)).toBeVisible();

  await irParaVoo(page);
  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(800);
  await page.keyboard.up("ArrowRight");
  expect(await page.evaluate(() => window.__dobramundo?.run.flightTime ?? 0)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__dobramundo?.acelerar(900))).toBe("resultado");
  expect(await estado(page)).toBe("resultado");
  expect(errors).toEqual([]);
});
