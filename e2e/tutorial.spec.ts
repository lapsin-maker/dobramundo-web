import { expect as baseExpect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PILOTO_PRONTO, estado, irParaPreparacao, tela } from "./ajuda";

// A cena 3D roda em renderização por software no Chromium de teste: dá folga às esperas.
const SLOW = 60_000;
test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: SLOW });

type Pose = Record<number, [number, number]>;

/** Palma da mão direita (punho, mínimo e indicador) na posição dada; 0 a 1 na imagem já espelhada. */
const hand = (x: number, y: number): Pose => ({ 16: [x, y], 18: [x, y], 20: [x, y] });

const treino = (page: Page) => page.evaluate(() => window.__dobramundo?.treino ?? null);
const vidas = (page: Page) =>
  page.evaluate(() => ({ vidas: window.__dobramundo?.run.lives ?? -1, max: window.__dobramundo?.run.maxLives ?? -2 }));

/** Abre o jogo com piloto pronto e o ensaio de voo ainda não visto. */
async function abrir(page: Page, extra = ""): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(`/?teste=1&semente=7&qualidade=media&${PILOTO_PRONTO}${extra}`);
  return errors;
}

/** Vai à preparação e decola: com o ensaio ainda não visto, cai no treino. */
async function decolarParaOTreino(page: Page): Promise<void> {
  await irParaPreparacao(page);
  await page.evaluate(() => {
    const perfil = window.__dobramundo?.perfil;
    if (perfil) perfil.tutorialVisto = false;
  });
  await page.getByRole("button", { name: "Decolar" }).click();
  await expect.poll(() => estado(page)).toBe("treino");
}

/** Segura a tecla (passos curtos da regra, sem esperar o relógio) até o passo ser cumprido. */
async function cumprir(page: Page, tecla: string): Promise<void> {
  await page.keyboard.down(tecla);
  try {
    for (let i = 0; i < 80; i++) {
      const atual = await page.evaluate(() => window.__dobramundo?.acelerar(0.25));
      if (atual !== "treino") return;
      if ((await treino(page))?.sucesso === true) return;
    }
  } finally {
    await page.keyboard.up(tecla);
  }
  throw new Error("o passo do treino não foi cumprido");
}

test("o ensaio vem antes da primeira decolagem e os cinco passos se cumprem com o teclado, sem perder vida", async ({
  page,
}) => {
  const errors = await abrir(page);
  await decolarParaOTreino(page);
  expect(await treino(page)).toMatchObject({ passo: "move", indice: 0, total: 5, depois: "voo", pausado: false });
  await expect(page.getByRole("heading", { name: "Mova o avião" })).toBeVisible();
  await expect(page.getByText("Treino · 1/5")).toBeVisible();
  const guia = page.locator(".treino__guia");
  await expect(guia).toHaveAttribute("aria-hidden", "true");
  await expect(page.getByRole("img", { name: "Treino: sem perder vidas" })).toBeVisible();

  const passos = [
    { passo: "move", titulo: "Mova o avião", setas: 4, tecla: "ArrowRight" },
    { passo: "collect", titulo: "Pegue o papel", setas: 1, tecla: "ArrowRight" },
    { passo: "up", titulo: "Passe por cima", setas: 1, tecla: "ArrowUp" },
    { passo: "down", titulo: "Passe por baixo", setas: 1, tecla: "ArrowDown" },
    { passo: "side", titulo: "Desvie para o lado", setas: 2, tecla: "ArrowRight" },
  ];
  for (const [i, { passo, titulo, setas, tecla }] of passos.entries()) {
    expect((await treino(page))?.passo).toBe(passo);
    await expect(page.getByRole("heading", { name: titulo })).toBeVisible();
    await expect(guia.locator(".treino__guia-seta:visible")).toHaveCount(setas);
    await expect(guia.locator("circle")).toHaveCount(0);
    await expect(page.locator(".treino__seta")).toBeHidden();
    await cumprir(page, tecla);
    if (i === passos.length - 1) break;
    // "Muito bem!" dura 0,65 s de relógio: numa máquina lenta ele pode sumir antes da conferência, então
    // vale ver o aviso ou o passo já avançado.
    await expect
      .poll(async () => (await page.getByText("Muito bem!").isVisible()) || ((await treino(page))?.indice ?? 0) > i)
      .toBe(true);
    await page.evaluate(() => window.__dobramundo?.acelerar(0.7)); // o retorno visual acaba e vem o próximo
    expect((await treino(page))?.indice).toBe(i + 1);
  }
  // Último passo: terminar o ensaio marca como visto e decola de verdade.
  await page.evaluate(() => window.__dobramundo?.acelerar(0.7));
  expect(await estado(page)).toBe("voo");
  expect(await page.evaluate(() => window.__dobramundo?.perfil?.tutorialVisto)).toBe(true);
  const { vidas: restantes, max } = await vidas(page);
  expect(restantes).toBe(max);
  expect(errors).toEqual([]);
});

test("errar não custa vida: o obstáculo volta e dá para tentar de novo", async ({ page }) => {
  const errors = await abrir(page);
  await decolarParaOTreino(page);
  await page.getByRole("button", { name: "Seguir" }).click(); // pega o papel
  await page.getByRole("button", { name: "Seguir" }).click(); // passe por cima
  expect((await treino(page))?.passo).toBe("up");
  // Parado na altura de repouso, o avião bate no obstáculo baixo: nada se perde e o passo continua.
  await page.evaluate(() => window.__dobramundo?.acelerar(12));
  expect((await treino(page))?.passo).toBe("up");
  expect((await treino(page))?.sucesso).toBe(false);
  const { vidas: restantes, max } = await vidas(page);
  expect(restantes).toBe(max);
  expect(await page.evaluate(() => window.__dobramundo?.run.invincible)).toBe(true);
  await cumprir(page, "ArrowUp"); // na nova tentativa, subindo, passa
  await expect
    .poll(async () => (await page.getByText("Muito bem!").isVisible()) || ((await treino(page))?.indice ?? 0) > 2)
    .toBe(true);
  expect(errors).toEqual([]);
});

test("dá para pausar com P, sair com Esc (sem marcar como visto) e o ensaio volta na próxima decolagem", async ({
  page,
}) => {
  const errors = await abrir(page);
  await decolarParaOTreino(page);
  await page.keyboard.press("p");
  expect((await treino(page))?.pausado).toBe(true);
  await expect(page.getByRole("dialog", { name: "Treino pausado" })).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();
  expect((await treino(page))?.pausado).toBe(false);

  await page.keyboard.press("Escape");
  await expect.poll(() => tela(page)).toBe("mapa");
  expect(await page.evaluate(() => window.__dobramundo?.perfil?.tutorialVisto)).toBe(false);

  await page.getByRole("button", { name: "Voar em Manaus" }).click();
  await expect.poll(() => estado(page)).toBe("preparacao");
  await page.getByRole("button", { name: "Decolar" }).click();
  await expect.poll(() => estado(page)).toBe("treino"); // repetível enquanto não foi concluído ou pulado
  expect(errors).toEqual([]);
});

test("Pular treino marca como visto, decola e não volta a aparecer; 'Rever voo' o repete e volta às opções", async ({
  page,
}) => {
  const errors = await abrir(page);
  await decolarParaOTreino(page);
  await page.getByRole("button", { name: "Pular treino" }).click();
  await expect.poll(() => estado(page)).toBe("voo");
  expect(await page.evaluate(() => window.__dobramundo?.perfil?.tutorialVisto)).toBe(true);

  // Pelo menu: vila -> opções -> Rever voo (sem decolar de verdade).
  await page.evaluate(() => window.__dobramundo?.acelerar(900));
  await page.locator('[aria-labelledby="resultado-titulo"]').getByRole("button", { name: "Voltar à vila" }).click();
  await expect.poll(() => tela(page)).toBe("vila");
  await page.getByRole("button", { name: "Opções" }).click();
  await expect.poll(() => tela(page)).toBe("opcoes");
  await page.getByRole("button", { name: "Rever voo" }).click();
  await expect.poll(() => estado(page)).toBe("treino");
  expect(await treino(page)).toMatchObject({ passo: "move", depois: "opcoes" });
  await page.getByRole("button", { name: "Voltar às opções", exact: true }).first().click();
  await expect.poll(() => tela(page)).toBe("opcoes");

  await page.getByRole("button", { name: "Rever voo" }).click();
  await expect.poll(() => estado(page)).toBe("treino");
  await page.getByRole("button", { name: "Pular treino" }).click();
  await expect.poll(() => tela(page)).toBe("opcoes");
  expect(errors).toEqual([]);
});

test("o mouse também cumpre o primeiro passo", async ({ page }) => {
  const errors = await abrir(page);
  await decolarParaOTreino(page);
  const caixa = await page.locator("#mundo").boundingBox();
  if (caixa === null) throw new Error("sem canvas");
  await page.mouse.move(caixa.x + caixa.width * 0.5, caixa.y + caixa.height * 0.5);
  await page.mouse.move(caixa.x + caixa.width * 0.92, caixa.y + caixa.height * 0.5, { steps: 4 });
  await page.evaluate(() => window.__dobramundo?.acelerar(1.5));
  expect((await treino(page))?.indice).toBeGreaterThanOrEqual(1); // o primeiro passo foi cumprido
  expect(errors).toEqual([]);
});

test("o corpo (mão calibrada) cumpre o primeiro passo e o ensaio vem depois da calibração", async ({ page }) => {
  const errors = await abrir(page, "&pose=sintetica");
  await irParaPreparacao(page);
  await page.evaluate(() => {
    const perfil = window.__dobramundo?.perfil;
    if (perfil) perfil.tutorialVisto = false;
  });
  await page.getByRole("button", { name: "Mão direita" }).click();
  await page.getByRole("button", { name: "Decolar" }).click();
  await page.getByRole("button", { name: "Usar a câmera" }).click();
  const pose = (pontos: Pose) =>
    page.evaluate((pts) => {
      const landmarks = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }));
      for (const [index, [x, y]] of Object.entries(pts)) landmarks[Number(index)] = { x, y, z: 0, visibility: 0.9 };
      window.__dobramundo?.pose(landmarks);
    }, pontos);
  await pose(hand(0.5, 0.5));
  await expect.poll(() => estado(page), { timeout: SLOW }).toBe("treino");
  expect(await page.evaluate(() => window.__dobramundo?.corpo?.calibrado)).toBe(true);

  await pose(hand(0.9, 0.5));
  await expect
    .poll(() =>
      page.evaluate(() => {
        const t = window.__dobramundo?.treino;
        return t !== null && t !== undefined && (t.sucesso || t.indice > 0);
      }),
    )
    .toBe(true);
  expect(errors).toEqual([]);
});

test("Mirar: o treino de mira pede o alvo, depois afastar o cursor, e volta à preparação", async ({ page }) => {
  const errors = await abrir(page);
  await irParaPreparacao(page);
  await page.getByRole("button", { name: "Mirar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("treino_mira");
  await expect(page.getByRole("heading", { name: "Vamos treinar" })).toBeVisible();
  await expect(page.getByText("Mire no alvo e espere o anel completar")).toBeVisible();

  // Com o mouse (ou o teclado) o alvo é acionado de uma vez; com o corpo, pela permanência.
  const alvo = page.getByRole("button", { name: "MIRE AQUI" });
  await alvo.click();
  await expect(page.getByText("Agora afaste o cursor do alvo")).toBeVisible();
  await expect(alvo).toBeDisabled();
  await page.mouse.move(4, 4, { steps: 3 }); // longe do alvo: o treino termina sozinho
  await expect.poll(() => tela(page)).toBe("preparacao");

  // Pular treino e Continuar também voltam.
  await page.getByRole("button", { name: "Mirar", exact: true }).click();
  await page.getByRole("button", { name: "Pular treino" }).click();
  await expect.poll(() => tela(page)).toBe("preparacao");
  await page.getByRole("button", { name: "Mirar", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect.poll(() => tela(page)).toBe("preparacao");
  expect(errors).toEqual([]);
});
