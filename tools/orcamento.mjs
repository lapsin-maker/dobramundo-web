// Orçamento de peso: mede o download inicial do build (dist/) e falha se passar do limite.
// Uso: node tools/orcamento.mjs [pasta-do-build]   (roda na CI depois de npm run build)
//
// Download inicial = index.html + JS e CSS que o html carrega logo de cara (script, modulepreload,
// stylesheet) + fontes que o CSS pede, tudo em gzip e sem sourcemaps. Imagens, áudio e modelos 3D
// já são formatos comprimidos e carregam depois (por tela ou por bioma); entram só no relatório.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/** Limite do download inicial (gzip), em kB. Medido em 2026-12: ~0,45 MB; o limite dá folga de ~40%. */
export const LIMITE_INICIAL_KB = 650;

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = resolve(raiz, process.argv[2] ?? "dist");
if (!existsSync(join(dist, "index.html"))) {
  console.error(`orcamento: ${dist}/index.html não existe; rode npm run build antes.`);
  process.exit(2);
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} kB`;
const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;
const bruto = (arquivo) => statSync(join(dist, arquivo)).size;
const gzip = (arquivo) => gzipSync(readFileSync(join(dist, arquivo)), { level: 9 }).length;

function listar(pasta) {
  const achados = [];
  for (const entrada of readdirSync(pasta, { withFileTypes: true })) {
    const caminho = join(pasta, entrada.name);
    if (entrada.isDirectory()) achados.push(...listar(caminho));
    else achados.push(relative(dist, caminho).split("\\").join("/"));
  }
  return achados.sort();
}

/** "/dobramundo-web/assets/x.js" ou "./assets/x.js" -> "assets/x.js" */
function relativo(url) {
  return url.replace(/^(\.\/|\/)/, "").replace(/^[^/]+\/(?=assets\/|fonts\/)/, "");
}

const html = readFileSync(join(dist, "index.html"), "utf8");
const iniciais = new Set(["index.html"]);
for (const [, url] of html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) iniciais.add(relativo(url));
for (const [, tag] of html.matchAll(/<link([^>]*)>/g)) {
  if (!/rel="(modulepreload|stylesheet)"/.test(tag)) continue;
  const href = /href="([^"]+)"/.exec(tag);
  if (href) iniciais.add(relativo(href[1]));
}
for (const arquivo of [...iniciais]) {
  if (!arquivo.endsWith(".css")) continue;
  const css = readFileSync(join(dist, arquivo), "utf8");
  for (const [, url] of css.matchAll(/url\(["']?([^)"']+\.(?:ttf|woff2?))["']?\)/g)) iniciais.add(relativo(url));
}

console.log("Download inicial (gzip, sem sourcemaps)");
let inicial = 0;
for (const arquivo of [...iniciais].sort()) {
  if (!existsSync(join(dist, arquivo))) {
    console.error(`  ! ${arquivo} citado no html/css mas não está em dist/`);
    process.exit(2);
  }
  const tamanho = gzip(arquivo);
  inicial += tamanho;
  console.log(`  ${kb(tamanho).padStart(10)}  ${arquivo}`);
}
console.log(`  ${kb(inicial).padStart(10)}  TOTAL (limite ${LIMITE_INICIAL_KB} kB)\n`);

const todos = listar(dist).filter((arquivo) => !arquivo.endsWith(".map"));
const soma = (filtro) => todos.filter(filtro).reduce((total, arquivo) => total + bruto(arquivo), 0);

console.log("Por bioma (tamanho em disco, já comprimido; baixa na primeira vez que o bioma é usado)");
for (const [chave, sigla] of [
  ["amazonia", "AM_"],
  ["caatinga", "CA_"],
]) {
  const modelos = soma((a) => a.startsWith(`models/lowpoly/${sigla}`));
  const arte = soma((a) => a.startsWith("art/") && a.includes(chave));
  const musica = soma((a) => a.startsWith("audio/") && a.includes(`musica_${chave}`) && a.endsWith(".ogg"));
  console.log(
    `  ${chave.padEnd(9)} ${mb(modelos + arte + musica)}  (modelos ${mb(modelos)}, aquarelas ${mb(arte)}, música ${mb(musica)})`,
  );
}
const comuns = soma((a) => /^models\/lowpoly\/(?!AM_|CA_)/.test(a) && !a.endsWith("manifesto.json"));
console.log(`  comuns    ${mb(comuns)}  (resíduos, vila e peças do piloto)\n`);

const camera = soma(
  (a) => /^assets\/(vision_bundle|poseWorker)-/.test(a) || a.startsWith("mediapipe/") || a.startsWith("models/pose_"),
);
console.log(`Câmera (só depois do consentimento): ${mb(camera)}  (JS do MediaPipe, wasm e modelo de pose)`);
console.log(
  `Imagens e áudio no total: aquarelas ${mb(soma((a) => a.startsWith("art/")))}, áudio ${mb(soma((a) => a.endsWith(".ogg")))} em OGG (+ ${mb(soma((a) => a.endsWith(".m4a")))} da cópia M4A, só para o Safari antigo)`,
);
console.log(`Site inteiro sem sourcemaps: ${mb(soma(() => true))}\n`);

if (inicial > LIMITE_INICIAL_KB * 1024) {
  console.error(`FALHOU: download inicial de ${kb(inicial)} passa do limite de ${LIMITE_INICIAL_KB} kB.`);
  process.exit(1);
}
console.log(`OK: download inicial de ${kb(inicial)}, dentro do limite de ${LIMITE_INICIAL_KB} kB.`);
