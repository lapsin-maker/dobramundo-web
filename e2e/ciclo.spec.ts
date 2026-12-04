import { expect as baseExpect, test } from "@playwright/test";
import { estado, tela } from "./ajuda";

// A cena 3D roda em renderização por software no Chromium de teste: dá folga às esperas.
test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 30_000 });

test("ciclo completo: criar piloto, voar, ver os recursos, melhorar a vila e continuar depois de recarregar", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  // Capa -> escolha do piloto -> criar piloto novo.
  await page.goto("/?teste=1&semente=7&qualidade=media");
  await page.getByRole("button", { name: "Jogar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("perfis");
  await page.getByRole("button", { name: "Novo piloto" }).click();

  // Aviso ao supervisor, montar o piloto e abertura (pulável).
  await expect.poll(() => tela(page)).toBe("aviso");
  await page.getByRole("button", { name: "Entendi, sou o supervisor" }).click();
  await expect.poll(() => tela(page)).toBe("piloto");
  await page.getByRole("button", { name: "Pronto!" }).click();
  await expect.poll(() => tela(page)).toBe("abertura");
  await page.getByRole("button", { name: "Pular" }).click();
  await expect.poll(() => tela(page)).toBe("vila");
  await expect(page.getByRole("heading", { name: "Sua vila" })).toBeVisible();

  // Voar: vila -> mapa -> preparação -> voo (teclado e mouse).
  await page.getByRole("button", { name: "Voar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("mapa");
  await expect(page.getByRole("button", { name: "Voar em Petrolina" })).toBeVisible(); // a Caatinga também voa
  await page.getByRole("button", { name: "Voar em Manaus" }).click();
  await expect.poll(() => estado(page)).toBe("preparacao");
  await page.getByRole("button", { name: "Decolar" }).click();
  // Piloto novo: o ensaio de voo vem antes da primeira decolagem (pulável).
  await expect.poll(() => estado(page)).toBe("treino");
  await page.getByRole("button", { name: "Pular treino" }).click();
  await expect.poll(() => estado(page)).toBe("voo");
  expect(await page.evaluate(() => window.__dobramundo?.acelerar(900))).toBe("resultado");

  // Resultado: recursos ganhos e o voo guardado no piloto.
  const resultado = page.locator('[aria-labelledby="resultado-titulo"]');
  await expect(resultado).toBeVisible();
  await expect(resultado.locator("[data-recurso]")).toHaveCount(4);
  const ganhos = await page.evaluate(() => window.__dobramundo?.run.resources ?? {});
  const total = Object.values(ganhos).reduce((a, b) => a + b, 0);
  expect(total).toBeGreaterThan(0);
  await page.evaluate(() => window.__dobramundo?.salvo());
  const guardado = await page.evaluate(() => ({
    voos: window.__dobramundo?.perfil?.voos ?? -1,
    recursos: Object.values(window.__dobramundo?.perfil?.recursos ?? {}).reduce((a, b) => a + b, 0),
  }));
  expect(guardado.voos).toBe(1);
  expect(guardado.recursos).toBeGreaterThanOrEqual(total);

  // De volta à vila, com material de sobra para melhorar uma obra.
  await resultado.getByRole("button", { name: "Voltar à vila" }).click();
  await expect.poll(() => tela(page)).toBe("vila");
  await page.evaluate(async () => {
    const perfil = window.__dobramundo?.perfil;
    if (perfil) for (const k of ["papel", "plastico", "vidro", "metal"]) perfil.recursos[k] = 100;
    window.__dobramundo?.salvar();
    await window.__dobramundo?.salvo();
  });
  await page.getByRole("button", { name: "Hangar" }).click(); // ida e volta só para atualizar a tela
  await expect.poll(() => tela(page)).toBe("hangar");
  await page.getByRole("button", { name: "Voltar" }).click();
  await expect.poll(() => tela(page)).toBe("vila");

  await page.locator('button[data-obra="ponto_troca"]').click();
  await page.getByRole("button", { name: "Construir" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Ponto de troca pronta" })).toBeVisible();
  await page.evaluate(() => window.__dobramundo?.salvo());

  // Recarregar: o piloto, a obra e o voo continuam.
  await page.reload();
  await page.getByRole("button", { name: "Jogar", exact: true }).click();
  await expect.poll(() => tela(page)).toBe("perfis");
  await page.getByRole("button", { name: "Abrir" }).click();
  await expect.poll(() => tela(page)).toBe("vila");
  const depois = await page.evaluate(() => ({
    vila: window.__dobramundo?.perfil?.vila ?? [],
    voos: window.__dobramundo?.perfil?.voos ?? 0,
    consentimento: window.__dobramundo?.perfil?.consentimento ?? false,
  }));
  expect(depois.vila).toContain("ponto_troca");
  expect(depois.voos).toBe(1);
  expect(depois.consentimento).toBe(true);
  expect(errors).toEqual([]);
});
