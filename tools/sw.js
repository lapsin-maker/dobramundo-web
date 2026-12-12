// Service worker do Dobramundo. O plugin tools/plugin_pwa.mjs preenche a versão e a lista do pré-cache
// (os dois marcadores entre sublinhados duplos, abaixo) e grava o resultado em dist/sw.js. Os caminhos são
// relativos ao próprio sw.js (e portanto ao BASE_URL do site): o mesmo código serve na raiz e em /dobramundo-web/.
/* eslint-disable no-undef */
const VERSAO = "__VERSAO__";
const PRECACHE = __PRECACHE__;
const CACHE_FIXO = `dobramundo-fixo-${VERSAO}`;
const CACHE_USO = `dobramundo-uso-${VERSAO}`;
const RAIZ = new URL("./", self.location.href);

// Só depois de usados: o resto dos modelos low-poly e das aquarelas do voo, tudo do MediaPipe (wasm e modelo
// de pose) e o som em M4A (a cópia para navegadores sem Ogg Vorbis).
const SOB_DEMANDA = [
  /\/audio\/[^/]+\.m4a$/,
  /\/models\/lowpoly\/[^/]+\.glb$/,
  /\/art\/voo\/[^/]+\.webp$/,
  /\/mediapipe\//,
  /\/models\/pose_landmarker[^/]*\.task$/,
  /\/assets\/vision_bundle-[^/]+\.js$/,
  /\/assets\/poseWorker-[^/]+\.js$/,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_FIXO).then((cache) => cache.addAll(PRECACHE.map((caminho) => new URL(caminho, RAIZ).href))),
  );
  // Sem skipWaiting aqui: a versão nova espera o jogador aceitar o aviso (mensagem PULAR).
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const nomes = await caches.keys();
      await Promise.all(
        nomes
          .filter((nome) => nome.startsWith("dobramundo-") && nome !== CACHE_FIXO && nome !== CACHE_USO)
          .map((nome) => caches.delete(nome)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.tipo === "PULAR") self.skipWaiting();
});

async function guardar(request, resposta) {
  try {
    const copia = resposta.clone();
    const cache = await caches.open(CACHE_USO);
    await cache.put(request, copia);
  } catch {
    // Sem espaço ou sem acesso ao cache, o jogo ainda pode usar a resposta da rede.
  }
}

async function cacheFirst(event, sobDemanda) {
  const { request } = event;
  for (const cacheName of [CACHE_FIXO, CACHE_USO]) {
    // ignoreVary: alguns servidores mandam "Vary: Origin" e os scripts com crossorigin levam o cabeçalho Origin.
    const guardado = await caches.match(request, { cacheName, ignoreVary: true }).catch(() => undefined);
    if (guardado) return guardado;
  }
  const resposta = await fetch(request);
  // respondWith ainda mantém o evento ativo. A gravação pode terminar depois da entrega ao navegador.
  if (sobDemanda && resposta.status === 200) event.waitUntil(guardar(request, resposta));
  return resposta;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(RAIZ.href)) return;

  if (request.mode === "navigate") {
    // Abre o index.html guardado, com ou sem parâmetros na URL; online, tenta a rede primeiro.
    event.respondWith(
      fetch(request).catch(async () => {
        const pagina = await caches
          .open(CACHE_FIXO)
          .then((cache) => cache.match(new URL("index.html", RAIZ).href, { ignoreVary: true }));
        return pagina || Response.error();
      }),
    );
    return;
  }

  // Arquivos de teste de range (áudio/vídeo parcial) vão direto à rede.
  if (request.headers.has("range")) return;

  const fixo = PRECACHE.some((caminho) => new URL(caminho, RAIZ).href === url.href);
  if (fixo) {
    event.respondWith(cacheFirst(event, false));
  } else if (SOB_DEMANDA.some((regra) => regra.test(url.pathname))) {
    event.respondWith(cacheFirst(event, true));
  }
});
