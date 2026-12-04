import { expect as baseExpect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PILOTO_PRONTO, irParaPreparacao } from "./ajuda";

// A cena 3D roda em renderização por software no Chromium de teste e vários testes correm juntos:
// os quadros podem ser lentos, e a calibração precisa de pelo menos 15 leituras (uma por quadro).
const SLOW = 60_000;
test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: SLOW });

type Pose = Record<number, [number, number]>;

/** Palma da mão direita (punho, mínimo e indicador) na posição dada; 0 a 1 na imagem já espelhada. */
const hand = (x: number, y: number): Pose => ({ 16: [x, y], 18: [x, y], 20: [x, y] });

const estado = (page: Page) => page.evaluate(() => window.__dobramundo?.estado);
const playerX = (page: Page) => page.evaluate(() => window.__dobramundo?.run.player.x ?? 0);
const flightTime = (page: Page) => page.evaluate(() => window.__dobramundo?.run.flightTime ?? 0);

/** Injeta a pose na câmera sintética (null = ninguém na imagem). */
function pose(page: Page, points: Pose | null): Promise<void> {
  return page.evaluate((pts) => {
    if (pts === null) {
      window.__dobramundo?.pose(null);
      return;
    }
    const landmarks = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }));
    for (const [index, [x, y]] of Object.entries(pts)) landmarks[Number(index)] = { x, y, z: 0, visibility: 0.9 };
    window.__dobramundo?.pose(landmarks);
  }, points);
}

async function open(
  page: Page,
  query = `teste=1&semente=7&qualidade=media&pose=sintetica&${PILOTO_PRONTO}`,
): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(`/?${query}`);
  return errors;
}

/** Escolhe a mão direita, aceita o consentimento e calibra com a mão parada: termina em pleno voo. */
async function calibrateAndFly(page: Page): Promise<void> {
  await irParaPreparacao(page);
  await page.getByRole("button", { name: "Mão direita" }).click();
  await page.getByRole("button", { name: "Decolar" }).click();
  await page.getByRole("button", { name: "Usar a câmera" }).click();
  await pose(page, hand(0.5, 0.5));
  await expect.poll(() => estado(page), { timeout: SLOW }).toBe("voo");
}

test("a preparação do voo deixa escolher o controle: teclado e mouse ou um dos seis segmentos", async ({ page }) => {
  const errors = await open(page);
  await irParaPreparacao(page);
  const grupo = page.getByRole("group", { name: "Como você vai jogar?" });
  const nomes = [
    "Teclado e mouse",
    "Pés",
    "Tronco (em pé)",
    "Tronco (sentado)",
    "Mão esquerda",
    "Mão direita",
    "Cabeça",
  ];
  for (const nome of nomes) await expect(grupo.getByRole("button", { name: nome, exact: true })).toBeVisible();
  await expect(grupo.getByRole("button", { name: "Teclado e mouse" })).toHaveAttribute("aria-pressed", "true");
  const cabeca = grupo.getByRole("button", { name: "Cabeça" });
  await cabeca.click();
  await expect(cabeca).toHaveAttribute("aria-pressed", "true");
  await expect(grupo.getByRole("button", { name: "Teclado e mouse" })).toHaveAttribute("aria-pressed", "false");
  const box = await cabeca.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(36);
  expect(errors).toEqual([]);
});

test("o consentimento vem antes da câmera, explica a privacidade e deixa jogar sem câmera", async ({ page }) => {
  const errors = await open(page);
  await irParaPreparacao(page);
  await page.getByRole("button", { name: "Mão direita" }).click();
  await page.getByRole("button", { name: "Decolar" }).click();
  await expect.poll(() => estado(page)).toBe("consentimento");
  const dialogo = page.getByRole("dialog", { name: "Usar a câmera?" });
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByText("só neste computador")).toBeVisible();
  await expect(dialogo.getByText("nunca sai do navegador")).toBeVisible();
  await expect(dialogo.getByText("funciona sem câmera")).toBeVisible();
  expect(await page.evaluate(() => window.__dobramundo?.corpo)).toBeNull(); // nada de câmera ainda

  await dialogo.getByRole("button", { name: "Jogar sem câmera" }).click();
  await expect.poll(() => estado(page)).toBe("preparacao");
  await expect(page.getByRole("button", { name: "Teclado e mouse" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Decolar" }).click();
  await expect.poll(() => estado(page)).toBe("voo");
  expect(errors).toEqual([]);
});

test("calibra com a pose parada, mostra a prévia, avisa quando o segmento some e começa o voo", async ({ page }) => {
  const errors = await open(page);
  await irParaPreparacao(page);
  await page.getByRole("button", { name: "Mão direita" }).click();
  await page.getByRole("button", { name: "Decolar" }).click();
  await page.getByRole("button", { name: "Usar a câmera" }).click();
  await expect.poll(() => estado(page)).toBe("calibracao");

  const calibracao = page.getByRole("dialog", { name: "Vamos calibrar" });
  await expect(calibracao).toBeVisible();
  await expect(calibracao.getByText("Deixe a mão direita parada")).toBeVisible();
  await expect(calibracao.getByRole("img", { name: /Prévia da câmera/ })).toBeVisible();
  await expect(calibracao.getByText("Não estou vendo a sua mão direita")).toBeVisible();

  await pose(page, hand(0.5, 0.5));
  await expect(calibracao.getByText(/Fique parado: \d,\d de 2 s/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__dobramundo?.corpo?.calibrado)).toBe(true);
  await expect.poll(() => estado(page), { timeout: SLOW }).toBe("voo");
  await expect(calibracao).toBeHidden();
  await expect(page.locator(".camera-mini")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Na câmera" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a pose deslocada move o avião e o teclado do supervisor vence o corpo", async ({ page }) => {
  const errors = await open(page);
  await calibrateAndFly(page);

  const antes = await playerX(page);
  await pose(page, hand(0.72, 0.5)); // mão para a direita
  await expect.poll(() => playerX(page), { timeout: SLOW }).toBeGreaterThan(antes + 40);
  const direita = await playerX(page);

  await pose(page, hand(0.28, 0.5)); // mão para a esquerda
  await expect.poll(() => playerX(page), { timeout: SLOW }).toBeLessThan(direita - 40);

  await pose(page, hand(0.72, 0.5));
  await expect.poll(() => playerX(page), { timeout: SLOW }).toBeGreaterThan(direita - 20);
  const antesTeclado = await playerX(page);
  await page.keyboard.down("ArrowLeft"); // o teclado vence o corpo
  await expect.poll(() => playerX(page)).toBeLessThan(antesTeclado - 20); // com o corpo à direita, só o teclado leva à esquerda
  await page.keyboard.up("ArrowLeft");
  expect(errors).toEqual([]);
});

test("pausa por ausência, pede para voltar à câmera e retoma depois de 1,2 s de volta", async ({ page }) => {
  const errors = await open(page);
  await calibrateAndFly(page);

  await pose(page, null);
  await expect.poll(() => estado(page), { timeout: SLOW }).toBe("pausa");
  expect(await page.evaluate(() => window.__dobramundo?.pausaMotivo)).toBe("ausencia");
  const pausa = page.getByRole("dialog", { name: "Pausado" });
  await expect(pausa).toBeVisible();
  await expect(pausa.getByText("Volte para a frente da câmera")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Fora da câmera" })).toBeVisible();
  const t1 = await flightTime(page);
  await page.waitForTimeout(400);
  expect(await flightTime(page)).toBe(t1);

  await pose(page, hand(0.5, 0.5));
  await page.waitForTimeout(500);
  expect(await estado(page)).toBe("pausa"); // 1,2 s ainda não passaram
  await expect.poll(() => estado(page), { timeout: SLOW }).toBe("voo");
  await expect(pausa).toBeHidden();
  await expect.poll(() => flightTime(page)).toBeGreaterThan(t1);
  expect(errors).toEqual([]);
});

test("uma ausência de 3 s apaga o repouso: ao voltar, calibra de novo e retoma", async ({ page }) => {
  const errors = await open(page);
  await calibrateAndFly(page);

  await pose(page, null);
  await expect.poll(() => estado(page), { timeout: SLOW }).toBe("pausa");
  await expect.poll(() => page.evaluate(() => window.__dobramundo?.corpo?.calibrado), { timeout: SLOW }).toBe(false);

  await pose(page, hand(0.5, 0.5));
  await expect(page.getByRole("dialog", { name: "Pausado" }).getByText(/calibrar de novo/)).toBeVisible();
  await expect.poll(() => estado(page), { timeout: SLOW }).toBe("voo");
  expect(await page.evaluate(() => window.__dobramundo?.corpo?.calibrado)).toBe(true);
  expect(errors).toEqual([]);
});

test("o cursor do corpo aciona um botão da pausa por permanência, com o anel de progresso", async ({ page }) => {
  const errors = await open(page);
  await calibrateAndFly(page);
  await page.keyboard.press("p");
  await expect.poll(() => estado(page)).toBe("pausa");
  expect(await page.evaluate(() => window.__dobramundo?.pausaMotivo)).toBe("manual");

  // Leva o cursor ao centro do botão "Continuar": inverte a zona morta e o alcance da mão (0,015; 0,10; 0,08).
  const alvo = page.getByRole("button", { name: "Continuar" });
  const box = await alvo.boundingBox();
  const view = page.viewportSize();
  if (box === null || view === null) throw new Error("sem caixa do botão");
  const ax = (box.x + box.width / 2 - view.width / 2) / (view.width / 2);
  const ay = (view.height / 2 - (box.y + box.height / 2)) / (view.height / 2);
  expect(Math.abs(ax)).toBeLessThan(0.95);
  expect(Math.abs(ay)).toBeLessThan(0.95);
  const x = 0.5 + Math.sign(ax) * (0.015 + Math.abs(ax) * (0.1 - 0.015));
  const y = 0.5 - Math.sign(ay) * (0.015 + Math.abs(ay) * (0.08 - 0.015));
  await pose(page, hand(x, y));

  const cursor = page.locator(".cursor-corpo");
  await expect(cursor).toBeVisible();
  await expect(alvo).toHaveClass(/botao--alvo/);
  // O anel enche enquanto o jogo segue pausado (a permanência só fecha em 2 s).
  const progresso = () =>
    page.evaluate(() =>
      window.__dobramundo?.estado === "pausa"
        ? Number(document.querySelector(".cursor-corpo")?.getAttribute("data-progresso") ?? 0)
        : 0,
    );
  await expect.poll(progresso, { timeout: SLOW }).toBeGreaterThan(0.05);
  await expect.poll(() => estado(page), { timeout: SLOW }).toBe("voo");
  await expect(page.getByRole("dialog", { name: "Pausado" })).toBeHidden();
  expect(errors).toEqual([]);
});

test("sem câmera ou sem permissão, a preparação explica e o jogo segue com teclado e mouse", async ({ page }) => {
  await open(page, `teste=1&semente=7&qualidade=media&${PILOTO_PRONTO}`); // fonte real: o Chromium de teste não tem câmera
  await irParaPreparacao(page);
  await page.getByRole("button", { name: "Cabeça" }).click();
  await page.getByRole("button", { name: "Decolar" }).click();
  await page.getByRole("button", { name: "Usar a câmera" }).click();
  await expect.poll(() => estado(page), { timeout: SLOW }).toBe("preparacao");
  const erro = page.locator("#erro-camera");
  await expect(erro).toBeVisible();
  await expect(erro).toContainText("teclado e mouse");
  await expect(page.getByRole("button", { name: "Teclado e mouse" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Decolar" }).click();
  await expect.poll(() => estado(page)).toBe("voo");
  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(500);
  await page.keyboard.up("ArrowRight");
  expect(await playerX(page)).toBeGreaterThan(5);
});
