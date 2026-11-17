import type { EventoConflitanteResumo, GrupoConflito } from './conflito'
import type { IntervaloAbsoluto } from './tempo'

/**
 * Tipos do kanban de conflitos (Feature 4, seção 7.6): raias por grupo, quatro
 * colunas de status e filtros próprios (RF-4.1 a RF-4.7).
 */

/** Situação exibida (RF-4.6). */
export type SituacaoKanban = 'EM_CONFLITO' | 'RESOLVIDOS' | 'TODOS'

/** Colunas do kanban (RF-4.2): os status que o card pode assumir na raia. */
export const COLUNAS_KANBAN = ['PENDENTE', 'AUTORIZADO', 'INDEFERIDO', 'DESISTENTE'] as const

export type ColunaKanban = (typeof COLUNAS_KANBAN)[number]

export interface FiltrosKanban {
  /** Bairro exato ('' = todos). */
  readonly bairro: string
  /** Natureza do evento ('' = todas). */
  readonly naturezaId: string
  /** Tipo de espaço do evento ('' = todos). */
  readonly tipoEspacoId: string
  /** true = só grande porte; null = todos. */
  readonly grandePorte: boolean | null
  readonly situacao: SituacaoKanban
}

export const FILTROS_KANBAN_VAZIOS: FiltrosKanban = {
  bairro: '',
  naturezaId: '',
  tipoEspacoId: '',
  grandePorte: null,
  situacao: 'EM_CONFLITO',
}

/** Card do kanban (RF-4.2): evento do grupo e o bloco em conflito destacado. */
export interface CardKanban {
  readonly evento: EventoConflitanteResumo
  /** Bloco de ocupação do evento dentro do grupo (data/horário destacados). */
  readonly bloco: IntervaloAbsoluto
}

/** Raia do kanban (RF-4.1): um grupo de conflito por local e janela. */
export interface RaiaKanban {
  /** Identificador estável: chave do local + início da janela. */
  readonly id: string
  readonly grupo: GrupoConflito
  /** Snapshot de UI (RF-4.4): resolvida nesta sessão, até a próxima recarga. */
  readonly resolvida: boolean
}

/** Raia pronta para a visão: colunas montadas e textos calculados. */
export interface RaiaVisao {
  readonly raia: RaiaKanban
  readonly textoJanela: string
  readonly colunas: Readonly<Record<ColunaKanban, readonly CardKanban[]>>
}

/** Contadores da barra de filtros (RF-4.6). */
export interface ContadoresKanban {
  critico: number
  atencao: number
  cotacao: number
  resolvidos: number
}
