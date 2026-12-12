import { expect as baseExpect, test } from "@playwright/test";
import { PILOTO_PRONTO, estado, irParaVoo } from "./ajuda";

test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 30_000 });

// O service worker só vale no Chromium (os outros navegadores rodam só a fumaça) e com ?sw=1 por causa do teste=1.
test.skip(({ browserName }) => browserName !== "chromium", "service worker testado só no Chromium");

test("sem espaço no cache, a câmera ainda recebe o wasm e o modelo da rede", async ({ page, context }) => {
  await page.goto(`/?teste=1&sw=1&${PILOTO_PRONTO}`);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  const cdp = await context.newCDPSession(page);
  const origin = new URL(page.url()).origin;
  await cdp.send("Storage.overrideQuotaForOrigin", { origin, quotaSize: 1024 });
  try {
    const erro = await page.evaluate(async () => {
      const cache = await caches.open("teste-cota");
      return cache.put("/teste-cota", new Response(new Uint8Array(4096))).then(
        () => null,
        (e: DOMException) => e.name,
      );
    });
    expect(erro).toBe("QuotaExceededError");

    for (const caminho of ["/mediapipe/vision_wasm_module_internal.wasm", "/models/pose_landmarker_lite.task"]) {
      const dados = await page.evaluate(async (url) => {
        if (await caches.match(url)) throw new Error(`${url} já estava no cache`);
        const resposta = await fetch(url);
        const corpo = await resposta.arrayBuffer();
        return { status: resposta.status, tamanho: corpo.byteLength, inicio: [...new Uint8Array(corpo, 0, 6)] };
      }, caminho);
      expect(dados.status).toBe(200);
      expect(dados.tamanho).toBeGreaterThan(1_000_000);
      if (caminho.endsWith(".wasm")) expect(dados.inicio.slice(0, 4)).toEqual([0, 97, 115, 109]);
      else expect(String.fromCharCode(...dados.inicio)).toContain("PK\x03\x04"); // ZIP do modelo.
    }
  } finally {
    await cdp.send("Storage.overrideQuotaForOrigin", { origin });
  }
});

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
