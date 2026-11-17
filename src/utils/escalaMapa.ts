/**
 * Escala sequencial de 8 faixas do mapa coroplético (RF-3.2). Função pura:
 * recebe a contagem de eventos do bairro e devolve a faixa (0-7) e a cor.
 * Sem bairro (contagem 0) usa a faixa mais clara da escala.
 */

export interface FaixaEscala {
  /** Rótulo exibido na legenda (ex.: "200–400"). */
  readonly rotulo: string
  /** Limite inferior (inclusive). */
  readonly min: number
  /** Limite superior (exclusive); Infinity na última faixa. */
  readonly max: number
  readonly cor: string
}

export const FAIXAS_ESCALA: readonly FaixaEscala[] = [
  { rotulo: '0–50', min: 0, max: 50, cor: '#eff3ff' },
  { rotulo: '50–100', min: 50, max: 100, cor: '#c6dbef' },
  { rotulo: '100–200', min: 100, max: 200, cor: '#9ecae1' },
  { rotulo: '200–400', min: 200, max: 400, cor: '#6baed6' },
  { rotulo: '400–600', min: 400, max: 600, cor: '#4292c6' },
  { rotulo: '600–800', min: 600, max: 800, cor: '#2171b5' },
  { rotulo: '800–1000', min: 800, max: 1000, cor: '#08519c' },
  { rotulo: '1000+', min: 1000, max: Number.POSITIVE_INFINITY, cor: '#08306b' },
]

/** Índice da faixa (0-7) para uma contagem; NaN e negativos caem na faixa 0. */
export function indiceFaixa(total: number): number {
  if (Number.isNaN(total) || total <= 0) return 0
  for (let i = 0; i < FAIXAS_ESCALA.length; i += 1) {
    const faixa = FAIXAS_ESCALA[i]
    if (faixa !== undefined && total >= faixa.min && total < faixa.max) return i
  }
  return FAIXAS_ESCALA.length - 1
}

/** Cor da faixa para a contagem; usada no preenchimento do polígono. */
export function corDaContagem(total: number): string {
  return FAIXAS_ESCALA[indiceFaixa(total)]?.cor ?? '#eff3ff'
}
