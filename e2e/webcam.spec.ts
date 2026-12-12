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

async function controleSelecionado(page: Page, selecionado: string): Promise<void> {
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
  await expect(grupo.getByRole("button")).toHaveCount(nomes.length);
  for (const nome of nomes) {
    const botao = grupo.getByRole("button", { name: nome, exact: true });
    await expect(botao).toBeVisible();
    await expect(botao).toHaveAttribute("aria-pressed", String(nome === selecionado));
  }
}

async function pausarVoo(page: Page) {
  await irParaPreparacao(page);
  await page.getByRole("button", { name: "Decolar" }).click();
  await expect.poll(() => flightTime(page)).toBeGreaterThan(0);
  const voo = await page.evaluateHandle(() => window.__dobramundo?.run);
  await page.keyboard.press("Escape");
  await expect.poll(() => estado(page)).toBe("pausa");
  const tempo = await flightTime(page);

  async function mesmaPausa(motivo = "manual") {
    await expect.poll(() => estado(page)).toBe("pausa");
    await expect(page.getByRole("dialog", { name: "Pausado" })).toBeVisible();
    expect(await page.evaluate(() => window.__dobramundo?.pausaMotivo)).toBe(motivo);
    expect(await voo.evaluate((run) => run === window.__dobramundo?.run)).toBe(true);
    expect(await flightTime(page)).toBe(tempo);
  }

  async function continuar() {
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect.poll(() => estado(page)).toBe("voo");
    await expect.poll(() => flightTime(page)).toBeGreaterThan(tempo);
    expect(await voo.evaluate((run) => run === window.__dobramundo?.run)).toBe(true);
  }

  await mesmaPausa();
  return { mesmaPausa, continuar };
}

async function opcoesDaPausa(page: Page, selecionado = "Teclado e mouse"): Promise<void> {
  await page.getByRole("button", { name: "Opções", exact: true }).click();
  await controleSelecionado(page, selecionado);
  expect(await estado(page)).toBe("pausa");
}

async function pedirCamera(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Mão direita" }).click();
  await expect.poll(() => estado(page)).toBe("consentimento");
  expect(await page.evaluate(() => window.__dobramundo?.corpo)).toBeNull();
}

test("a pausa guarda as opções e troca de controle sem reiniciar o voo", async ({ page }) => {
  const errors = await open(page);
  const primeira = await pausarVoo(page);
  await opcoesDaPausa(page);
  const valor = page.getByRole("group", { name: "Sensibilidade" }).locator("output");
  const antes = await valor.innerText();
  await page.getByRole("button", { name: "Aumentar Sensibilidade" }).click();
  await expect(valor).not.toHaveText(antes);
  const ajustado = await valor.innerText();
  await page.keyboard.press("Escape");
  await primeira.mesmaPausa();
  await opcoesDaPausa(page);
  await expect(valor).toHaveText(ajustado);

  await pedirCamera(page);
  await page.getByRole("button", { name: "Usar a câmera" }).click();
  await expect.poll(() => estado(page)).toBe("calibracao");
  await pose(page, hand(0.5, 0.5));
  await primeira.mesmaPausa();
  expect(await page.evaluate(() => window.__dobramundo?.corpo?.calibrado)).toBe(true);
  await primeira.continuar();
  const x = await playerX(page);
  await pose(page, hand(0.72, 0.5));
  await expect.poll(() => playerX(page)).toBeGreaterThan(x + 40);

  await page.keyboard.press("Escape");
  await expect.poll(() => estado(page)).toBe("pausa");
  const tempo = await flightTime(page);
  await opcoesDaPausa(page, "Mão direita");
  await page.getByRole("button", { name: "Mão esquerda" }).click();
  await expect.poll(() => estado(page)).toBe("calibracao");
  expect(await page.evaluate(() => window.__dobramundo?.corpo?.calibrado)).toBe(false);
  await pose(page, { 15: [0.5, 0.5], 17: [0.5, 0.5], 19: [0.5, 0.5] });
  await expect.poll(() => estado(page)).toBe("pausa");
  expect(await page.evaluate(() => window.__dobramundo?.corpo?.calibrado)).toBe(true);
  await opcoesDaPausa(page, "Mão esquerda");
  await page.getByRole("button", { name: "Teclado e mouse" }).click();
  await expect(page.getByRole("dialog", { name: "Pausado" })).toBeVisible();
  expect(await estado(page)).toBe("pausa");
  expect(await flightTime(page)).toBe(tempo);
  expect(await page.evaluate(() => window.__dobramundo?.corpo)).toBeNull();
  await expect(page.locator(".camera-mini")).toBeHidden();
  expect(errors).toEqual([]);
});

test("recusar a câmera ou cancelar a calibração mantém o voo pausado no teclado", async ({ page }) => {
  const errors = await open(page);
  const voo = await pausarVoo(page);
  for (const calibrar of [false, true]) {
    await opcoesDaPausa(page);
    await pedirCamera(page);
    if (calibrar) {
      await page.getByRole("button", { name: "Usar a câmera" }).click();
      await expect.poll(() => estado(page)).toBe("calibracao");
    }
    await page.getByRole("button", { name: "Jogar sem câmera" }).click();
    await voo.mesmaPausa();
    expect(await page.evaluate(() => window.__dobramundo?.corpo)).toBeNull();
  }
  await opcoesDaPausa(page);
  await page.keyboard.press("Escape");
  await voo.continuar();
  expect(errors).toEqual([]);
});

test("permissão negada na pausa explica o bloqueio e deixa continuar o mesmo voo pelo teclado", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Permissão negada", "NotAllowedError");
    };
  });
  const errors = await open(page, `teste=1&semente=7&qualidade=media&${PILOTO_PRONTO}`);
  const voo = await pausarVoo(page);
  await opcoesDaPausa(page);
  await pedirCamera(page);
  await page.getByRole("button", { name: "Usar a câmera" }).click();
  await voo.mesmaPausa("camera");
  await expect(page.getByRole("dialog", { name: "Pausado" })).toContainText("A câmera está bloqueada");
  expect(await page.evaluate(() => window.__dobramundo?.corpo)).toBeNull();
  await opcoesDaPausa(page);
  await page.keyboard.press("Escape");
  await voo.continuar();
  const x = await playerX(page);
  await page.keyboard.down("ArrowRight");
  await expect.poll(() => playerX(page)).toBeGreaterThan(x + 5);
  await page.keyboard.up("ArrowRight");
  expect(errors).toEqual([]);
});

test("Esc cancela uma permissão pendente e a câmera que chega depois é desligada", async ({ page }) => {
  const errors = await open(page, `teste=1&qualidade=media&${PILOTO_PRONTO}`);
  const voo = await pausarVoo(page);
  const pendente = await page.evaluateHandle(() => {
    const stream = document.createElement("canvas").captureStream();
    let permitir!: (stream: MediaStream) => void;
    const pedido = new Promise<MediaStream>((resolve) => {
      permitir = resolve;
    });
    let solicitado = false;
    navigator.mediaDevices.getUserMedia = () => {
      solicitado = true;
      return pedido;
    };
    return { solicitado: () => solicitado, permitir: () => permitir(stream), track: stream.getVideoTracks()[0] };
  });
  await opcoesDaPausa(page);
  await pedirCamera(page);
  await page.getByRole("button", { name: "Usar a câmera" }).click();
  await expect.poll(() => pendente.evaluate((p) => p.solicitado())).toBe(true);
  await page.keyboard.press("Escape");
  await voo.mesmaPausa();
  await voo.continuar();
  await pendente.evaluate((p) => p.permitir());
  await expect.poll(() => pendente.evaluate((p) => p.track?.readyState)).toBe("ended");
  expect(await estado(page)).toBe("voo");
  expect(await page.evaluate(() => window.__dobramundo?.corpo)).toBeNull();
  await expect(page.locator("video")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a volta do corpo não retoma o voo no meio das opções", async ({ page }) => {
  const errors = await open(page);
  await calibrateAndFly(page);
  await pose(page, null);
  await expect.poll(() => estado(page)).toBe("pausa");
  const tempo = await flightTime(page);
  await opcoesDaPausa(page, "Mão direita");
  await page.getByRole("tab", { name: "Som e imagem" }).click();
  await pose(page, hand(0.5, 0.5));
  await expect
    .poll(() => page.evaluate(() => window.__dobramundo?.corpo?.calibrado && window.__dobramundo.corpo.visivel))
    .toBe(true);
  await page.keyboard.press("p");
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Voltar à pausa" }).click();
  expect(await flightTime(page)).toBe(tempo);
  expect(await page.evaluate(() => window.__dobramundo?.pausaMotivo)).toBe("manual");
  await page.keyboard.press("Escape");
  await expect.poll(() => flightTime(page)).toBeGreaterThan(tempo);
  expect(errors).toEqual([]);
});

test("a preparação do voo deixa escolher o controle: teclado e mouse ou um dos seis segmentos", async ({ page }) => {
  const errors = await open(page);
  await irParaPreparacao(page);
  await controleSelecionado(page, "Teclado e mouse");
  const grupo = page.getByRole("group", { name: "Como você vai jogar?" });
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
