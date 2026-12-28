/**
 * Primitivas de tempo usadas em todo o sistema.
 *
 * Convenções da especificação (seções 6.4, 6.6 e 6.7):
 * - Datas são representadas em ISO curto 'AAAA-MM-DD'.
 * - Horários são minutos desde 00:00 (0–1439).
 * - Um término anterior ao início indica o dia seguinte: representamos o fim
 *   como minutos "estendidos" (até 2879) e como instante absoluto em minutos.
 * - Instates são "minutos absolutos de Maceió": dias desde a época (1970-01-01,
 *   calculados como UTC) × 1440 + minutos do dia. Como America/Maceio é UTC-3
 *   fixo, sem horário de verão, comparações e durações são consistentes.
 */

/** Minutos desde 00:00 de um dia (0–1439). */
export type Minutos = number

/** Minutos desde 00:00 do dia de referência; pode exceder 1439 quando o horário cruza a meia-noite. */
export type MinutosEstendidos = number

/** Data no formato 'AAAA-MM-DD'. Só é construída pelas funções de `utils/datas`. */
export type DataISO = string

/** Intervalo inclusivo de datas ISO. */
export interface IntervaloDatas {
  readonly inicio: DataISO
  readonly fim: DataISO
}

/** Horário do dia no formato 'HH:MM'. */
export type HoraTexto = string

/** Instante absoluto em minutos (ver convenção no cabeçalho do arquivo). */
export type Instante = number

/** Intervalo de horário dentro do dia, com término possivelmente no dia seguinte. */
export interface IntervaloHorario {
  /** Minutos do início (0–1439). */
  readonly inicio: Minutos
  /** Minutos estendidos do término: sempre maior que `inicio` e menor que `inicio + 1440`. */
  readonly fim: MinutosEstendidos
}

/** Janela semiaberta [inicio, fim) em instantes absolutos. */
export interface IntervaloAbsoluto {
  readonly inicio: Instante
  readonly fim: Instante
}
