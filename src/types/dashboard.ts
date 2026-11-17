import type { StatusEvento } from './evento'

/**
 * Tipos do dashboard (Feature 3). O serviço `services/dashboard` recebe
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

export interface ContagemBairro {
  readonly chave: string
  readonly nome: string
  readonly total: number
}

export interface ResumoMapa {
  /** Ano do seletor; null = todos os anos. */
  readonly ano: number | null
  /** Mês do seletor (1-12); null = todos os meses do ano. */
  readonly mes: number | null
  readonly total: number
  readonly porBairro: readonly ContagemBairro[]
  /** Eventos com bairro não reconhecido (RF-3.2). */
  readonly semBairro: number
}

export interface DashboardAgregados {
  readonly geradoEm: string
  readonly hoje: string
  readonly proximos7Dias: CartaoSemana
  readonly noMes: CartaoMes
  readonly mapa: ResumoMapa
  /** RF-3.6: bairros do catálogo sem polígono (relatório de conferência). */
  readonly catalogoSemPoligono: readonly string[]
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
}
