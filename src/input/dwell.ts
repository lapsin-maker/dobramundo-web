/**
 * Seleção por permanência: o cursor parado sobre um botão por `dwellTime` segundos o aciona.
 *
 * Porte do Menu.update de dobramundo/ui/widgets.py, sem foco por teclado nem desenho: a camada de tela
 * passa os retângulos dos botões (em px da janela) e recebe a chave do botão acionado.
 */

/** Permanência padrão sobre um botão (segundos). */
export const DWELL_S = 2.0;
/** Permanência nos editores, que pedem mais cuidado. */
export const DWELL_EDITOR_S = 3.0;
/** Pixels que o botão em seleção cresce de cada lado (contra o tremor). */
export const HOLD_MARGIN = 30;
/** Segundos fora dele que ainda mantêm a contagem. */
export const LEAVE_TOLERANCE = 0.5;
/** Quanto da tela o cursor alcança a partir do centro (eixo 1 = metade da tela). */
export const POINTER_REACH = 0.5;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DwellButton {
  key: string;
  rect: Rect;
  enabled: boolean;
}

export type Pointer = [number, number];

/** Retângulo crescido em `amount` px de cada lado. */
function grow(rect: Rect, amount: number): Rect {
  return { x: rect.x - amount, y: rect.y - amount, w: rect.w + 2 * amount, h: rect.h + 2 * amount };
}

function contains(rect: Rect, point: Pointer): boolean {
  return point[0] >= rect.x && point[0] < rect.x + rect.w && point[1] >= rect.y && point[1] < rect.y + rect.h;
}

/** Cursor corporal na janela: eixos (-1..1, y para cima) -> px, limitado às bordas. */
export function axesToPointer(ax: number, ay: number, width: number, height: number): Pointer {
  const x = Math.round(width / 2 + ax * width * POINTER_REACH);
  const y = Math.round(height / 2 - ay * height * POINTER_REACH);
  return [Math.max(0, Math.min(width - 1, x)), Math.max(0, Math.min(height - 1, y))];
}

export class DwellMenu {
  hover: string | null = null;
  dwell = 0;
  /** Segundos fora do botão em seleção. */
  away = 0;
  armed = true;
  private latchedRect: Rect | null = null;
  private latchedKey: string | null = null;
  private latchedAway = 0;

  reset(): void {
    this.hover = null;
    this.dwell = 0;
    this.away = 0;
    this.armed = true;
    this.latchedRect = null;
    this.latchedKey = null;
    this.latchedAway = 0;
  }

  /** Progresso (0..1) da contagem em andamento, para o anel do cursor. */
  progress(dwellTime: number): number {
    return this.hover !== null && this.armed ? Math.min(1, this.dwell / dwellTime) : 0;
  }

  /**
   * Avança a permanência; devolve a chave do botão acionado por ela, ou null.
   *
   * O rastreamento do corpo treme alguns pixels por quadro: o botão em seleção cresce HOLD_MARGIN de
   * cada lado e sair dele por até LEAVE_TOLERANCE segundos não zera a contagem (ela só fica parada).
   */
  update(dt: number, pointer: Pointer | null, buttons: readonly DwellButton[], dwellTime: number): string | null {
    const directAt = (): DwellButton | null =>
      pointer === null ? null : (buttons.find((b) => b.enabled && contains(b.rect, pointer)) ?? null);

    if (this.latchedRect !== null) {
      const direct = directAt();
      if (pointer !== null && contains(grow(this.latchedRect, 8), pointer)) {
        this.latchedAway = 0;
        if (direct === null || direct.key === this.latchedKey) {
          this.away = 0;
          return null;
        }
        // Ir direto a outro alvo é deliberado: o antigo continua bloqueado e o novo começa a contar.
        this.latchedRect = null;
        this.latchedKey = null;
      } else if (pointer === null) {
        // Perda do rastreamento congela o anel; passada a tolerância, descarta a permanência quase completa.
        this.latchedAway += dt;
        if (this.latchedAway <= LEAVE_TOLERANCE) return null;
        this.latchedRect = null;
        this.latchedKey = null;
        this.hover = null;
        this.dwell = 0;
        this.armed = true;
        return null;
      } else {
        this.latchedAway += dt;
        if (this.latchedAway <= 0.18) return null;
        this.latchedRect = null;
        this.latchedKey = null;
        this.latchedAway = 0;
        this.armed = true;
        this.hover = null;
        this.dwell = 0;
      }
    }
    const current = this.hover === null ? null : (buttons.find((b) => b.key === this.hover && b.enabled) ?? null);
    const direct = directAt();
    let hovered: DwellButton | null;
    if (direct !== null) {
      // Um cartão vizinho sob o ponteiro vence a margem expandida do atual.
      hovered = direct;
    } else if (current !== null && pointer !== null && contains(grow(current.rect, HOLD_MARGIN), pointer)) {
      this.away = 0;
      hovered = current;
    } else {
      hovered = null;
      if (pointer !== null) {
        hovered = buttons.find((b) => b !== current && b.enabled && contains(grow(b.rect, 8), pointer)) ?? null;
      }
      if (hovered === null && current !== null) {
        this.away += dt;
        if (this.away <= LEAVE_TOLERANCE) return null; // saída breve: a contagem espera
      }
    }
    const hoveredKey = hovered?.key ?? null;
    if (hoveredKey !== this.hover) {
      this.hover = hoveredKey;
      this.dwell = 0;
      this.away = 0;
      this.armed = true;
    }
    if (hovered === null || !this.armed) return null;
    this.dwell += dt;
    if (this.dwell >= dwellTime) {
      this.dwell = 0;
      this.armed = false; // sai do botão para poder acionar de novo
      this.latchedKey = hovered.key;
      this.latchedRect = { ...hovered.rect };
      this.latchedAway = 0;
      return hovered.key;
    }
    return null;
  }
}
