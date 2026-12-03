import type { StatusEvento } from './evento'

/**
 * Tipos do dashboard (Feature 3+). O serviço `services/dashboard` recebe
 * exatamente este shape da RPC `dashboard_agregados` — nunca linhas de
 * eventos (RF-3.5).
 */

export interface ContagemStatus {
  readonly status: StatusEvento
  readonly total: number
}

export interface CartaoSemana {
  readonly inicio: string
  readonly fim: string
  readonly total: number
  readonly porStatus: readonly ContagemStatus[]
}

export interface CartaoMes {
  readonly ano: number
  readonly mes: number
  readonly total: number
  readonly porStatus: readonly ContagemStatus[]
}

/** Bairro do mapa coroplético (enriquecido no Marco 15 + Marco 19). */
export interface BairroMapa {
  readonly chave: string
  readonly nome: string
  readonly total: number
  readonly publicoTotal: number
  readonly grandePorte: number
  readonly pendentes: number
  readonly autorizados: number
  readonly topLocal: string | null
  /** Quantidade de eventos com interdição de via no bairro (Marco 19). */
  readonly interdicoes: number
}

export interface ResumoMapa {
  readonly porBairro: readonly BairroMapa[]
  readonly semBairro: number
  /** Chaves de local (local_chave) dos eventos com interdição de via no filtro atual (Marco 19). */
  readonly locaisInterditados: readonly string[]
}

/** KPIs executivos do período filtrado (Marco 15). */
export interface KpisExecutivos {
  readonly totalEventos: number
  readonly publicoTotal: number
  readonly publicoAutorizado: number
  readonly grandePorte: number
  readonly indeferidoIrregular: number
  readonly pendentesUrgentes7Dias: number
  readonly antecedenciaMediaDias: number
}

/** Tipo de espaço com agregação (Marco 15). */
export interface TipoEspacoAgregado {
  readonly nome: string
  readonly total: number
  readonly publicoTotal: number
}

/** Top 5 locais mais demandados (Marco 15). */
export interface TopLocal {
  readonly localChave: string
  readonly bairroNome: string | null
  readonly total: number
  readonly pendentes: number
  readonly autorizados: number
  readonly publicoTotal: number
}

export interface DashboardAgregados {
  readonly geradoEm: string
  readonly hoje: string
  readonly proximos7Dias: CartaoSemana
  readonly noMes: CartaoMes
  readonly mapa: ResumoMapa
  /** RF-3.6: bairros do catálogo sem polígono (relatório de conferência). */
  readonly catalogoSemPoligono: readonly string[]
  /** Novos campos do Marco 15 — Inteligência Operacional */
  readonly kpis: KpisExecutivos
  readonly tiposEspaco: readonly TipoEspacoAgregado[]
  readonly topLocais: readonly TopLocal[]
  readonly filtro: {
    readonly ano: number | null
    readonly mes: number | null
    readonly bairros: readonly string[]
    readonly status: string | null
    readonly natureza: string | null
    readonly apenasInterdicao: boolean
    readonly apenasGrandePorte: boolean
  }
}

export interface FiltrosDashboard {
  /** Ano do seletor; null = todos os anos. */
  readonly ano: number | null
  /** Mês do seletor; null = todos os meses do ano. */
  readonly mes: number | null
  /** Chaves (BAIRRO) dos bairros selecionados; vazio = todos. */
  readonly bairros: readonly string[]
  /** Status selecionado; '' = todos. */
  readonly status: StatusEvento | ''
  /** Id da natureza; '' = todas. */
  readonly naturezaId: string
  /** Filtro "Apenas interdição de via" (Marco 19). */
  readonly apenasInterdicao: boolean
  /** Filtro "Apenas grande porte" (Marco 23). */
  readonly apenasGrandePorte: boolean
}