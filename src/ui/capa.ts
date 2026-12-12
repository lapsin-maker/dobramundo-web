import "./capa.css";

/** A capa nasce oculta no HTML: nem o SVG sem CSS nem a marca sem paisagem chegam à tela. */
export async function revealTitle(
  title: HTMLElement,
  logo: SVGSVGElement,
  landscape: HTMLImageElement,
  loader: HTMLElement,
): Promise<void> {
  const layers = Array.from(logo.querySelectorAll("image"), (layer) => {
    const image = new Image();
    image.src = layer.href.baseVal;
    return image.decode();
  });
  const [backdrop, lettering] = await Promise.allSettled([
    landscape.decode(),
    Promise.all(layers),
    document.fonts.load('500 1em "Fredoka"'),
    document.fonts.load('900 1em "Nunito"'),
  ]);

  if (backdrop.status === "rejected") landscape.remove();
  if (lettering.status === "rejected") logo.replaceWith("Dobramundo");
  title.hidden = false;
  loader.remove();
  if (lettering.status === "fulfilled") animateLogo(logo);
}

/** O avião contorna as letras e deixa a pincelada da marca. Os pontos estão no espaço do SVG (900 × 503). */
function animateLogo(logo: SVGSVGElement): void {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches || document.documentElement.classList.contains("reduzir-movimento")) return;

  const duration = 3900;
  const plane = logo.querySelector(".capa__aviao");
  const trail = logo.querySelector(".capa__traco");
  const letters = logo.querySelector(".capa__letras");
  const tail = logo.querySelector(".capa__cauda");
  if (!plane || !trail || !letters || !tail) return;

  // A última posição é a do desenho estático, inclusive quando a animação é interrompida.
  const point = (ms: number, x: number, y: number, angle: number, scale = 1): Keyframe => ({
    offset: ms / duration,
    transform: `translate(${x - 802}px, ${y - 63}px) rotate(${angle}deg) scale(${scale})`,
  });
  const flight = plane.animate(
    [
      point(0, 1000, 489, -149, 0),
      point(300, 963, 489, -149, 0),
      point(500, 844, 482, -145, 1.08),
      point(830, 656, 455, -149, 0.98),
      point(1160, 490, 452, -155, 1),
      point(1500, 285, 443, -145, 0.98),
      point(1830, 128, 393, -132, 0.94),
      point(2000, 71, 337, -103, 0.87),
      point(2160, 66, 259, -51, 0.84),
      point(2340, 106, 180, -29, 0.92),
      point(2500, 176, 113, -6, 0.96),
      point(2660, 244, 86, 18),
      point(2830, 325, 79, 38),
      point(3160, 524, 135, 48),
      point(3330, 607, 150, 32),
      point(3500, 694, 128, 10),
      point(3760, 785, 75, -3),
      point(duration, 802, 63, 0),
    ],
    duration,
  );
  // Na vinheta, o prolongamento do M aparece da direita para a esquerda, atrás do avião.
  const underline = tail.animate([{ transform: "translateX(400px)" }, { transform: "translateX(0)" }], {
    delay: 610,
    duration: 740,
    fill: "backwards",
  });
  const wash = trail.animate(
    [
      { strokeDashoffset: 1, opacity: 0 },
      { strokeDashoffset: 0.9, opacity: 1, offset: 0.1 },
      { strokeDashoffset: 0, opacity: 1 },
    ],
    { delay: 1710, duration: 2190, fill: "backwards" },
  );
  const ink = letters.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 550, easing: "ease-out" });
  const settle = (): void => {
    flight.cancel();
    underline.cancel();
    wash.cancel();
    ink.cancel();
  };
  reduced.addEventListener("change", settle, { once: true });
  const cleanup = (): void => reduced.removeEventListener("change", settle);
  flight.onfinish = cleanup;
  flight.oncancel = cleanup;
}
