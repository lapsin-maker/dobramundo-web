/** Escolha do piloto: criar, abrir, apagar (com confirmação), exportar e importar o perfil em JSON. */

import { PROFILE_SLOT_LIMIT } from "../../save/store";
import type { ProfileSummary } from "../../save/store";
import { h, setText } from "../dom";
import { MenuView, menuButton, starsRow } from "./base";
import type { MenuHost } from "./base";

function dateText(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export class ProfilesView extends MenuView {
  private summaries: ProfileSummary[] = [];
  private confirming: string | null = null;
  private loaded = false;
  private readonly status: HTMLElement;
  private readonly file: HTMLInputElement;

  constructor(host: MenuHost) {
    super(host, "perfis", "Quem vai voar?", "inicio", true);
    this.el.prepend(h("div", { class: "pilotos__vista", "aria-hidden": "true" }));
    this.status = h("p", { class: "menu__aviso", role: "status", "aria-live": "polite" });
    this.file = h("input", {
      type: "file",
      accept: ".json,application/json",
      hidden: true,
      "aria-label": "Arquivo do piloto",
    });
    this.file.addEventListener("change", () => void this.importFile());
  }

  /** Mensagem curta abaixo da lista (erro de importação, limite de pilotos...). */
  message(text: string): void {
    setText(this.status, text);
  }

  protected render(): void {
    if (!this.loaded) this.content.replaceChildren(h("p", { class: "menu__sub" }, "Procurando os pilotos..."));
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.summaries = await this.host.repo.list();
    } catch (error) {
      this.summaries = [];
      this.message(error instanceof Error ? error.message : "Não consegui ler os pilotos.");
    }
    this.loaded = true;
    if (this.shown) this.draw();
  }

  private draw(): void {
    const full = this.summaries.length >= PROFILE_SLOT_LIMIT;
    const first = this.summaries.length === 0;
    const list = h("ul", { class: "pilotos", "aria-label": "Pilotos salvos", hidden: first });
    for (const summary of this.summaries) list.append(this.card(summary));
    this.content.replaceChildren(
      h(
        "p",
        { class: "menu__sub" },
        first
          ? "Crie seu primeiro piloto para guardar seus voos e sua vila."
          : "Cada piloto guarda seus voos e sua vila.",
      ),
      list,
      h(
        "div",
        { class: "menu__acoes" },
        menuButton("Novo piloto", () => void this.host.createProfile(), {
          kind: first ? "primario" : "sec",
          foco: "novo",
          disabled: full,
        }),
        menuButton("Importar piloto", () => this.file.click(), { foco: "importar", disabled: full }),
        menuButton("Voltar", () => this.host.go("inicio"), { foco: "voltar" }),
      ),
      full
        ? h(
            "p",
            { class: "menu__aviso" },
            `Limite de ${PROFILE_SLOT_LIMIT} pilotos. Apague um para criar ou importar outro.`,
          )
        : "",
      this.status,
      this.file,
    );
  }

  private card(summary: ProfileSummary): HTMLElement {
    const active = summary.id === this.host.profileId;
    const confirming = this.confirming === summary.id;
    const info = h(
      "div",
      { class: "piloto-card__info" },
      h("strong", { class: "piloto-card__nome" }, summary.label),
      active ? h("span", { class: "piloto-card__atual" }, "Piloto atual") : "",
      h(
        "span",
        { class: "piloto-card__sub" },
        summary.readable
          ? `${summary.flights === 1 ? "1 voo" : `${summary.flights} voos`} · ${dateText(summary.updatedAt)}`
          : "Este piloto não pode ser aberto agora.",
        summary.readable ? starsRow(summary.stars, 6, "estrelas estrelas--pequenas") : "",
      ),
    );
    const actions = h("div", { class: "piloto-card__acoes", role: "group", "aria-label": summary.label });
    if (confirming) {
      actions.append(
        h(
          "span",
          { class: "piloto-card__confirma", role: "alert" },
          `Apagar o ${summary.label}? Não dá para desfazer.`,
        ),
        menuButton("Apagar mesmo", () => void this.remove(summary.id), {
          kind: "perigo",
          foco: `apagar-${summary.id}`,
        }),
        menuButton("Cancelar", () => this.cancel(), { foco: `cancelar-${summary.id}` }),
      );
    } else {
      actions.append(
        menuButton("Abrir", () => void this.host.openProfile(summary.id), {
          kind: "primario",
          foco: `abrir-${summary.id}`,
          disabled: !summary.readable,
          title: `Abrir o ${summary.label}`,
        }),
        menuButton("Exportar", () => void this.host.exportProfile(summary.id), {
          foco: `exportar-${summary.id}`,
          disabled: !summary.readable,
          silent: true,
        }),
        menuButton("Apagar", () => this.ask(summary.id), { foco: `apagar-${summary.id}` }),
      );
    }
    const labelled = `${summary.label}, ${summary.readable ? `${summary.stars} estrelas` : "indisponível"}`;
    return h(
      "li",
      { class: active ? "piloto-card piloto-card--atual" : "piloto-card", "aria-label": labelled },
      info,
      actions,
    );
  }

  private ask(id: string): void {
    this.confirming = id;
    this.draw();
    this.el.querySelector<HTMLElement>(`[data-foco="cancelar-${CSS.escape(id)}"]`)?.focus();
  }

  private cancel(): void {
    const id = this.confirming;
    this.confirming = null;
    this.draw();
    if (id !== null) this.el.querySelector<HTMLElement>(`[data-foco="apagar-${CSS.escape(id)}"]`)?.focus();
  }

  override back(): void {
    if (this.confirming !== null) this.cancel();
    else super.back();
  }

  private async remove(id: string): Promise<void> {
    this.confirming = null;
    await this.host.removeProfile(id);
    if (this.shown) this.el.querySelector<HTMLElement>('[data-foco="novo"]:enabled')?.focus();
  }

  private async importFile(): Promise<void> {
    const file = this.file.files?.[0];
    this.file.value = "";
    if (file === undefined) return;
    this.message("");
    try {
      await this.host.importProfile(await file.text());
    } catch (error) {
      this.message(error instanceof Error ? error.message : "Não consegui importar este arquivo.");
    }
    if (this.shown) await this.load();
  }

  /** Recarrega a lista (depois de criar, apagar ou importar). */
  reload(): Promise<void> {
    return this.load();
  }

  override show(visible: boolean): void {
    if (visible && !this.shown) {
      this.confirming = null;
      this.loaded = false;
      this.message("");
    }
    super.show(visible);
  }
}
