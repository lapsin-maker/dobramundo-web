/** Telas em HTML sobre o canvas: HUD, pausa e resultado. */

import "./voo.css";
import { STAR_THRESHOLDS } from "../content";
import type { Banner } from "./banners";
import { HEART_PATH, STAR_PATH, h, icon, setText } from "./dom";
import type { HudModel } from "./hud";
import type { ResultModel } from "./result";
import { UI } from "./texts";

const PAUSE_PATH = "M5 4h5v16H5zM14 4h5v16h-5z";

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
  private readonly flash: HTMLElement;
  private readonly shown = new Map<Banner, HTMLElement>();
  private previous: HudModel | null = null;
  readonly pauseButton: HTMLButtonElement;

  constructor(onPause: () => void, cityName: string) {
    this.fill = h("div", { class: "barra__cheio" });
    this.percent = h("span", { class: "hud__pct" }, "0%");
    this.stage = h("span", { class: "hud__estagio" });
    this.cityLabel = h("span", { class: "hud__rotulo" }, cityName);
    this.bar = h("div", { class: "barra", role: "progressbar", "aria-label": "Transformação da cidade" }, this.fill);
    for (const at of STAR_THRESHOLDS) {
      const mark = icon(STAR_PATH, "marca");
      mark.style.left = `${at}%`;
      this.marks.push(mark);
      this.bar.append(mark);
    }
    this.livesBox = h("div", { class: "hud__vidas", role: "img" });
    this.score = h("span", { class: "hud__pontos" });
    for (const el of [this.score, this.percent]) {
      el.addEventListener("animationend", () => el.classList.remove("hud__ganho"));
    }
    this.combo = h("span", { class: "hud__combo", hidden: true });
    this.pauseButton = h(
      "button",
      {
        class: "botao botao--pequeno hud__pausa",
        type: "button",
        title: "Pausar o voo (P ou Esc)",
        "aria-keyshortcuts": "P Escape",
      },
      icon(PAUSE_PATH, "voo__pausa-icone"),
      h("span", {}, UI.pausa),
    );
    this.pauseButton.addEventListener("click", onPause);
    this.mission = h("div", { class: "hud__meta", hidden: true });
    this.banners = h("div", { class: "banners", "aria-live": "polite" });
    this.flash = h("div", { class: "batida", "aria-hidden": "true" });
    this.flash.addEventListener("animationend", () => this.flash.classList.remove("batida--ativa"));

    const city = h(
      "div",
      { class: "hud__cidade cartao" },
      h("div", { class: "hud__linha" }, this.cityLabel, this.stage, this.percent),
      this.bar,
    );
    const right = h(
      "div",
      { class: "hud__direita" },
      h("div", { class: "hud__placar cartao" }, this.livesBox, this.score, this.combo),
      this.pauseButton,
    );
    this.el = h(
      "div",
      { class: "hud", hidden: true },
      this.flash,
      h("div", { class: "hud__topo" }, city, right),
      h("div", { class: "hud__avisos" }, this.banners),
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
    const previous = this.previous;
    this.previous = model;

    const progress = Math.round(model.fill * 10);
    if (previous === null || progress !== Math.round(previous.fill * 10)) {
      this.fill.style.transform = `scaleX(${progress / 1000})`;
    }
    if (previous === null || model.percent !== previous.percent || model.stars !== previous.stars) {
      this.bar.setAttribute("aria-valuenow", String(model.percent));
      this.bar.setAttribute("aria-valuetext", `${model.percent}% transformada, ${model.stars} de 3 estrelas`);
      setText(this.percent, `${model.percent}%`);
      // Só destaca saltos da coleta ou do reparo, não cada incremento do voo passivo.
      if (previous !== null && model.fill - previous.fill >= 1) this.percent.classList.add("hud__ganho");
    }
    if (model.stageName !== previous?.stageName) setText(this.stage, model.stageName);
    if (model.stars !== previous?.stars) {
      model.marks.forEach((m, i) => this.marks[i]?.classList.toggle("marca--ganha", m.earned));
    }

    if (previous === null || model.lives !== previous.lives || model.maxLives !== previous.maxLives) {
      while (this.hearts.length < model.maxLives) {
        const heart = icon(HEART_PATH, "vida");
        this.hearts.push(heart);
        this.livesBox.append(heart);
      }
      this.hearts.forEach((heart, i) => {
        heart.classList.toggle("vida--perdida", i >= model.lives);
        heart.classList.toggle("vida--recuperada", previous !== null && i >= previous.lives && i < model.lives);
        heart.style.display = i < model.maxLives ? "" : "none";
      });
      this.livesBox.setAttribute("aria-label", model.livesLabel);
    }
    if (model.score !== previous?.score) {
      setText(this.score, model.scoreText);
      if (previous !== null && model.score > previous.score) this.score.classList.add("hud__ganho");
    }
    if (model.comboText !== previous?.comboText) {
      this.combo.hidden = model.comboText === null;
      if (model.comboText !== null) setText(this.combo, model.comboText);
    }
    if (model.mission !== previous?.mission) {
      this.mission.hidden = model.mission === null;
      if (model.mission !== null) setText(this.mission, model.mission);
    }
  }

  /** Sincroniza os banners na tela com a lista atual (cria os novos, tira os que saíram). */
  syncBanners(items: readonly Banner[]): void {
    if (!items.length && !this.shown.size) return;
    for (const [banner, el] of this.shown) {
      if (!items.includes(banner)) {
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
    this.flash.classList.add("batida--ativa");
  }

  reset(): void {
    this.previous = null;
    this.score.classList.remove("hud__ganho");
    this.percent.classList.remove("hud__ganho");
    this.syncBanners([]);
    this.flash.classList.remove("batida--ativa");
  }
}

export const PAUSE_HINT = "Aperte P ou Esc para continuar.";
export const PAUSE_HINT_BODY = "Aperte P ou Esc, ou mantenha o cursor sobre o botão até o anel se completar.";

export class PauseView {
  readonly el: HTMLElement;
  readonly resumeButton: HTMLButtonElement;
  private readonly hint: HTMLElement;

  constructor(onResume: () => void, onQuit: () => void, onOptions: () => void) {
    this.resumeButton = h("button", { class: "botao", type: "button" }, UI.continuar);
    const options = h("button", { class: "botao botao--sec", type: "button" }, "Opções");
    const quit = h("button", { class: "botao botao--sec", type: "button" }, UI.encerrar);
    this.resumeButton.addEventListener("click", onResume);
    options.addEventListener("click", onOptions);
    quit.addEventListener("click", onQuit);
    this.hint = h("p", { class: "painel__dica", id: "pausa-dica", role: "status", "aria-live": "polite" }, PAUSE_HINT);
    this.el = h(
      "div",
      {
        class: "tela voo-pausa",
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": "pausa-titulo",
        "aria-describedby": "pausa-dica pausa-opcoes",
        hidden: true,
      },
      h(
        "div",
        { class: "painel" },
        h("h2", { id: "pausa-titulo" }, icon(PAUSE_PATH, "voo__pausa-icone"), UI.pausado),
        this.hint,
        h(
          "p",
          { class: "painel__dica", id: "pausa-opcoes" },
          "Em Opções, você pode trocar o controle sem perder o voo.",
        ),
        h("div", { class: "painel__botoes" }, this.resumeButton, options, quit),
      ),
    );
  }

  /** Texto de apoio da pausa; `alert` destaca avisos como "Volte para a frente da câmera". */
  setMessage(text: string, alert = false): void {
    setText(this.hint, text);
    if (this.el.dataset["aviso"] !== String(alert)) this.el.dataset["aviso"] = String(alert);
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
      {
        class: "tela voo-resultado",
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": "resultado-titulo",
        "aria-describedby": "resultado-resumo",
        hidden: true,
      },
      h(
        "div",
        { class: "painel painel--largo" },
        this.body,
        h("div", { class: "painel__botoes" }, this.againButton, home),
      ),
    );
  }

  render(model: ResultModel, nextBuild: string | null = null): void {
    this.el.dataset["humor"] = model.mood;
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
    const cells = h("ul", { class: "resultado__recursos", "aria-labelledby": "resultado-recursos" });
    for (const cell of model.cells) {
      const item = h(
        "li",
        { class: "recurso", "data-recurso": cell.key },
        h("img", {
          class: "recurso__arte",
          src: `${import.meta.env.BASE_URL}art/voo/item_${cell.key}.webp`,
          alt: "",
          width: 48,
          height: 48,
        }),
        h("span", { class: "recurso__nome" }, cell.name),
        h("strong", { class: "recurso__qtd" }, `+${cell.amount}`),
      );
      cells.append(item);
    }
    this.body.replaceChildren(
      h(
        "div",
        { class: "resultado__resumo" },
        stars,
        h("h2", { id: "resultado-titulo" }, model.title),
        h(
          "p",
          { class: "resultado__linha", id: "resultado-resumo" },
          h("span", {}, model.restorationText),
          h("strong", {}, model.scoreText),
        ),
        h(
          "p",
          {
            class: "resultado__novidades",
            "data-novidades": "",
            "data-conquista": model.newStars > 0 || model.newRecord,
            hidden: news === "",
          },
          news,
        ),
      ),
      h(
        "div",
        { class: "resultado__coleta" },
        h("h3", { id: "resultado-recursos" }, UI.recursos),
        cells,
        this.hint,
        h("p", { class: "resultado__detalhes" }, model.details.join("  ·  ")),
      ),
    );
  }

  show(visible: boolean): void {
    this.el.hidden = !visible;
    if (visible) {
      this.againButton.focus({ preventScroll: true });
      this.body.scrollIntoView({ block: "start" });
    }
  }
}
