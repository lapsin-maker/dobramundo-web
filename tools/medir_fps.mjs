// Mede fps, custo da thread principal e memória do voo em cada bioma, com GPU de verdade (não roda na CI).
// Uso: npm run build && node tools/medir_fps.mjs [opções]
//   --qualidade=alta,media   qualidades a medir; "auto" omite o parâmetro (governador automático)
//   --segundos=6             duração de cada voo medido
//   --biomas=amazonia,caatinga
//   --viewport=1920x1080
//   --dist=<pasta>           serve essa build em vez de ./dist (ex.: uma build de referência guardada)
//   --cpu=<N>                desacelera a CPU da página N vezes (CDP Emulation.setCPUThrottlingRate)
//   --gl=<backend ANGLE>     --use-angle=; padrão d3d11 no Windows, metal no macOS. swiftshader = WebGL por software
//   --camera=<arquivo.y4m|.mjpeg>  webcam falsa com esse vídeo: escolhe um segmento do corpo, aceita a câmera,
//                            calibra e mede o voo com o MediaPipe de verdade (sem tecla apertada)
//   --segmento="Cabeça"      segmento do corpo no modo câmera (nome do botão na preparação)
//   --json=<arquivo>         grava também todos os resultados em JSON
//   --sem-worker             força o detector na thread principal
//   --perfil-cpu=<arquivo>   grava o perfil de CPU do último voo
// Sobe o `vite preview` na porta 4174 e, para cada bioma e qualidade, voa o tempo pedido.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, errors } from "@playwright/test";
import { preview } from "vite";

const argumento = (nome, padrao) => {
  const a = process.argv.find((x) => x.startsWith(`--${nome}=`));
  return a === undefined ? padrao : a.slice(nome.length + 3);
};
const qualidades = argumento("qualidade", "alta,media").split(",");
const segundos = Number(argumento("segundos", "6"));
const dist = argumento("dist", null);
const cpu = Number(argumento("cpu", "1"));
const camera = argumento("camera", null);
const segmento = argumento("segmento", "Cabeça");
const jsonSaida = argumento("json", null);
const perfilSaida = argumento("perfil-cpu", null);
const semWorker = process.argv.includes("--sem-worker");
const [largura, altura] = argumento("viewport", "1920x1080").split("x").map(Number);
const glPadrao = process.platform === "win32" ? "d3d11" : process.platform === "darwin" ? "metal" : null;
const gl = argumento("gl", glPadrao);
const PORTA = 4174;
const TODOS_BIOMAS = [
  ["amazonia", "Amazônia", "Manaus"],
  ["caatinga", "Caatinga", "Petrolina"],
];
const filtro = argumento("biomas", null)?.split(",");
const BIOMAS = TODOS_BIOMAS.filter(([chave]) => filtro === undefined || filtro.includes(chave));

const percentil = (valores, p) => {
  const ordenado = [...valores].sort((a, b) => a - b);
  return ordenado[Math.min(ordenado.length - 1, Math.floor(p * ordenado.length))] ?? 0;
};

/** Instrumentação injetada antes do jogo: tarefas longas, callbacks de quadro do vídeo e chamadas de desenho. */
function instrumentar(semWorker) {
  if (semWorker) delete window.Worker;
  const m = {
    longas: 0,
    longasMs: 0,
    rvfc: 0,
    rvfcMs: 0,
    inferencias: 0,
    desenhos: 0,
    fbos: 0,
    posesWorker: 0,
    esperaMs: 0,
  };
  window.__medida = m;
  const worker = { inicioMs: null, prontoMs: null, delegado: null, ultimoResultadoMs: null, erro: null };
  window.__workerPose = worker;
  // Detector num worker: conta as respostas e o tempo entre mandar o quadro e receber os pontos.
  const WorkerOriginal = window.Worker;
  if (WorkerOriginal) {
    window.Worker = class extends WorkerOriginal {
      constructor(...a) {
        super(...a);
        const envios = new Map();
        const postar = this.postMessage.bind(this);
        this.postMessage = (dados, ...resto) => {
          if (dados?.t === "frame") envios.set(dados.id, performance.now());
          else if (dados?.t === "init") worker.inicioMs = performance.now();
          return postar(dados, ...resto);
        };
        this.addEventListener("error", (e) => {
          worker.erro = e.message;
        });
        this.addEventListener("messageerror", () => {
          worker.erro = "Falha ao receber mensagem do worker";
        });
        this.addEventListener("message", ({ data }) => {
          if (data?.t === "result") {
            m.posesWorker += 1;
            worker.ultimoResultadoMs = performance.now();
            const t0 = envios.get(data.id);
            if (t0 !== undefined) m.esperaMs += worker.ultimoResultadoMs - t0;
            envios.delete(data.id);
          } else if (data?.t === "ready") {
            worker.prontoMs = performance.now();
            worker.delegado = data.delegate;
          } else if (data?.t === "init-error" || data?.t === "detect-error") {
            worker.erro = data.message;
            envios.delete(data.id);
          }
        });
      }
    };
  }
  try {
    new PerformanceObserver((lista) => {
      for (const e of lista.getEntries()) {
        m.longas += 1;
        m.longasMs += e.duration;
      }
    }).observe({ type: "longtask" });
  } catch {
    /* sem longtask */
  }
  const rvfc = HTMLVideoElement.prototype.requestVideoFrameCallback;
  if (rvfc) {
    let ultimoQuadro = -1;
    HTMLVideoElement.prototype.requestVideoFrameCallback = function (cb) {
      return rvfc.call(this, (agora, meta) => {
        const t0 = performance.now();
        cb(agora, meta);
        const dt = performance.now() - t0;
        // A prévia e o detector podem receber o mesmo quadro.
        if (meta.presentedFrames !== ultimoQuadro) {
          m.rvfc += 1;
          ultimoQuadro = meta.presentedFrames;
        }
        m.rvfcMs += dt;
        if (dt > 1) m.inferencias += 1; // o detectForVideo roda dentro do callback
      });
    };
  }
  // Só o canvas do jogo (no documento) conta: o MediaPipe usa um canvas próprio.
  const proto = WebGL2RenderingContext.prototype;
  for (const nome of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
    const original = proto[nome];
    proto[nome] = function (...a) {
      if (this.canvas.isConnected) m.desenhos += 1;
      return original.apply(this, a);
    };
  }
  const bind = proto.bindFramebuffer;
  proto.bindFramebuffer = function (alvo, fb) {
    if (fb !== null && this.canvas.isConnected) m.fbos += 1;
    return bind.call(this, alvo, fb);
  };
}

async function metricas(cdp) {
  const { metrics } = await cdp.send("Performance.getMetrics");
  return Object.fromEntries(metrics.map((x) => [x.name, x.value]));
}

async function medir(browser, qualidade, [, bioma, cidade]) {
  const context = await browser.newContext({
    viewport: { width: largura, height: altura },
    permissions: camera === null ? [] : ["camera"],
    serviceWorkers: "block",
  });
  await context.addInitScript(instrumentar, semWorker);
  const page = await context.newPage();
  const erros = [];
  const avisos = [];
  let cpuInicializada = false;
  page.on("pageerror", (e) => erros.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const texto = msg.text();
      if (/^INFO: Created TensorFlow Lite XNNPACK delegate for CPU\.?$/.test(texto.trim())) cpuInicializada = true;
      else erros.push(texto);
    }
    if (msg.type() === "warning") avisos.push(msg.text());
  });
  const q = qualidade === "auto" ? "" : `&qualidade=${qualidade}`;
  await page.goto(`http://localhost:${PORTA}/?teste=1&semente=7&memoria=1&perfil=pronto${q}`);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  if (cpu !== 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  const clicar = (nome, exato = true) => page.getByRole("button", { name: nome, exact: exato }).click();
  await clicar("Jogar");
  await clicar("Voar");
  await clicar(`Voar em ${cidade}`, false);
  const t0 = Date.now();
  let calibracaoS = null;
  if (camera !== null) {
    await page
      .getByRole("group", { name: "Como você vai jogar?" })
      .getByRole("button", { name: segmento, exact: true })
      .click();
    await clicar("Decolar", false);
    await clicar("Usar a câmera");
    try {
      await page.waitForFunction(
        () => window.__dobramundo?.estado === "voo" && window.__dobramundo.corpo?.calibrado === true,
        null,
        { timeout: 240_000, polling: 250 },
      );
    } catch (erro) {
      if (!(erro instanceof errors.TimeoutError)) throw erro;
      const diagnostico = await page.evaluate(() => ({
        agoraMs: performance.now(),
        estado: window.__dobramundo?.estado,
        corpo: window.__dobramundo?.corpo,
        medida: window.__medida,
        worker: window.__workerPose,
        tela: document.body.innerText.slice(0, 500),
      }));
      const dados = {
        bioma,
        qualidade,
        segmento,
        semWorker,
        ...diagnostico,
        erros: erros.slice(-5),
        avisos: avisos.slice(-5),
      };
      throw new Error(`Tempo esgotado na calibração da câmera: ${JSON.stringify(dados)}`, { cause: erro });
    }
    calibracaoS = (Date.now() - t0) / 1000;
  } else {
    await clicar("Decolar", false);
    await page.waitForFunction(() => window.__dobramundo?.estado === "voo", null, { timeout: 60_000 });
  }
  await page.evaluate(() => window.__dobramundo?.carregado());
  if (camera === null) await page.keyboard.down("ArrowRight"); // o avião mexe um pouco, como no jogo
  if (perfilSaida !== null) {
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
    await cdp.send("Profiler.start");
  }
  const antes = await metricas(cdp);
  const resultado = await page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        const m = window.__medida;
        const base = { ...m };
        const intervalos = [];
        const heap = () => performance.memory?.usedJSHeapSize ?? null;
        const heapInicio = heap();
        let heapAnterior = heapInicio;
        let quedas = 0;
        let visiveis = 0;
        let comCorpo = 0;
        let anterior = performance.now();
        const inicio = anterior;
        const quadro = (agora) => {
          intervalos.push(agora - anterior);
          anterior = agora;
          const h = heap();
          if (h !== null && heapAnterior !== null && h < heapAnterior - 1024 * 1024) quedas += 1;
          heapAnterior = h;
          const corpo = window.__dobramundo?.corpo;
          if (corpo) {
            comCorpo += 1;
            if (corpo.visivel) visiveis += 1;
          }
          if (agora - inicio < ms) requestAnimationFrame(quadro);
          else {
            const d = Object.fromEntries(Object.keys(base).map((k) => [k, m[k] - base[k]]));
            resolve({
              intervalos,
              duracao: agora - inicio,
              heapInicio,
              heapFim: heap(),
              quedas,
              visivel: comCorpo === 0 ? null : visiveis / comCorpo,
              d,
              estado: window.__dobramundo?.estado,
              delegadoWorker: window.__workerPose.delegado,
            });
          }
        };
        requestAnimationFrame(quadro);
      }),
    segundos * 1000,
  );
  const depois = await metricas(cdp);
  if (perfilSaida !== null) {
    const { profile } = await cdp.send("Profiler.stop");
    writeFileSync(perfilSaida, JSON.stringify(profile));
    // tempo próprio por função (ms), as 40 mais caras
    const proprio = new Map();
    const passo = new Map(profile.nodes.map((no) => [no.id, no]));
    profile.samples.forEach((id, i) => {
      const no = passo.get(id);
      const f = no.callFrame;
      const nome = `${f.functionName || "(anônima)"} ${f.url.split("/").pop()}:${f.lineNumber + 1}`;
      proprio.set(nome, (proprio.get(nome) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
    });
    const topo = [...proprio].sort((a, b) => b[1] - a[1]).slice(0, 40);
    console.log("  perfil de CPU (tempo próprio, ms):");
    for (const [nome, ms] of topo) console.log(`    ${ms.toFixed(1).padStart(8)}  ${nome}`);
  }
  if (camera === null) await page.keyboard.up("ArrowRight");
  const renderer = await page.evaluate(() => {
    const c = document.createElement("canvas").getContext("webgl2");
    const info = c?.getExtension("WEBGL_debug_renderer_info");
    return c && info ? c.getParameter(info.UNMASKED_RENDERER_WEBGL) : "?";
  });
  await context.close();
  const { intervalos, duracao, d } = resultado;
  const usaWorker = resultado.delegadoWorker != null || d.posesWorker > 0;
  const leituras = usaWorker ? d.posesWorker : d.inferencias;
  const n = intervalos.length;
  const porQuadro = (nome) => ((depois[nome] - antes[nome]) * 1000) / n;
  const min = duracao / 60000;
  const mb = (b) => (b === null ? null : b / 1024 / 1024);
  return {
    bioma,
    qualidade,
    modo: camera === null ? "teclado" : `camera:${segmento}`,
    cpu,
    gl: gl ?? "padrão",
    viewport: `${largura}x${altura}`,
    fps: (n / duracao) * 1000,
    p50: percentil(intervalos, 0.5),
    p95: percentil(intervalos, 0.95),
    p99: percentil(intervalos, 0.99),
    pior: Math.max(...intervalos),
    acima20: intervalos.filter((x) => x > 20).length,
    acima33: intervalos.filter((x) => x > 33.4).length,
    acima50: intervalos.filter((x) => x > 50).length,
    quadros: n,
    tarefaMs: porQuadro("TaskDuration"),
    scriptMs: porQuadro("ScriptDuration"),
    layoutMs: porQuadro("LayoutDuration"),
    estiloMs: porQuadro("RecalcStyleDuration"),
    longas: d.longas,
    longasMs: d.longasMs,
    memoria: mb(resultado.heapFim),
    heapMBmin: resultado.heapInicio === null ? null : (mb(resultado.heapFim) - mb(resultado.heapInicio)) / min,
    quedasGC: resultado.quedas,
    desenhosQuadro: d.desenhos / n,
    fbosQuadro: d.fbos / n,
    rvfcSeg: d.rvfc / (duracao / 1000),
    posesSeg: leituras / (duracao / 1000),
    poseMsQuadro: d.rvfcMs / n,
    poseMsLeitura: leituras === 0 ? 0 : (usaWorker ? d.esperaMs : d.rvfcMs) / leituras,
    detector: camera === null ? null : usaWorker ? "worker" : "thread principal",
    visivel: resultado.visivel,
    calibracaoS,
    estadoFinal: resultado.estado,
    delegado:
      camera === null
        ? null
        : (resultado.delegadoWorker ??
          (cpuInicializada || avisos.some((a) => a.includes("GPU indisponível")) ? "CPU" : "GPU")),
    renderer,
    erros: erros.length,
    mensagensErro: erros.slice(0, 5),
  };
}

const resultados = [];
const servidor = await preview({
  build: dist === null ? undefined : { outDir: resolve(dist) },
  preview: { port: PORTA, strictPort: true },
});
let browser;
try {
  const args = ["--enable-gpu", "--ignore-gpu-blocklist", "--enable-precise-memory-info"];
  if (gl !== null) args.push(`--use-angle=${gl}`);
  if (gl === "swiftshader") args.push("--enable-unsafe-swiftshader");
  if (camera !== null)
    args.push(
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      `--use-file-for-fake-video-capture=${resolve(camera)}`,
    );
  browser = await chromium.launch({ args });
  console.log(
    `${browser.version()}, ${largura}x${altura}, ${segundos} s de voo por bioma, cpu ${cpu}x, angle ${gl ?? "padrão"}, ` +
      `${camera === null ? "teclado" : `câmera (${segmento}) ${camera}`}${dist === null ? "" : `, dist ${dist}`}`,
  );
  console.log("bioma     qualidade  fps médio  p95 quadro  pior quadro  memória JS   erros");
  for (const qualidade of qualidades) {
    for (const bioma of BIOMAS) {
      const r = await medir(browser, qualidade, bioma);
      resultados.push(r);
      console.log(
        `${r.bioma.padEnd(9)} ${r.qualidade.padEnd(9)} ${r.fps.toFixed(1).padStart(9)}  ${`${r.p95.toFixed(1)} ms`.padStart(10)}  ${`${r.pior.toFixed(0)} ms`.padStart(11)}  ${r.memoria === null ? "n/d".padStart(10) : `${r.memoria.toFixed(0)} MB`.padStart(10)}  ${r.erros}`,
      );
      console.log(
        `  quadro p50/p95/p99 ${r.p50.toFixed(1)}/${r.p95.toFixed(1)}/${r.p99.toFixed(1)} ms; >20/>33/>50 ms: ${r.acima20}/${r.acima33}/${r.acima50} de ${r.quadros}`,
      );
      console.log(
        `  thread principal por quadro: tarefa ${r.tarefaMs.toFixed(2)} ms, script ${r.scriptMs.toFixed(2)}, layout ${r.layoutMs.toFixed(2)}, estilo ${r.estiloMs.toFixed(2)}; ` +
          `longtasks ${r.longas} (${r.longasMs.toFixed(0)} ms)`,
      );
      console.log(
        `  heap ${r.heapMBmin === null ? "n/d" : `${r.heapMBmin.toFixed(1)} MB/min`}, quedas de GC ${r.quedasGC}; desenhos/quadro ${r.desenhosQuadro.toFixed(0)}, framebuffers/quadro ${r.fbosQuadro.toFixed(1)}`,
      );
      if (camera !== null)
        console.log(
          `  pose (${r.detector}): ${r.posesSeg.toFixed(1)} leituras/s (${r.rvfcSeg.toFixed(1)} quadros de vídeo/s), ${r.poseMsLeitura.toFixed(1)} ms por leitura, ${r.poseMsQuadro.toFixed(2)} ms/quadro na thread principal; ` +
            `visível ${((r.visivel ?? 0) * 100).toFixed(0)}%; calibrou em ${r.calibracaoS?.toFixed(1)} s; delegado ${r.delegado}`,
        );
      if (r.estadoFinal !== "voo") console.log(`  atenção: estado no fim da medida = ${r.estadoFinal}`);
      for (const e of r.mensagensErro) console.log(`  erro: ${e.slice(0, 200)}`);
      if (bioma === BIOMAS[0] && qualidade === qualidades[0]) console.log(`  GPU: ${r.renderer}`);
    }
  }
  if (jsonSaida !== null) writeFileSync(jsonSaida, JSON.stringify(resultados, null, 2));
} finally {
  try {
    await browser?.close();
  } finally {
    await servidor.close();
  }
}
