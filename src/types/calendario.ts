import type { StatusEvento } from './evento'
import type { DataISO } from './tempo'

/**
 * Modelo de apresentação da grade mensal (RF-1.1 e RF-1.2). A contagem e os
 * marcadores são derivados das ocorrências do mês; a cor nunca é o único
 * indicador, por isso cada marcador carrega o status (ícone + texto acessível).
 */

/** Um status presente no dia, com a quantidade de eventos. */
export interface MarcadorStatus {
  readonly status: StatusEvento
  readonly total: number
}

/** Resumo de um dia: total de eventos, até 3 status e o excedente. */
export interface ResumoDia {
  readonly total: number
  readonly marcadores: readonly MarcadorStatus[]
  /** Quantidade de status além dos três exibidos (o "+N"). */
  readonly statusesExtras: number
  /** Há evento que começou no dia anterior e continua neste. */
  readonly continuacao: boolean
}

export interface DiaCalendario {
  readonly data: DataISO
  readonly dia: number
  /** Falso para dias de meses vizinhos, exibidos atenuados (RF-1.1). */
  readonly noMes: boolean
  readonly hoje: boolean
  readonly resumo: ResumoDia
}

export const RESUMO_DIA_VAZIO: ResumoDia = {
  total: 0,
  marcadores: [],
  statusesExtras: 0,
  continuacao: false,
}
