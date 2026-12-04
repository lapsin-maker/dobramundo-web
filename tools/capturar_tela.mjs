// Gera as capturas de tela do README (docs/capturas/) a partir do build em dist/.
// Uso: npm run build && node tools/capturar_tela.mjs
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const saida = join(raiz, "docs", "capturas");
const PORTA = 4176;
mkdirSync(saida, { recursive: true });

const servidor = spawn("npx", ["vite", "preview", "--port", String(PORTA), "--strictPort", "--bypass-lock"], {
  stdio: "ignore",
  shell: true,
  cwd: raiz,
});
const encerrar = () => {
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(servidor.pid), "/t", "/f"], { stdio: "ignore" });
  else servidor.kill();
};

try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`http://localhost:${PORTA}/`)).ok) break;
    } catch {
      /* ainda subindo */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`http://localhost:${PORTA}/?teste=1&semente=7&memoria=1&perfil=pronto&qualidade=alta`);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(saida, "capa.png") });

  await page.getByRole("button", { name: "Jogar", exact: true }).click();
  await page.getByRole("button", { name: "Voar", exact: true }).click();
  await page.getByRole("button", { name: "Voar em Manaus" }).click();
  await page.getByRole("button", { name: "Decolar" }).click();
  await page.waitForFunction(() => window.__dobramundo?.estado === "voo", null, { timeout: 60_000 });
  await page.evaluate(() => window.__dobramundo?.carregado());
  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(2500);
  await page.keyboard.up("ArrowRight");
  await page.screenshot({ path: join(saida, "voo.png") });
  await browser.close();
  console.log(`capturas em ${saida}`);
} finally {
  encerrar();
}
