/** Base das telas de menu (fora do voo): o que elas pedem ao jogo e o esqueleto comum. */

import { WASTE_TYPES } from "../../content";
import type { MenuScreen } from "../../app/flow";
import type { Profile } from "../../save/profile";
import type { ProfileRepository } from "../../save/store";
import { preloadAfter } from "./aquarela";
import { STAR_PATH, h, icon, setText } from "../dom";

/** Tom do aviso curto (leitores de tela leem os dois). */
export type NoticeTone = "ok" | "aviso";

/** O que as telas de menu podem pedir ao jogo. Quem implementa é a classe Game. */
export interface MenuHost {
  /** Piloto aberto. Só é lido enquanto há um piloto (todas as telas depois da escolha). */
  readonly profile: Profile;
  readonly profileId: string | null;
  readonly repo: ProfileRepository;
  go(screen: MenuScreen): void;
  /** Grava o piloto atual (sem esperar). */
  save(): void;
  /** Opções mudaram: aplica (volume, controle, contraste...) e grava. */
  optionsChanged(): void;
  /** Efeito sonoro de tela (nome do arquivo sem extensão). */
  sfx(name: string): void;
  notify(text: string, tone?: NoticeTone): void;
  // perfis
  openProfile(id: string): Promise<void>;
  createProfile(): Promise<void>;
  removeProfile(id: string): Promise<void>;
  importProfile(text: string): Promise<void>;
  exportProfile(id: string): Promise<void>;
  // fluxo
  acceptNotice(): void;
  finishPilot(): void;
  finishIntro(): void;
  /** Escolheu o destino no mapa: vai à preparação. */
  chooseBiome(key: string): void;
  /** Bioma escolhido para o próximo voo. */
  readonly biomeKey: string;
  chooseMode(mode: string): void;
  selectControl(key: string): void;
  readonly controlKey: string;
  takeOff(): void;
  /** Treino de mira (esperar o anel de permanência); ao terminar ou sair, volta à tela `back`. */
  practiceAim(back: MenuScreen): void;
  /** Ensaio de voo sem vidas; ao terminar ou sair, volta à tela `back`. */
  practiceFlight(back: MenuScreen): void;
  /** Cursor do jogador na janela (corpo ou mouse), ou null se não há. */
  pointer(): [number, number] | null;
  setFullscreen(on: boolean): void;
  /** Texto de erro da câmera para a preparação (vazio se não há). */
  readonly cameraMessage: string;
}

/** Nome em português de cada recurso, para avisos. */
export const WASTE_NAMES: Readonly<Record<string, string>> = Object.fromEntries(
  WASTE_TYPES.map((w) => [w.key, w.name]),
);

let counter = 0;

/** Uma tela de menu: seção com título, corpo reconstruível e dica de volta. */
export abstract class MenuView {
  readonly el: HTMLElement;
  protected readonly content: HTMLElement;
  protected readonly heading: HTMLElement;
  /** Editores (piloto e hangar) pedem a permanência mais lenta nos menus por corpo. */
  get editor(): boolean {
    return false;
  }
  /** Tela para onde Esc leva (null: Esc não faz nada aqui). */
  readonly backTo: MenuScreen | null;
  private visible = false;

  protected constructor(
    protected readonly host: MenuHost,
    readonly name: MenuScreen,
    title: string,
    backTo: MenuScreen | null,
    wide = false,
  ) {
    counter += 1;
    const id = `menu-${name}-${counter}`;
    this.backTo = backTo;
    this.heading = h("h2", { id, class: "menu__titulo", tabindex: -1 }, title);
    this.content = h("div", { class: "menu__conteudo" });
    this.el = h(
      "section",
      { class: wide ? "menu menu--largo" : "menu", "data-tela": name, "aria-labelledby": id, hidden: true },
      this.heading,
      this.content,
    );
  }

  /** Título atual (algumas telas mudam o título com o estado). */
  protected setTitle(title: string): void {
    setText(this.heading, title);
  }

  /** Reconstrói o conteúdo com o estado atual do piloto. */
  protected abstract render(): void;

  /** Passo de tempo, chamado a cada quadro enquanto a tela está à mostra. */
  update(dt: number): void {
    void dt;
  }

  /** Esc: volta (telas com confirmação sobrescrevem). */
  back(): void {
    if (this.backTo !== null) this.host.go(this.backTo);
  }

  get shown(): boolean {
    return this.visible;
  }

  show(visible: boolean): void {
    const was = this.visible;
    this.visible = visible;
    this.el.hidden = !visible;
    if (visible && !was) {
      this.render();
      this.el.scrollTop = 0;
      this.heading.focus({ preventScroll: true });
      preloadAfter(this.name);
    }
  }

  /** Reconstrói mantendo o botão focado (pelo atributo data-foco) no lugar. */
  refresh(): void {
    if (!this.visible) return;
    const active = document.activeElement;
    const key = active instanceof HTMLElement && this.el.contains(active) ? (active.dataset["foco"] ?? null) : null;
    this.render();
    if (key !== null) {
      const again = this.el.querySelector<HTMLElement>(`[data-foco="${CSS.escape(key)}"]`);
      again?.focus({ preventScroll: true });
    }
  }
}

/** Botão do menu: classe, rótulo, ação e chave de foco opcional. */
export function menuButton(
  label: string,
  onClick: () => void,
  options: {
    kind?: "primario" | "sec" | "perigo";
    foco?: string;
    disabled?: boolean;
    pressed?: boolean;
    className?: string;
    silent?: boolean;
    title?: string;
  } = {},
): HTMLButtonElement {
  const kind = options.kind ?? "sec";
  const classes = ["botao", kind === "primario" ? "" : kind === "perigo" ? "botao--perigo" : "botao--sec"];
  if (options.pressed === true) classes.push("botao--escolhido");
  if (options.className !== undefined) classes.push(options.className);
  const button = h(
    "button",
    {
      class: classes.filter((c) => c !== "").join(" "),
      type: "button",
      "data-foco": options.foco,
      "data-sem-som": options.silent === true ? "" : undefined,
      disabled: options.disabled === true,
      "aria-pressed": options.pressed === undefined ? undefined : String(options.pressed),
      title: options.title,
    },
    label,
  );
  button.addEventListener("click", onClick);
  return button;
}

/** Fichas com a quantidade de cada recurso (e, opcionalmente, o custo a pagar). */
export function resourceChips(
  wallet: Readonly<Record<string, number>>,
  cost?: Readonly<Record<string, number>>,
): HTMLElement {
  const list = h("ul", { class: "fichas", "aria-label": cost === undefined ? "Recursos" : "Custo" });
  for (const waste of WASTE_TYPES) {
    const have = wallet[waste.key] ?? 0;
    const need = cost?.[waste.key];
    if (cost !== undefined && !need) continue;
    const enough = need === undefined || have >= need;
    list.append(
      h(
        "li",
        { class: enough ? "ficha" : "ficha ficha--falta", "data-recurso": waste.key },
        h("span", { class: "ficha__cor", style: `background:rgb(${waste.color.join(",")})`, "aria-hidden": "true" }),
        h("span", { class: "ficha__nome" }, waste.name),
        h("strong", { class: "ficha__qtd" }, need === undefined ? String(have) : `${have}/${need}`),
      ),
    );
  }
  return list;
}

/** Três estrelas (ou `total`), as `count` primeiras acesas, com texto para leitores de tela. */
export function starsRow(count: number, total = 3, className = "estrelas"): HTMLElement {
  const row = h("span", { class: className, role: "img", "aria-label": `${count} de ${total} estrelas` });
  for (let i = 0; i < total; i++) row.append(icon(STAR_PATH, i < count ? "estrela estrela--ganha" : "estrela"));
  return row;
}

/** Barra de progresso simples (0 a 1) com texto para leitores de tela. */
export function progressBar(value: number, label: string, text: string): HTMLElement {
  const fill = h("div", { class: "barra__cheio" });
  fill.style.width = `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`;
  return h(
    "div",
    {
      class: "barra barra--menu",
      role: "progressbar",
      "aria-label": label,
      "aria-valuemin": 0,
      "aria-valuemax": 100,
      "aria-valuenow": Math.round(value * 100),
      "aria-valuetext": text,
    },
    fill,
  );
}
