import { defineConfig } from "vitest/config";

// No GitHub Pages o site fica em /dobramundo-web/; localmente, na raiz.
export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  build: {
    target: "es2022",
    sourcemap: true,
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
