// Copia os arquivos wasm do MediaPipe Tasks Vision para public/mediapipe/, para que o site os sirva
// sozinho (sem CDN). Roda no postinstall e antes do build e do servidor de desenvolvimento.
// public/mediapipe/ não vai para o Git: é refeito a partir de node_modules.
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const origem = join(raiz, "node_modules", "@mediapipe", "tasks-vision", "wasm");
const destino = join(raiz, "public", "mediapipe");

// Loader e binário das duas variantes: a comum, para o detector na thread principal, e a de módulo,
// para o detector no worker (worker de módulo não tem importScripts).
const arquivos = [
  "vision_wasm_internal.js",
  "vision_wasm_internal.wasm",
  "vision_wasm_module_internal.js",
  "vision_wasm_module_internal.wasm",
];

if (!existsSync(origem)) {
  console.warn("copiar_mediapipe: @mediapipe/tasks-vision não está instalado; nada a copiar.");
  process.exit(0);
}

mkdirSync(destino, { recursive: true });
for (const nome of arquivos) {
  const de = join(origem, nome);
  const para = join(destino, nome);
  if (!existsSync(de)) throw new Error(`copiar_mediapipe: ${de} não existe`);
  if (!existsSync(para) || statSync(para).size !== statSync(de).size) copyFileSync(de, para);
}
console.log(`copiar_mediapipe: ${arquivos.length} arquivos em public/mediapipe/`);
