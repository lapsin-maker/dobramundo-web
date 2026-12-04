/** Abertura curta em quatro páginas: manual por padrão, automática se o supervisor ligar. Sempre pulável. */

import { PAGE_DURATIONS } from "../../content";
import { h, s, setText } from "../dom";
import { STORY_ART, artImage, preload } from "./aquarela";
import { FOLD_STEPS, INTRO_CAPTIONS } from "../texts";
import { MenuView, menuButton } from "./base";
import type { MenuHost } from "./base";

const LAST = PAGE_DURATIONS.length - 1;
/** Quanto a legenda "Ela lança o avião ao céu." dura antes de dar lugar à última (segundos). */
const LAUNCH_CAPTION_S = 2.4;

/** Cena de cada página: cidade poluída, jornal, dobradura e lançamento. */
function illustration(page: number): SVGSVGElement {
  const svg = s("svg", { viewBox: "0 0 400 220", class: "abertura__cena", "aria-hidden": "true" }) as SVGSVGElement;
  const ink = { stroke: "#22323a", "stroke-width": 3, "stroke-linejoin": "round" } as const;
  const add = (...nodes: SVGElement[]): void => svg.append(...nodes);
  add(s("rect", { width: 400, height: 220, fill: page === 3 ? "#8fd0f0" : "#b9b3a2" }));
  if (page === 0) {
    for (const [x, w, hgt] of [
      [20, 60, 110],
      [90, 50, 150],
      [150, 70, 90],
      [230, 55, 130],
      [295, 70, 100],
    ] as const)
      add(s("rect", { x, y: 200 - hgt, width: w, height: hgt, fill: "#7b7c78", ...ink }));
    for (const [cx, cy, r] of [
      [110, 40, 24],
      [140, 28, 18],
      [255, 50, 26],
    ] as const)
      add(s("circle", { cx, cy, r, fill: "#6d6a64", opacity: 0.8 }));
    add(s("rect", { x: 0, y: 200, width: 400, height: 20, fill: "#8c8470" }));
  } else if (page === 1) {
    add(
      s("rect", { x: 0, y: 190, width: 400, height: 30, fill: "#8c8470" }),
      s("path", { d: "M110 170 L130 80 L290 70 L300 165 Z", fill: "#efe9d8", ...ink }),
      s("path", { d: "M140 100 H270 M142 118 H266 M144 136 H250 M146 152 H230", stroke: "#4d4a44", "stroke-width": 3 }),
    );
  } else if (page === 2) {
    add(
      s("rect", { x: 0, y: 190, width: 400, height: 30, fill: "#e0d3b5" }),
      s("path", { d: "M200 40 L290 150 L215 130 L200 165 L185 130 L110 150 Z", fill: "#fff", ...ink }),
      s("path", { d: "M200 40 V165", stroke: "#22323a", "stroke-width": 2 }),
    );
  } else {
    add(
      s("circle", { cx: 330, cy: 50, r: 28, fill: "#ffd54f" }),
      s("rect", { x: 0, y: 190, width: 400, height: 30, fill: "#7fc26a" }),
      s(
        "g",
        { transform: "translate(150 90) rotate(-18)" },
        s("path", { d: "M0 -40 L52 40 L8 28 L0 46 L-8 28 L-52 40 Z", fill: "#fff", ...ink }),
      ),
    );
  }
  return svg;
}

export class IntroView extends MenuView {
  private page = 0;
  private time = 0;
  private caption: HTMLElement | null = null;
  private fold: HTMLElement | null = null;

  constructor(host: MenuHost) {
    super(host, "abertura", "Era uma vez", null);
  }

  /** Esc pula a abertura. */
  override back(): void {
    this.host.finishIntro();
  }

  override show(visible: boolean): void {
    if (visible && !this.shown) {
      this.page = 0;
      this.time = 0;
    }
    super.show(visible);
  }

  private captionText(): string {
    if (this.page === LAST) {
      const late = this.time > LAUNCH_CAPTION_S;
      return INTRO_CAPTIONS[late ? 4 : 3];
    }
    return INTRO_CAPTIONS[this.page] ?? "";
  }

  private foldText(): string {
    return FOLD_STEPS[Math.min(FOLD_STEPS.length - 1, Math.floor(this.time / 1.4))] ?? "";
  }

  protected render(): void {
    this.caption = h("p", { class: "abertura__legenda", role: "status", "aria-live": "polite" }, this.captionText());
    this.fold = h("p", { class: "abertura__passo", hidden: this.page !== 2 }, this.foldText());
    this.content.replaceChildren(
      h("div", { class: "abertura" }, this.picture(), this.caption, this.fold),
      h("p", { class: "abertura__pagina", "aria-hidden": "true" }, `${this.page + 1} / ${PAGE_DURATIONS.length}`),
      h(
        "div",
        { class: "menu__acoes" },
        menuButton("Anterior", () => this.go(-1), { foco: "anterior", disabled: this.page === 0 }),
        menuButton(this.page === LAST ? "Começar!" : "Próxima", () => this.go(1), {
          kind: "primario",
          foco: "proxima",
        }),
        menuButton("Pular", () => this.host.finishIntro(), { foco: "pular" }),
      ),
    );
  }

  /** Página pintada; se a imagem não chegar, o desenho simples de reserva ocupa o lugar. */
  private picture(): HTMLElement {
    const name = STORY_ART[this.page];
    const frame = h("div", {
      class: "abertura__quadro recorte",
      "data-pagina": String(this.page),
      "aria-hidden": "true",
    });
    if (name === undefined) {
      frame.append(illustration(this.page));
      return frame;
    }
    const img = artImage(name, "abertura__pintura");
    img.addEventListener("error", () => frame.replaceChildren(illustration(this.page)), { once: true });
    frame.append(img);
    const next = STORY_ART[this.page + 1];
    if (next !== undefined) preload([next]);
    return frame;
  }

  private go(step: number): void {
    if (step > 0 && this.page === LAST) {
      this.host.finishIntro();
      return;
    }
    this.page = Math.max(0, Math.min(LAST, this.page + step));
    this.time = 0;
    this.refresh();
  }

  override update(dt: number): void {
    if (!this.shown) return;
    this.time += dt;
    if (this.caption !== null) setText(this.caption, this.captionText());
    if (this.fold !== null && this.page === 2) setText(this.fold, this.foldText());
    if (!this.host.profile.opcoes.aberturaAutomatica) return;
    if (this.time >= (PAGE_DURATIONS[this.page] ?? 4)) this.go(1);
  }
}
