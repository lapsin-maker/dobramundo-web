/** Funcionamento offline: registra o service worker (gerado no build, dist/sw.js) e avisa de versão nova. */

/** Só em produção; com ?teste=1 só se vier também &sw=1 (os testes não querem cache atrapalhando). */
export function shouldRegister(search: string, production: boolean): boolean {
  if (!production) return false;
  const params = new URLSearchParams(search);
  return params.get("teste") !== "1" || params.get("sw") === "1";
}

function showUpdateNotice(worker: ServiceWorker): void {
  if (document.getElementById("aviso-versao") !== null) return;
  const notice = document.createElement("div");
  notice.id = "aviso-versao";
  notice.className = "aviso-versao";
  notice.setAttribute("role", "status");
  const text = document.createElement("span");
  text.textContent = "Nova versão disponível";
  const reload = document.createElement("button");
  reload.type = "button";
  reload.className = "aviso-versao__botao";
  reload.textContent = "Recarregar";
  reload.addEventListener("click", () => {
    // A versão nova só assume (e a página só recarrega) quando o jogador pede.
    navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
    worker.postMessage({ tipo: "PULAR" });
  });
  const later = document.createElement("button");
  later.type = "button";
  later.className = "aviso-versao__botao aviso-versao__botao--discreto";
  later.textContent = "Depois";
  later.addEventListener("click", () => notice.remove());
  notice.append(text, reload, later);
  document.body.append(notice);
}

/** Espera o navegador ficar ocioso (ou o prazo): o pré-cache não disputa rede e disco com a abertura do jogo. */
function whenIdle(task: () => void, deadlineMs = 4000): void {
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(task, { timeout: deadlineMs });
  else window.setTimeout(task, 1000);
}

export function registerServiceWorker(search: string = window.location.search): void {
  if (!("serviceWorker" in navigator) || !shouldRegister(search, import.meta.env.PROD)) return;
  const register = (): void => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .then((registration) => {
        const watch = (worker: ServiceWorker | null): void => {
          if (worker === null) return;
          worker.addEventListener("statechange", () => {
            // "installed" com um service worker já no comando = versão nova esperando.
            if (worker.state === "installed" && navigator.serviceWorker.controller !== null) showUpdateNotice(worker);
          });
        };
        if (registration.waiting !== null && navigator.serviceWorker.controller !== null)
          showUpdateNotice(registration.waiting);
        watch(registration.installing);
        registration.addEventListener("updatefound", () => watch(registration.installing));
      })
      .catch((error: unknown) => {
        console.warn("Service worker não registrou; o jogo segue sem modo offline.", error);
      });
  };
  window.addEventListener("load", () => whenIdle(register));
}
