import type { StatusEvento } from './evento'

/** Contrato do componente de tabela (seção 8.1) — configuração tipada. */

export type DirecaoOrdenacao = 'CRESCENTE' | 'DECRESCENTE' | 'NENHUMA'

export type TipoOrdenacao = 'TEXTO' | 'NUMERO' | 'DATA' | 'STATUS'

/**
 * Uma coluna da tabela. `formatar` e `valorOrdenacao` recebem a linha (não o
 * item puro) porque a exibição e a ordenação podem depender do contexto do
 * período (ex.: primeira data do evento dentro do mês, RF-2.1).
 */
export interface ColunaConfig<T> {
  readonly chave: string
  readonly rotulo: string
  readonly larguraMinima: number
  /** Primeira coluna fixa na rolagem horizontal (RT-6). */
  readonly fixa: boolean
  readonly ordenavel: boolean
  readonly tipoOrdenacao: TipoOrdenacao
  readonly formatar: (linha: LinhaTabela<T>) => string
  readonly valorOrdenacao: (linha: LinhaTabela<T>) => string | number | null
}

/** Indicadores da linha (RT-10): continuação entre períodos, várias datas no
 * mês e conflito de ocupação (RF-4.8, clicável — abre o kanban no grupo). */
export interface IndicadorLinha {
  readonly tipo:
    | 'INICIA_EM_OUTRO_MES'
    | 'N_DATAS'
    | 'CONTINUA_EM'
    | 'CONTINUACAO'
    | 'NAS_OBSERVACOES'
    | 'CONFLITO'
  readonly texto: string
}

/** Uma linha da tabela: o item + metadados calculados no contexto do período. */
export interface LinhaTabela<T> {
  readonly item: T
  readonly indicadores: readonly IndicadorLinha[]
  /** Primeira data do evento dentro do período em exibição (instante em dias). */
  readonly valorData: number | null
}

/** Filtros combináveis por E lógico (RT-4). */
export interface FiltrosEvento {
  readonly status: readonly StatusEvento[]
  readonly naturezaIds: readonly string[]
  readonly tipoEspacoIds: readonly string[]
  readonly grandePorte: boolean | null
}

export const FILTROS_VAZIOS: FiltrosEvento = {
  status: [],
  naturezaIds: [],
  tipoEspacoIds: [],
  grandePorte: null,
}

/** Estados da tabela (RT-5). */
export type EstadoTabela =
  | 'CARREGANDO'
  | 'PRONTO'
  | 'VAZIO_PERIODO'
  | 'VAZIO_BUSCA'
  | 'ERRO'
