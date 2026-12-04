import { defineConfig, devices } from "@playwright/test";

// Testa o site já montado (npm run build), como ele vai para o GitHub Pages.
export default defineConfig({
  testDir: "e2e",
  // Um teste por vez em cada máquina: a cena 3D roda por software e os testes medem tempo real;
  // em paralelo eles disputam a CPU e ficam instáveis. "fullyParallel" só faz a CI dividir a suíte
  // entre as máquinas teste a teste (--shard), e não arquivo a arquivo, para as partes ficarem parecidas.
  fullyParallel: true,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://localhost:4173",
  },
  webServer: {
    command: "npm run preview -- --port 4173 --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // Firefox e WebKit rodam só a fumaça (e2e/fumaca.spec.ts, marcada com @fumaca): a suíte completa é do Chromium.
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        // O Firefox sem tela da CI desliga o WebGL; estas preferências pedem o WebGL por software.
        launchOptions: { firefoxUserPrefs: { "webgl.force-enabled": true, "webgl.disabled": false } },
      },
      grep: /@fumaca/,
    },
    { name: "webkit", use: { ...devices["Desktop Safari"] }, grep: /@fumaca/ },
  ],
});
