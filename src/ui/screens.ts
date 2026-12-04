/** Telas em HTML sobre o canvas: HUD, pausa e resultado. */

import type { Banner } from "./banners";
import { HEART_PATH, STAR_PATH, h, icon, setText } from "./dom";
import type { HudModel } from "./hud";
import type { ResultModel } from "./result";
import { UI } from "./texts";

export class HudView {
  readonly el: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly percent: HTMLElement;
  private readonly marks: SVGSVGElement[] = [];
  private readonly hearts: SVGSVGElement[] = [];
  private readonly livesBox: HTMLElement;
  private readonly score: HTMLElement;
  private readonly combo: HTMLElement;
  private readonly mission: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly cityLabel: HTMLElement;
  private readonly banners: HTMLElement;
  private readonly focus: HTMLElement;
  private readonly focusText: HTMLElement;
  private readonly focusBar: HTMLElement;
  private readonly flash: HTMLElement;
  private readonly shown = new Map<Banner, HTMLElement>();
  readonly pauseButton: HTMLButtonElement;

  constructor(onPause: () => void, cityName: string) {
    this.fill = h("div", { class: "barra__cheio" });
    this.percent = h("span", { class: "hud__pct" }, "0%");
    this.stage = h("span", { class: "hud__estagio" });
    this.cityLabel = h("span", { class: "hud__rotulo" }, cityName);
    this.bar = h("div", { class: "barra", role: "progressbar", "aria-label": "Transformação da cidade" }, this.fill);
    for (const at of [100 / 3, 200 / 3, 100]) {
      const mark = icon(STAR_PATH, "marca");
      mark.style.left = `${at}%`;
      this.marks.push(mark);
      this.bar.append(mark);
    }
    this.livesBox = h("div", { class: "hud__vidas", role: "img" });
    this.score = h("span", { class: "hud__pontos" });
    this.combo = h("span", { class: "hud__combo", hidden: true });
    this.pauseButton = h(
      "button",
      // o nome é o texto visível ("Pausa"); a dica fica no title (WCAG 2.5.3)
      { class: "botao botao--pequeno", type: "button", title: "Pausar o voo (P ou Esc)" },
      UI.pausa,
    );
    this.pauseButton.addEventListener("click", () => {
      onPause();
    });
    this.mission = h("div", { class: "hud__meta", hidden: true });
    this.banners = h("div", { class: "banners", "aria-live": "polite" });
    this.focusText = h("div", { class: "foco__texto" });
    this.focusBar = h("div", { class: "foco__tempo" });
    this.focus = h("div", { class: "foco", hidden: true, "aria-live": "assertive" }, this.focusText, this.focusBar);
    this.flash = h("div", { class: "batida", "aria-hidden": "true" });

    const city = h(
      "div",
      { class: "hud__cidade cartao" },
      h("div", { class: "hud__linha" }, this.cityLabel, this.stage, this.percent),
      this.bar,
    );
    const right = h(
      "div",
      { class: "hud__direita cartao" },
      this.livesBox,
      h("div", { class: "hud__linha" }, this.score, this.combo),
      this.pauseButton,
    );
    this.el = h(
      "div",
      { class: "hud", hidden: true },
      this.flash,
      h("div", { class: "hud__topo" }, city, right),
      this.banners,
      this.focus,
      this.mission,
    );
  }

  show(visible: boolean): void {
    this.el.hidden = !visible;
  }

  /** Nome da cidade do voo (muda com o bioma escolhido no mapa). */
  setCity(name: string): void {
    setText(this.cityLabel, name);
  }

  update(model: HudModel): void {
    this.fill.style.width = `${model.fill.toFixed(1)}%`;
    this.bar.setAttribute("aria-valuenow", String(model.percent));
    this.bar.setAttribute("aria-valuetext", `${model.percent}% transformada, ${model.stars} de 3 estrelas`);
    setText(this.percent, `${model.percent}%`);
    setText(this.stage, model.stageName);
    model.marks.forEach((m, i) => this.marks[i]?.classList.toggle("marca--ganha", m.earned));
    while (this.hearts.length < model.maxLives) {
      const heart = icon(HEART_PATH, "vida");
      this.hearts.push(heart);
      this.livesBox.append(heart);
    }
    this.hearts.forEach((heart, i) => {
      heart.classList.toggle("vida--perdida", i >= model.lives);
      heart.style.display = i < model.maxLives ? "" : "none";
    });
    this.livesBox.setAttribute("aria-label", model.livesLabel);
    setText(this.score, model.scoreText);
    if (model.comboText === null) {
      this.combo.hidden = true;
    } else {
      this.combo.hidden = false;
      setText(this.combo, model.comboText);
    }
    if (model.mission === null) {
      this.mission.hidden = true;
    } else {
      this.mission.hidden = false;
      setText(this.mission, model.mission);
    }
    if (model.focus === null) {
      this.focus.hidden = true;
    } else {
      this.focus.hidden = false;
      this.focus.dataset["estado"] = model.focus.state;
      setText(this.focusText, model.focus.text);
      this.focusBar.style.width = `${(model.focus.progress * 100).toFixed(0)}%`;
    }
  }

  /** Sincroniza os banners na tela com a lista atual (cria os novos, tira os que saíram). */
  syncBanners(items: readonly Banner[]): void {
    const alive = new Set(items);
    for (const [banner, el] of this.shown) {
      if (!alive.has(banner)) {
        el.remove();
        this.shown.delete(banner);
      }
    }
    for (const banner of items) {
      if (this.shown.has(banner)) continue;
      const title = h("strong", { class: "banner__titulo" });
      for (let i = 0; i < banner.stars; i++) title.append(icon(STAR_PATH, "banner__estrela"));
      title.append(banner.title);
      const el = h("div", { class: `banner banner--${banner.tone}` }, title);
      if (banner.subtitle) el.append(h("span", { class: "banner__sub" }, banner.subtitle));
      this.banners.append(el);
      this.shown.set(banner, el);
    }
  }

  /** Brilho vermelho curto da batida (a animação some com prefers-reduced-motion). */
  hitFlash(): void {
    this.flash.classList.remove("batida--ativa");
    void this.flash.offsetWidth;
    this.flash.classList.add("batida--ativa");
  }

  reset(): void {
    this.syncBanners([]);
    this.flash.classList.remove("batida--ativa");
  }
}

export const PAUSE_HINT = "Aperte P ou Esc para continuar.";
export const PAUSE_HINT_BODY = "Aperte P ou Esc, ou fique parado sobre o botão por 2 segundos.";

export class PauseView {
  readonly el: HTMLElement;
  readonly resumeButton: HTMLButtonElement;
  private readonly hint: HTMLElement;

  constructor(onResume: () => void, onQuit: () => void) {
    this.resumeButton = h("button", { class: "botao", type: "button" }, UI.continuar);
    const quit = h("button", { class: "botao botao--sec", type: "button" }, UI.encerrar);
    this.resumeButton.addEventListener("click", onResume);
    quit.addEventListener("click", onQuit);
    this.hint = h("p", { class: "painel__dica", role: "status", "aria-live": "polite" }, PAUSE_HINT);
    this.el = h(
      "div",
      { class: "tela", role: "dialog", "aria-modal": "true", "aria-labelledby": "pausa-titulo", hidden: true },
      h(
        "div",
        { class: "painel" },
        h("h2", { id: "pausa-titulo" }, UI.pausado),
        this.hint,
        h("div", { class: "painel__botoes" }, this.resumeButton, quit),
      ),
    );
  }

  /** Texto de apoio da pausa; `alert` destaca avisos como "Volte para a frente da câmera". */
  setMessage(text: string, alert = false): void {
    setText(this.hint, text);
    this.el.dataset["aviso"] = String(alert);
  }

  show(visible: boolean): void {
    this.el.hidden = !visible;
    if (visible) this.resumeButton.focus();
  }
}

export class ResultView {
  readonly el: HTMLElement;
  readonly againButton: HTMLButtonElement;
  private readonly body: HTMLElement;
  /** Aviso opcional abaixo dos recursos (a próxima obra da vila). */
  private readonly hint: HTMLElement;

  constructor(onAgain: () => void, onHome: () => void) {
    this.againButton = h("button", { class: "botao", type: "button" }, UI.voarDeNovo);
    const home = h("button", { class: "botao botao--sec", type: "button" }, UI.vila);
    this.againButton.addEventListener("click", onAgain);
    home.addEventListener("click", onHome);
    this.body = h("div", { class: "resultado__corpo" });
    this.hint = h("p", { class: "resultado__proxima", hidden: true });
    this.el = h(
      "div",
      { class: "tela", role: "dialog", "aria-modal": "true", "aria-labelledby": "resultado-titulo", hidden: true },
      h(
        "div",
        { class: "painel painel--largo" },
        this.body,
        this.hint,
        h("div", { class: "painel__botoes" }, this.againButton, home),
      ),
    );
  }

  render(model: ResultModel, nextBuild: string | null = null): void {
    setText(this.hint, nextBuild ?? "");
    this.hint.hidden = nextBuild === null;
    const stars = h("div", { class: "resultado__estrelas", role: "img", "aria-label": `${model.stars} de 3 estrelas` });
    for (let i = 0; i < 3; i++) stars.append(icon(STAR_PATH, i < model.stars ? "estrela estrela--ganha" : "estrela"));
    const news = [
      model.newStars > 0 ? (model.newStars === 1 ? "Nova estrela!" : `${model.newStars} novas estrelas!`) : "",
      model.newRecord ? "Novo recorde!" : (model.recordText ?? ""),
    ]
      .filter((text) => text !== "")
      .join("  ·  ");
    const cells = h("ul", { class: "resultado__recursos" });
    for (const cell of model.cells) {
      const item = h(
        "li",
        { class: "recurso", "data-recurso": cell.key },
        h("span", { class: "recurso__cor", style: `background:${cell.color}` }),
        h("span", { class: "recurso__nome" }, cell.name),
        h("strong", { class: "recurso__qtd" }, `+${cell.amount}`),
      );
      cells.append(item);
    }
    this.body.replaceChildren(
      h("h2", { id: "resultado-titulo" }, model.title),
      stars,
      h("p", { class: "resultado__linha" }, `${model.restorationText}  ·  ${model.scoreText}`),
      h("p", { class: "resultado__novidades", "data-novidades": "", hidden: news === "" }, news),
      h("h3", {}, "Recursos para a vila"),
      cells,
      h("p", { class: "resultado__detalhes" }, model.details.join("  ·  ")),
    );
  }

  show(visible: boolean): void {
    this.el.hidden = !visible;
    if (visible) this.againButton.focus();
  }
}
