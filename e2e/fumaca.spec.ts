import { expect as baseExpect, test } from "@playwright/test";
import { estado, tela } from "./ajuda";

// Fumaça: roda também no Firefox e no WebKit (projetos em playwright.config.ts, filtrados por @fumaca).
test.describe.configure({ timeout: 180_000 });
const expect = baseExpect.configure({ timeout: 45_000 });

test("@fumaca capa, piloto, voo curto e resultado", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  const warnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning" || message.type() === "error") warnings.push(message.text());
  });

  await page.goto("/?teste=1&semente=7&memoria=1&qualidade=baixa");
  await expect(page.getByRole("button", { name: "Jogar", exact: true })).toBeVisible();
  // Sem WebGL a capa avisa e desabilita "Jogar": diga por quê, em vez de esperar o tempo-limite.
  const webgl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    return { webgl2: canvas.getContext("webgl2") !== null, webgl1: canvas.getContext("webgl") !== null };
  });
  const erro3d = page.locator("#erro-3d");
  if (await erro3d.isVisible()) {
    // Navegador sem nenhum WebGL (acontece no Firefox sem tela da CI): a capa deve explicar e
    // desabilitar "Jogar". O voo em si não dá para testar aqui.
    if (!webgl.webgl1 && !webgl.webgl2) {
      await expect(page.getByRole("button", { name: "Jogar", exact: true })).toBeDisabled();
      expect(errors).toEqual([]);
      test.info().annotations.push({ type: "sem WebGL", description: warnings.join(" | ") });
      test.skip(true, "navegador sem WebGL: só a mensagem da capa foi conferida");
      return;
    }
    throw new Error(`a cena 3D não iniciou (${JSON.stringify(webgl)}): ${warnings.join(" | ")}`);
  }
  await page.getByRole("button", { name: "Jogar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("perfis");
  await page.getByRole("button", { name: "Novo piloto" }).click();
  await page.getByRole("button", { name: "Entendi, sou o supervisor" }).click();
  await page.getByRole("button", { name: "Pronto!" }).click();
  await page.getByRole("button", { name: "Pular" }).click();
  await expect.poll(() => tela(page)).toBe("vila");

  await page.getByRole("button", { name: "Voar", exact: true }).click();
  await page.getByRole("button", { name: "Voar em Manaus" }).click();
  await expect.poll(() => estado(page)).toBe("preparacao");
  await page.getByRole("button", { name: "Decolar" }).click();
  // Piloto novo: o ensaio de voo vem antes da primeira decolagem (pulável).
  await expect.poll(() => estado(page)).toBe("treino");
  await page.getByRole("button", { name: "Pular treino" }).click();
  await expect.poll(() => estado(page)).toBe("voo");

  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(1000);
  await page.keyboard.up("ArrowRight");
  expect(await page.evaluate(() => window.__dobramundo?.run.flightTime ?? 0)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__dobramundo?.acelerar(900))).toBe("resultado");
  await expect(page.locator('[aria-labelledby="resultado-titulo"]')).toBeVisible();
  expect(errors).toEqual([]);
});
