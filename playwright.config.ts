import { defineConfig, devices } from "@playwright/test";

// Testa o site já montado (npm run build), como ele vai para o GitHub Pages.
export default defineConfig({
  testDir: "e2e",
  // Um teste por vez: a cena 3D roda por software e os testes medem tempo real;
  // em paralelo eles disputam a CPU e ficam instáveis, sem ganhar tempo.
  fullyParallel: false,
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
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
