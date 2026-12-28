import type { StatusEvento } from './evento'
import type { DataISO } from './tempo'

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
  readonly interdicaoVia: boolean | null
  readonly bairroIds: readonly string[]
}

export const FILTROS_VAZIOS: FiltrosEvento = {
  status: [],
  naturezaIds: [],
  tipoEspacoIds: [],
  grandePorte: null,
  interdicaoVia: null,
  bairroIds: [],
}

/**
 * Filtro progressivo do rascunho da tabela (RF-2.3): enquanto o usuário
 * preenche a linha, a tabela estreita para o que vale conferir. `PERIODO`
 * segura só as datas do rascunho; `LOCAL`, quando a prévia de conflitos
 * responde, estreita para os eventos apontados (igual ou parecido).
 */
export type FaseFiltroRascunho = 'NENHUMA' | 'PERIODO' | 'LOCAL'

export interface FiltroRascunho {
  readonly fase: FaseFiltroRascunho
  /** Ids achados pela prévia; null enquanto só o período está preenchido. */
  readonly ids: ReadonlySet<string> | null
  /** Primeira e última data do rascunho, inclusive (YYYY-MM-DD). */
  readonly de: DataISO | null
  readonly ate: DataISO | null
}

export const FILTRO_RASCUNHO_VAZIO: FiltroRascunho = {
  fase: 'NENHUMA',
  ids: null,
  de: null,
  ate: null,
}

/** Estados da tabela (RT-5). */
export type EstadoTabela =
  | 'CARREGANDO'
  | 'PRONTO'
  | 'VAZIO_PERIODO'
  | 'VAZIO_TODOS'
  | 'VAZIO_BUSCA'
  | 'VAZIO_RASCUNHO'
  | 'ERRO'
