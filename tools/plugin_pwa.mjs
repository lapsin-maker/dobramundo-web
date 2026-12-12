// Plugin do Vite que gera o service worker (dist/sw.js) depois do build.
// Lê tools/sw.js, troca a versão (hash do conteúdo do pré-cache) e a lista de arquivos do pré-cache.
// O que não entra no pré-cache é guardado só depois de usado (regras SOB_DEMANDA do sw.js).
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const modelo = join(dirname(fileURLToPath(import.meta.url)), "sw.js");

/** Fora do pré-cache: mapas de código, o próprio sw.js, MediaPipe (só após o consentimento da câmera),
 * modelos e aquarelas do voo da Caatinga, listas de conferência e as cópias M4A do som (só o Safari antigo
 * as usa). */
const FORA_DO_PRECACHE = [
  /\.map$/,
  /^sw\.js$/,
  /^mediapipe\//,
  /^models\/pose_landmarker/,
  /^models\/lowpoly\/CA_/,
  /^art\/voo\/(fundo|margem)_caatinga_/,
  /manifesto\.json$/,
  /^assets\/vision_bundle-/,
  /^assets\/poseWorker-/,
  /^audio\/.+\.m4a$/,
];

function listar(pasta, raiz = pasta) {
  const achados = [];
  for (const entrada of readdirSync(pasta, { withFileTypes: true })) {
    const caminho = join(pasta, entrada.name);
    if (entrada.isDirectory()) achados.push(...listar(caminho, raiz));
    else achados.push(relative(raiz, caminho).split("\\").join("/"));
  }
  return achados.sort();
}

/** Arquivos do pré-cache de um build (caminhos relativos a dist/, com "index.html" no lugar da raiz). */
export function arquivosDoPrecache(saida) {
  return listar(saida).filter((caminho) => !FORA_DO_PRECACHE.some((regra) => regra.test(caminho)));
}

export function pwa() {
  let saida = "dist";
  return {
    name: "dobramundo-pwa",
    apply: "build",
    configResolved(config) {
      saida = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const arquivos = arquivosDoPrecache(saida);
      const hash = createHash("sha256");
      for (const arquivo of arquivos) {
        hash.update(arquivo);
        hash.update(readFileSync(join(saida, arquivo)));
      }
      const versao = hash.digest("hex").slice(0, 10);
      const base = readFileSync(modelo, "utf8");
      if (!base.includes("__VERSAO__") || !base.includes("__PRECACHE__")) throw new Error("tools/sw.js sem marcadores");
      const codigo = base.replace("__VERSAO__", () => versao).replace("__PRECACHE__", () => JSON.stringify(arquivos));
      writeFileSync(join(saida, "sw.js"), codigo);
      console.log(`pwa: sw.js com ${arquivos.length} arquivos no pré-cache (versão ${versao})`);
    },
  };
}
