import { expect, test } from "@playwright/test";

test("a capa abre com a logo, o lema, o botão de jogar e o mundo 3D, sem erros", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto("/");

  await expect(page).toHaveTitle("Dobramundo");
  await expect(page.getByRole("img", { name: "Dobramundo" })).toBeVisible();
  await expect(page.getByText("Dobre o papel, voe e transforme o mundo.")).toBeVisible();

  const voar = page.getByRole("button", { name: "Jogar" });
  await expect(voar).toBeVisible();
  expect(await voar.isEnabled()).toBe(true);
  await expect(page.locator("video")).toHaveCount(0);
  const botao = await voar.boundingBox();
  expect(botao?.height).toBeGreaterThanOrEqual(48);

  const canvas = page.locator("#mundo");
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box?.width).toBeGreaterThan(0);
  expect(box?.height).toBeGreaterThan(0);

  await voar.click();
  await expect(page.getByRole("button", { name: "Novo piloto" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("@fumaca a capa não mostra a marca sozinha enquanto a paisagem carrega", async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/art/capa.webp", async (route) => {
    await pending;
    await route.continue();
  });

  await page.goto("/", { waitUntil: "domcontentloaded" });
  const loading = page.getByRole("status").filter({ hasText: "Carregando" });
  try {
    await expect(loading).toBeVisible();
    await expect(page.locator("#marca")).toBeHidden();
    await expect(page.locator("#voar")).toBeHidden();
  } finally {
    release();
  }

  await expect(page.locator("#marca")).toBeVisible();
  await expect(loading).toHaveCount(0);
  expect(await page.locator("#paisagem").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  const play = page.getByRole("button", { name: "Jogar" });
  if (await play.isDisabled()) {
    await expect(page.locator("#erro-3d")).toBeVisible();
    const hasWebGL = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
    });
    expect(hasWebGL).toBe(false);
    return;
  }
  await play.click();
  await expect(page.getByRole("button", { name: "Novo piloto" })).toBeVisible();
});

test("com movimento reduzido, a marca já aparece na posição final", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const logo = page.getByRole("img", { name: "Dobramundo" });
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((node) => node.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(page.getByRole("button", { name: "Jogar" })).toBeEnabled();
});
