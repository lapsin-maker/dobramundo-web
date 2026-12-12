/** Aviso ao supervisor e aos responsáveis: aparece na primeira vez de cada piloto. */

import { h, icon } from "../dom";
import { CONSENT_LINES, CONSENT_TITLE } from "../texts";
import { MenuView, menuButton } from "./base";
import type { MenuHost } from "./base";

const topics = [
  {
    title: "Antes de jogar",
    symbol: "M3 12l6 6L21 5",
    lines: CONSENT_LINES.slice(0, 2),
  },
  {
    title: "Câmera e privacidade",
    symbol: "M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3",
    lines: CONSENT_LINES.slice(2, 5),
  },
  {
    title: "Pausas e ajustes",
    symbol: "M7 5h3v14H7z M14 5h3v14h-3z",
    lines: CONSENT_LINES.slice(5),
  },
];

export class NoticeView extends MenuView {
  constructor(host: MenuHost) {
    super(host, "aviso", CONSENT_TITLE, "perfis");
  }

  protected render(): void {
    const guide = h("div", { class: "aviso-guia" });
    for (const { title, symbol, lines } of topics) {
      const section = h("section", {}, h("h3", {}, icon(symbol, "aviso-guia__sinal"), title));
      for (const line of lines) section.append(h("p", {}, line));
      guide.append(section);
    }
    this.content.replaceChildren(
      guide,
      h(
        "div",
        { class: "menu__acoes" },
        menuButton("Entendi, sou o supervisor", () => this.host.acceptNotice(), { kind: "primario", foco: "entendi" }),
        menuButton("Voltar", () => this.host.go("perfis"), { foco: "voltar" }),
      ),
    );
  }
}
