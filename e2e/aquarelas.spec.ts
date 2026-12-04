import { expect as baseExpect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PILOTO_PRONTO, tela } from "./ajuda";

test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 30_000 });

/** Abre a página e registra erros de console e as respostas das aquarelas (public/art/). */
async function abrir(page: Page): Promise<{ errors: string[]; artes: Map<string, number> }> {
  const errors: string[] = [];
  const artes = new Map<string, number>();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.pathname.includes("/art/") && url.pathname.endsWith(".webp")) {
      artes.set(url.pathname.split("/").pop() ?? "", response.status());
    }
  });
  await page.goto(`/?teste=1&semente=7&qualidade=media&${PILOTO_PRONTO}`);
  return { errors, artes };
}

/** Todas as imagens de dentro de `seletor` terminaram de carregar com largura real. */
const imagensCarregadas = (page: Page, seletor: string) =>
  page.evaluate((sel) => {
    const imgs = Array.from(document.querySelectorAll<Element>(`${sel} img, ${sel} image`));
    if (imgs.length === 0) return false;
    return imgs.every((el) =>
      el instanceof HTMLImageElement ? el.complete && el.naturalWidth > 0 : el.getAttribute("href") !== null,
    );
  }, seletor);

test("a vila e o mapa carregam as aquarelas (status 200, sem erro no console)", async ({ page }) => {
  const { errors, artes } = await abrir(page);

  // A capa não espera pelas aquarelas: o botão aparece antes de qualquer uma delas.
  await expect(page.getByRole("button", { name: "Jogar", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Jogar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("vila");

  // Vila: a cena pintada do início (0% de obras) aparece inteira.
  await expect(page.locator(".vila__cena .vila-pintura__camada").first()).toBeVisible();
  await expect.poll(() => imagensCarregadas(page, ".vila__cena")).toBe(true);
  expect(artes.get("vila_inicio.webp")).toBe(200);

  // Mapa: o pigmento dentro do Brasil e a miniatura da viagem de cada bioma.
  await page.getByRole("button", { name: "Voar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("mapa");
  await expect(page.locator(".mapa-svg__pigmento")).toBeVisible();
  await expect.poll(() => imagensCarregadas(page, ".mapa")).toBe(true);
  await expect.poll(() => artes.get("mapa_pigmento.webp")).toBe(200);
  await expect.poll(() => artes.get("viagem_amazonia.webp")).toBe(200);

  expect([...artes.values()].every((status) => status === 200)).toBe(true);
  expect(errors).toEqual([]);
});

test("alto contraste: botões grandes com contorno grosso e recortes de papel desligados", async ({ page }) => {
  const { errors, artes } = await abrir(page);
  await page.getByRole("button", { name: "Jogar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("vila");

  await page.evaluate(() => {
    const opcoes = window.__dobramundo?.perfil?.opcoes;
    if (opcoes) opcoes.altoContraste = true;
    document.documentElement.classList.add("alto-contraste");
  });
  const tamanhoBotao = await page.getByRole("button", { name: "Voar", exact: true }).evaluate((el) => {
    const css = getComputedStyle(el);
    return { fonte: parseFloat(css.fontSize), borda: parseFloat(css.borderTopWidth) };
  });
  expect(tamanhoBotao.fonte).toBeGreaterThanOrEqual(22);
  expect(tamanhoBotao.borda).toBeGreaterThanOrEqual(4);
  await expect(page.locator(".vila__cena")).toHaveCSS("clip-path", "none");
  expect([...artes.values()].every((status) => status === 200)).toBe(true);
  expect(errors).toEqual([]);
});
