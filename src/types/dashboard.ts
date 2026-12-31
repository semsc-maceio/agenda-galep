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

/** Distribuição de registros pela origem/qualidade da natureza. */
export interface QualidadeDadosKpi {
  /** Registros com natureza classificada. */
  readonly informada: number
  /** Registros cuja natureza foi estimada (mantido para compatibilidade com o relatório). */
  readonly estimada: number
  /** Registros sem natureza informada. */
  readonly semInformacao: number
  /** Registros sem status informado. */
  readonly semStatusInformado: number
}

/** KPIs executivos do período filtrado (Marco 15 + Relatório Anual). */
export interface KpisExecutivos {
  readonly totalEventos: number
  readonly publicoTotal: number
  readonly publicoAutorizado: number
  readonly grandePorte: number
  readonly indeferidoIrregular: number
  readonly pendentesUrgentes7Dias: number
  readonly antecedenciaMediaDias: number
  /** Situação dos processos. */
  readonly autorizados: number
  readonly semStatusInformado: number
  /** Percentual de autorizados sobre o total (0–100). */
  readonly taxaAutorizacao: number
  /** Mediana do público estimado entre os registros com público informado. */
  readonly publicoMediano: number
  /** Quantidade de eventos com público estimado informado. */
  readonly publicoInformado: number
  /** Mediana de (primeira data – solicitação) em dias. */
  readonly antecedenciaMedianaDias: number
  /** Pedidos com solicitação e primeira data preenchidas (base dos percentuais). */
  readonly pedidosComAntecedencia: number
  readonly pedidosMenos7Dias: number
  /** Percentual de pedidos com menos de 7 dias de antecedência (0–100). */
  readonly percentualPedidosMenos7Dias: number
  /** Pontos de atenção. */
  readonly pendentesTotal: number
  readonly pendentesVencidos: number
  readonly irregulares: number
  readonly percentualIrregulares: number
  readonly indeferidos: number
  readonly percentualIndeferidos: number
  /** Perfil dos eventos. */
  readonly grandePortePercentual: number
  readonly fimDeSemana: number
  readonly percentualFimDeSemana: number
  readonly qualidadeDados: QualidadeDadosKpi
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

/** Contagem de eventos em um mês do ano (1 = janeiro … 12 = dezembro). */
export interface ContagemMes {
  readonly mes: number
  readonly total: number
}

/** Contagem de eventos por dia da semana (1 = segunda … 7 = domingo). */
export interface ContagemDiaSemana {
  readonly diaSemana: number
  readonly total: number
}

/** Contagem de eventos por natureza (nome já agrupado, inclusive "Não classificado"). */
export interface ContagemNatureza {
  readonly nome: string
  readonly total: number
}

/** Solicitante/responsável ranqueado por quantidade de eventos. */
export interface TopSolicitante {
  readonly responsavel: string
  readonly total: number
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
  /** Quebras do Relatório Anual de Eventos (sempre respondem aos filtros globais). */
  readonly porMes: readonly ContagemMes[]
  readonly porDiaSemana: readonly ContagemDiaSemana[]
  readonly porNatureza: readonly ContagemNatureza[]
  readonly topSolicitantes: readonly TopSolicitante[]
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

/* ---------------------------------------------------------------------------
 * Inteligência Tributária
 * ------------------------------------------------------------------------- */

/** Modos de visualização do Dashboard. */
export type ModoDashboard = 'eventos' | 'tributario'

export type TipoTaxa = 'SOLO' | 'ISS' | 'PUBLICIDADE'

/** Chaves exibidas na linha compacta de medianas por tipo. */
export type TipoTaxaMediana = TipoTaxa | 'CAPELINHA' | 'COMERCIO_AMBULANTE'

/** Agregação por tipo de taxa (quantidade de eventos distintos e valor somado). */
export interface ComposicaoTaxa {
  readonly tipo: TipoTaxa
  readonly quantidade: number
  readonly valor: number
}

/** Requerente/responsável com o total consolidado das taxas (null = em processamento). */
export interface ContribuinteTributario {
  readonly responsavel: string
  readonly eventos: number
  readonly taxas: readonly TipoTaxa[]
  readonly valor: number | null
}

/** Bairro do mapa tributário (município inteiro, sem recorte fixo). */
export interface BairroTributarioMapa {
  readonly chave: string
  readonly nome: string
  readonly eventosTributados: number
  readonly valor: number
  /** Participação do bairro sobre a arrecadação total (0–100). */
  readonly pct: number
}

/** Mediana de valor por tipo de taxa; null quando não há valor lançado. */
export type MedianaPorTipo = Readonly<Record<TipoTaxaMediana, number | null>>

export interface ReceitaPorPessoaNatureza {
  readonly nome: string
  readonly valor: number
  readonly publico: number
  readonly receitaPorPessoa: number | null
}

export interface AlertaSemTaxaLancada {
  readonly total: number
  readonly pct: number
  readonly grandePorteQtd: number
}

export interface AlertaIndicioTaxaNaoCobrada {
  readonly total: number
  readonly interdicaoAtivaQtd: number
}

export interface SazonalidadeTributariaItem {
  readonly mes: number
  readonly valor: number
}

export interface ArrecadacaoPorNaturezaItem {
  readonly nome: string
  readonly valor: number
  readonly pct: number
  readonly eventosTributados: number
  readonly ticketMedio: number | null
}

export interface ArrecadacaoPorTipoEspacoItem {
  readonly nome: string
  readonly valor: number
  readonly pct: number
  readonly totalEventos: number
}

export interface FiltroDashboardAplicado {
  readonly ano: number | null
  readonly mes: number | null
  readonly bairros: readonly string[]
  readonly status: string | null
  readonly natureza: string | null
  readonly apenasInterdicao: boolean
  readonly apenasGrandePorte: boolean
}

/** Agregados da RPC `dashboard_tributario` — somente números, nunca linhas de eventos. */
export interface DashboardTributario {
  readonly geradoEm: string
  readonly totalEventos: number
  readonly eventosTributados: number
  readonly arrecadacaoTotal: number
  readonly eventosComValor: number
  readonly eventosPendentes: number
  readonly taxasLancadas: number
  readonly taxasPendentes: number
  readonly eventosComMultiplasTaxas: number
  readonly arrecadacaoMedia: number
  readonly arrecadacaoMediana: number
  readonly medianaPorTipo: MedianaPorTipo
  readonly receitaPorPessoa: number | null
  readonly publicoEstimadoTotal: number
  readonly receitaPorPessoaPorNatureza: readonly ReceitaPorPessoaNatureza[]
  readonly concentracaoTop1BairroNome: string
  readonly concentracaoTop1BairroValor: number
  readonly concentracaoTop1BairroPct: number
  readonly concentracaoTop5BairrosValor: number
  readonly concentracaoTop5BairrosPct: number
  readonly concentracaoTop10ContribuintesValor: number
  readonly concentracaoTop10ContribuintesPct: number
  readonly concentracaoTop10IncluiNaoInformado: boolean
  readonly semTaxaLancada: AlertaSemTaxaLancada
  readonly indicioTaxaNaoCobrada: AlertaIndicioTaxaNaoCobrada
  readonly sazonalidadeTributaria: readonly SazonalidadeTributariaItem[]
  readonly arrecadacaoPorNatureza: readonly ArrecadacaoPorNaturezaItem[]
  readonly arrecadacaoPorTipoEspaco: readonly ArrecadacaoPorTipoEspacoItem[]
  readonly porTipo: readonly ComposicaoTaxa[]
  readonly topContribuintes: readonly ContribuinteTributario[]
  readonly bairros: readonly BairroTributarioMapa[]
  readonly semBairro: number
  readonly filtro: FiltroDashboardAplicado
}

export interface FiltrosDashboard {
  /** Ano do seletor; null = todos os anos. */
  readonly ano: number | null
  /** Mês do seletor; null = todos os meses do ano. */
  readonly mes: number | null
  /** Data inicial do período customizado; null = usar ano/mês. */
  readonly dataInicio: string | null
  /** Data final inclusiva do período customizado; null = usar ano/mês. */
  readonly dataFim: string | null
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