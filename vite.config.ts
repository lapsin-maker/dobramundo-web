import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";
import { pwa } from "./tools/plugin_pwa.mjs";

const pacote = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

// No GitHub Pages o site fica em /dobramundo-web/; localmente, na raiz.
export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  define: { __APP_VERSION__: JSON.stringify(pacote.version) },
  plugins: [pwa()],
  // Detector de pose num worker de módulo: o loader wasm do MediaPipe é importado dinamicamente lá dentro.
  worker: { format: "es" },
  build: {
    target: "es2022",
    sourcemap: true,
    // three.js sozinho passa de 500 kB; o orçamento de peso (tools/orcamento.mjs) é quem vigia o download.
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        // three.js (sem os carregadores sob demanda) num arquivo próprio: não muda entre versões do jogo, então o cache do navegador o reaproveita.
        codeSplitting: { groups: [{ name: "three", test: /node_modules[\\/]three[\\/]build[\\/]/ }] },
      },
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
