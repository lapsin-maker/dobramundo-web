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

/** O ponto está no retângulo crescido em `amount` px de cada lado (sem criar o retângulo). */
function contains(rect: Rect, point: Pointer, amount = 0): boolean {
  const x = rect.x - amount;
  const y = rect.y - amount;
  return point[0] >= x && point[0] < x + (rect.w + 2 * amount) && point[1] >= y && point[1] < y + (rect.h + 2 * amount);
}

/** Primeiro botão habilitado sob o ponteiro. */
function directAt(pointer: Pointer | null, buttons: readonly DwellButton[]): DwellButton | null {
  if (pointer === null) return null;
  for (const b of buttons) if (b.enabled && contains(b.rect, pointer)) return b;
  return null;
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
    if (this.latchedRect !== null) {
      const direct = directAt(pointer, buttons);
      if (pointer !== null && contains(this.latchedRect, pointer, 8)) {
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
    let current: DwellButton | null = null;
    if (this.hover !== null) {
      for (const b of buttons) {
        if (b.key === this.hover && b.enabled) {
          current = b;
          break;
        }
      }
    }
    const direct = directAt(pointer, buttons);
    let hovered: DwellButton | null;
    if (direct !== null) {
      // Um cartão vizinho sob o ponteiro vence a margem expandida do atual.
      hovered = direct;
    } else if (current !== null && pointer !== null && contains(current.rect, pointer, HOLD_MARGIN)) {
      this.away = 0;
      hovered = current;
    } else {
      hovered = null;
      if (pointer !== null) {
        for (const b of buttons) {
          if (b !== current && b.enabled && contains(b.rect, pointer, 8)) {
            hovered = b;
            break;
          }
        }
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
