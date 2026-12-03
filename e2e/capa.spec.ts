import { expect, test } from "@playwright/test";

test("a capa abre com a logo, o lema, o botão de voar e o mundo 3D, sem erros", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto("/");

  await expect(page).toHaveTitle("Dobramundo");
  await expect(page.getByRole("img", { name: "Dobramundo" })).toBeVisible();
  await expect(page.getByText("Dobre o papel, voe e transforme o mundo.")).toBeVisible();

  const voar = page.getByRole("button", { name: "Voar em Manaus" });
  await expect(voar).toBeVisible();
  const botao = await voar.boundingBox();
  expect(botao?.height).toBeGreaterThanOrEqual(48);
  await expect(page.getByText("pausam")).toBeVisible();

  const canvas = page.locator("#mundo");
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box?.width).toBeGreaterThan(0);
  expect(box?.height).toBeGreaterThan(0);

  expect(errors).toEqual([]);
});
