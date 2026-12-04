// Mede fps e memória do voo em cada bioma, com GPU de verdade (não roda na CI).
// Uso: npm run build && node tools/medir_fps.mjs [--qualidade=alta,media] [--segundos=6]
// Sobe o `vite preview` na porta 4174, abre o Chromium com ANGLE/D3D11 em 1920x1080 e, para cada
// bioma e qualidade, voa o tempo pedido e imprime fps médio, p95 do tempo de quadro e memória JS.
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const argumento = (nome, padrao) => process.argv.find((a) => a.startsWith(`--${nome}=`))?.split("=")[1] ?? padrao;
const qualidades = argumento("qualidade", "alta,media").split(",");
const segundos = Number(argumento("segundos", "6"));
const PORTA = 4174;
const BIOMAS = [
  ["Amazônia", "Manaus"],
  ["Caatinga", "Petrolina"],
];

const servidor = spawn("npx", ["vite", "preview", "--port", String(PORTA), "--strictPort", "--bypass-lock"], {
  stdio: "ignore",
  shell: true,
});
const encerrar = () => {
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(servidor.pid), "/t", "/f"], { stdio: "ignore" });
  else servidor.kill();
};

async function esperarServidor() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`http://localhost:${PORTA}/`)).ok) return;
    } catch {
      /* ainda subindo */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("vite preview não respondeu");
}

const percentil = (valores, p) => {
  const ordenado = [...valores].sort((a, b) => a - b);
  return ordenado[Math.min(ordenado.length - 1, Math.floor(p * ordenado.length))] ?? 0;
};

async function medir(browser, qualidade, [bioma, cidade]) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const erros = [];
  page.on("pageerror", (e) => erros.push(e.message));
  await page.goto(`http://localhost:${PORTA}/?teste=1&semente=7&memoria=1&perfil=pronto&qualidade=${qualidade}`);
  const clicar = (nome, exato = true) => page.getByRole("button", { name: nome, exact: exato }).click();
  await clicar("Jogar");
  await clicar("Voar");
  await clicar(`Voar em ${cidade}`, false);
  await clicar("Decolar", false);
  await page.waitForFunction(() => window.__dobramundo?.estado === "voo", null, { timeout: 60_000 });
  await page.evaluate(() => window.__dobramundo?.carregado());
  await page.keyboard.down("ArrowRight"); // o avião mexe um pouco, como no jogo
  const resultado = await page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        const intervalos = [];
        let anterior = performance.now();
        const inicio = anterior;
        const quadro = (agora) => {
          intervalos.push(agora - anterior);
          anterior = agora;
          if (agora - inicio < ms) requestAnimationFrame(quadro);
          else resolve({ intervalos, memoria: performance.memory?.usedJSHeapSize ?? null });
        };
        requestAnimationFrame(quadro);
      }),
    segundos * 1000,
  );
  await page.keyboard.up("ArrowRight");
  const gl = await page.evaluate(() => {
    const c = document.createElement("canvas").getContext("webgl2");
    const info = c?.getExtension("WEBGL_debug_renderer_info");
    return c && info ? c.getParameter(info.UNMASKED_RENDERER_WEBGL) : "?";
  });
  await page.close();
  const { intervalos, memoria } = resultado;
  const total = intervalos.reduce((a, b) => a + b, 0);
  return {
    bioma,
    qualidade,
    fps: (intervalos.length / total) * 1000,
    p95: percentil(intervalos, 0.95),
    pior: Math.max(...intervalos),
    memoria: memoria === null ? null : memoria / 1024 / 1024,
    gl,
    erros: erros.length,
  };
}

try {
  await esperarServidor();
  const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
  console.log(`${browser.version()}, 1920x1080, ${segundos} s de voo por bioma`);
  console.log("bioma     qualidade  fps médio  p95 quadro  pior quadro  memória JS   erros");
  for (const qualidade of qualidades) {
    for (const bioma of BIOMAS) {
      const r = await medir(browser, qualidade, bioma);
      console.log(
        `${r.bioma.padEnd(9)} ${r.qualidade.padEnd(9)} ${r.fps.toFixed(1).padStart(9)}  ${`${r.p95.toFixed(1)} ms`.padStart(10)}  ${`${r.pior.toFixed(0)} ms`.padStart(11)}  ${r.memoria === null ? "n/d".padStart(10) : `${r.memoria.toFixed(0)} MB`.padStart(10)}  ${r.erros}`,
      );
      if (bioma === BIOMAS[0] && qualidade === qualidades[0]) console.log(`  GPU: ${r.gl}`);
    }
  }
  await browser.close();
} finally {
  encerrar();
}
