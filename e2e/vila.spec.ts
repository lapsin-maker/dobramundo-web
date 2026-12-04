import { expect as baseExpect, test } from "@playwright/test";
import { PILOTO_PRONTO, tela } from "./ajuda";

test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 30_000 });

async function abrirVila(page: import("@playwright/test").Page): Promise<void> {
  await page.goto(`/?teste=1&semente=7&qualidade=media&${PILOTO_PRONTO}`);
  await page.getByRole("button", { name: "Jogar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("vila");
}

test("a vila desenha as obras prontas na cena e a próxima como fantasma", async ({ page }) => {
  await abrirVila(page);
  const cena = page.locator(".vila__cena");
  await expect(cena.locator(".vila-pintura__camada").first()).toBeVisible();

  // Sem obras prontas: só o fantasma da próxima obra e os moradores com pedido.
  await expect(cena.locator('[data-estado="pronta"]')).toHaveCount(0);
  await expect(cena.locator('[data-estado="fantasma"]')).toHaveCount(1);
  await expect(cena.locator('[data-morador][data-estado="pedido"]')).toHaveCount(3);

  // Material de sobra e uma obra construída: ela passa a aparecer na cena, com texto alternativo.
  await page.evaluate(async () => {
    const perfil = window.__dobramundo?.perfil;
    if (perfil) for (const k of ["papel", "plastico", "vidro", "metal"]) perfil.recursos[k] = 100;
    window.__dobramundo?.salvar();
    await window.__dobramundo?.salvo();
  });
  await page.getByRole("button", { name: "Hangar" }).click();
  await expect.poll(() => tela(page)).toBe("hangar");
  await page.getByRole("button", { name: "Voltar" }).click();
  await expect.poll(() => tela(page)).toBe("vila");

  await page.locator('button[data-obra="ponto_troca"]').click();
  await page.getByRole("button", { name: "Construir" }).click();
  const pronta = cena.locator('[data-obra-cena="ponto_troca"][data-estado="pronta"]');
  await expect(pronta).toHaveCount(1);
  await expect(pronta.getByRole("img", { name: "Ponto de troca, pronta na vila" })).toBeVisible();
  // A próxima obra (horta) segue como fantasma.
  await expect(cena.locator('[data-obra-cena="horta"][data-estado="fantasma"]')).toHaveCount(1);
  // O morador do ponto de troca saiu da fila de pedidos.
  await expect(cena.locator('[data-morador="ponto_troca"][data-estado="pedido"]')).toHaveCount(0);

  // A camada não rouba cliques dos cartões.
  await expect(cena.locator(".vila-obras")).toHaveCSS("pointer-events", "none");
});

test("com reduzir movimento, a obra nova aparece sem animação", async ({ page }) => {
  await abrirVila(page);
  await page.evaluate(() => {
    document.documentElement.classList.add("reduzir-movimento");
    const perfil = window.__dobramundo?.perfil;
    if (perfil) perfil.vila = ["horta"];
  });
  const obra = page.locator('.vila__cena [data-obra-cena="horta"]');
  await page.getByRole("button", { name: "Hangar" }).click();
  await page.getByRole("button", { name: "Voltar" }).click();
  await expect(obra).toHaveCount(1);
  const animacao = await obra.evaluate((el) => getComputedStyle(el).animationName);
  expect(animacao).toBe("none");
});
