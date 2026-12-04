/** Aviso ao supervisor e aos responsáveis: aparece na primeira vez de cada piloto. */

import { h } from "../dom";
import { CONSENT_LINES, CONSENT_TITLE } from "../texts";
import { MenuView, menuButton } from "./base";
import type { MenuHost } from "./base";

export class NoticeView extends MenuView {
  constructor(host: MenuHost) {
    super(host, "aviso", CONSENT_TITLE, "perfis");
  }

  protected render(): void {
    const lines = h("ul", { class: "menu__lista" });
    for (const line of CONSENT_LINES) lines.append(h("li", {}, line));
    this.content.replaceChildren(
      lines,
      h(
        "div",
        { class: "menu__acoes" },
        menuButton("Entendi, sou o supervisor", () => this.host.acceptNotice(), { kind: "primario", foco: "entendi" }),
        menuButton("Voltar", () => this.host.go("perfis"), { foco: "voltar" }),
      ),
    );
  }
}
