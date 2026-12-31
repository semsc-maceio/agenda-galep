import { supabase } from './supabase'
import { STATUSES_EVENTO } from '@/types/evento'
import type { StatusEvento } from '@/types/evento'
import type {
  BairroMapa,
  BairroTributarioMapa,
  CartaoMes,
  CartaoSemana,
  ComposicaoTaxa,
  ContagemDiaSemana,
  ContagemMes,
  ContagemNatureza,
  ContagemStatus,
  ContribuinteTributario,
  DashboardAgregados,
  DashboardTributario,
  FiltrosDashboard,
  KpisExecutivos,
  QualidadeDadosKpi,
  ResumoMapa,
  TipoEspacoAgregado,
  TipoTaxa,
  TopLocal,
  TopSolicitante,
} from '@/types/dashboard'
import { TIPOS_TAXA } from '@/utils/tributario'

/**
 * Dashboard (Feature 3+): tudo vem contado do servidor via RPC
 * `dashboard_agregados` — o navegador nunca recebe linhas de eventos (RF-3.5).
 * Este módulo apenas chama a RPC e normaliza o JSON para o shape tipado.
 */

function texto(valor: unknown, padrao = ''): string {
  if (valor === null || valor === undefined) return padrao
  return typeof valor === 'string' ? valor : padrao
}

function numero(valor: unknown, padrao = 0): number {
  const n = Number(valor)
  return Number.isFinite(n) ? n : padrao
}

function inteiro(valor: unknown, padrao = 0): number {
  return Math.trunc(numero(valor, padrao))
}

function statusValido(valor: unknown): valor is StatusEvento {
  return typeof valor === 'string' && (STATUSES_EVENTO as readonly string[]).includes(valor)
}

function converterPorStatus(valor: unknown): ContagemStatus[] {
  const lista = Array.isArray(valor) ? (valor as readonly unknown[]) : []
  const porStatus: ContagemStatus[] = []
  for (const item of lista) {
    const linha = item as Record<string, unknown> | null
    const status = linha?.status
    if (statusValido(status)) {
      porStatus.push({ status, total: inteiro(linha?.total) })
    }
  }
  return porStatus
}

function converterCartaoSemana(valor: unknown): CartaoSemana {
  const linha = (valor ?? {}) as Record<string, unknown>
  return {
    inicio: texto(linha.inicio),
    fim: texto(linha.fim),
    total: inteiro(linha.total),
    porStatus: converterPorStatus(linha.porStatus),
  }
}

function converterCartaoMes(valor: unknown): CartaoMes {
  const linha = (valor ?? {}) as Record<string, unknown>
  return {
    ano: inteiro(linha.ano),
    mes: inteiro(linha.mes),
    total: inteiro(linha.total),
    porStatus: converterPorStatus(linha.porStatus),
  }
}

function converterBairroMapa(valor: unknown): BairroMapa[] {
  const lista = Array.isArray(valor) ? (valor as readonly unknown[]) : []
  const bairros: BairroMapa[] = []
  for (const item of lista) {
    const linha = item as Record<string, unknown> | null
    const chave = texto(linha?.chave)
    if (chave.length === 0) continue
    bairros.push({
      chave,
      nome: texto(linha?.nome, chave),
      total: inteiro(linha?.total),
      publicoTotal: numero(linha?.publicoTotal),
      grandePorte: inteiro(linha?.grandePorte),
      pendentes: inteiro(linha?.pendentes),
      autorizados: inteiro(linha?.autorizados),
      topLocal: linha?.topLocal === null ? null : texto(linha?.topLocal, undefined),
      interdicoes: inteiro(linha?.interdicoes),
    })
  }
  return bairros
}

function converterMapa(valor: unknown): ResumoMapa {
  const linha = (valor ?? {}) as Record<string, unknown>
  const locais = Array.isArray(linha.locaisInterditados)
    ? (linha.locaisInterditados as readonly unknown[]).filter((n): n is string => typeof n === 'string')
    : []
  return {
    porBairro: converterBairroMapa(linha.porBairro),
    semBairro: inteiro(linha.semBairro),
    locaisInterditados: locais,
  }
}

function converterQualidadeDados(
  valor: unknown,
  semStatusInformadoFallback: number,
): QualidadeDadosKpi {
  const linha = (valor ?? {}) as Record<string, unknown>
  return {
    informada: inteiro(linha.informada),
    estimada: inteiro(linha.estimada),
    semInformacao: inteiro(linha.semInformacao),
    semStatusInformado:
      linha.semStatusInformado === undefined
        ? semStatusInformadoFallback
        : inteiro(linha.semStatusInformado),
  }
}

function converterKpis(valor: unknown): KpisExecutivos {
  const linha = (valor ?? {}) as Record<string, unknown>
  const semStatusInformado = inteiro(linha.semStatusInformado)
  return {
    totalEventos: inteiro(linha.totalEventos),
    publicoTotal: numero(linha.publicoTotal),
    publicoAutorizado: numero(linha.publicoAutorizado),
    grandePorte: inteiro(linha.grandePorte),
    indeferidoIrregular: inteiro(linha.indeferidoIrregular),
    pendentesUrgentes7Dias: inteiro(linha.pendentesUrgentes7Dias),
    antecedenciaMediaDias: numero(linha.antecedenciaMediaDias),
    autorizados: inteiro(linha.autorizados),
    semStatusInformado,
    taxaAutorizacao: numero(linha.taxaAutorizacao),
    publicoMediano: numero(linha.publicoMediano),
    publicoInformado: inteiro(linha.publicoInformado),
    antecedenciaMedianaDias: numero(linha.antecedenciaMedianaDias),
    pedidosComAntecedencia: inteiro(linha.pedidosComAntecedencia),
    pedidosMenos7Dias: inteiro(linha.pedidosMenos7Dias),
    percentualPedidosMenos7Dias: numero(linha.percentualPedidosMenos7Dias),
    pendentesTotal: inteiro(linha.pendentesTotal),
    pendentesVencidos: inteiro(linha.pendentesVencidos),
    irregulares: inteiro(linha.irregulares),
    percentualIrregulares: numero(linha.percentualIrregulares),
    indeferidos: inteiro(linha.indeferidos),
    percentualIndeferidos: numero(linha.percentualIndeferidos),
    grandePortePercentual: numero(linha.grandePortePercentual),
    fimDeSemana: inteiro(linha.fimDeSemana),
    percentualFimDeSemana: numero(linha.percentualFimDeSemana),
    qualidadeDados: converterQualidadeDados(linha.qualidadeDados, semStatusInformado),
  }
}

function converterTiposEspaco(valor: unknown): TipoEspacoAgregado[] {
  const lista = Array.isArray(valor) ? (valor as readonly unknown[]) : []
  const tipos: TipoEspacoAgregado[] = []
  for (const item of lista) {
    const linha = item as Record<string, unknown> | null
    const nome = texto(linha?.nome)
    if (nome.length === 0) continue
    tipos.push({
      nome,
      total: inteiro(linha?.total),
      publicoTotal: numero(linha?.publicoTotal),
    })
  }
  return tipos
}

function converterTopLocais(valor: unknown): TopLocal[] {
  const lista = Array.isArray(valor) ? (valor as readonly unknown[]) : []
  const locais: TopLocal[] = []
  for (const item of lista) {
    const linha = item as Record<string, unknown> | null
    const localChave = texto(linha?.localChave)
    if (localChave.length === 0) continue
    locais.push({
      localChave,
      bairroNome: linha?.bairroNome === null ? null : texto(linha?.bairroNome, undefined),
      total: inteiro(linha?.total),
      pendentes: inteiro(linha?.pendentes),
      autorizados: inteiro(linha?.autorizados),
      publicoTotal: numero(linha?.publicoTotal),
    })
  }
  return locais
}

function converterPorMes(valor: unknown): ContagemMes[] {
  const lista = Array.isArray(valor) ? (valor as readonly unknown[]) : []
  const porMes = new Map<number, number>()
  for (const item of lista) {
    const linha = item as Record<string, unknown> | null
    const mes = inteiro(linha?.mes)
    if (mes >= 1 && mes <= 12) porMes.set(mes, inteiro(linha?.total))
  }
  return Array.from({ length: 12 }, (_, indice) => {
    const mes = indice + 1
    return { mes, total: porMes.get(mes) ?? 0 }
  })
}

function converterPorDiaSemana(valor: unknown): ContagemDiaSemana[] {
  const lista = Array.isArray(valor) ? (valor as readonly unknown[]) : []
  const porDia = new Map<number, number>()
  for (const item of lista) {
    const linha = item as Record<string, unknown> | null
    const diaSemana = inteiro(linha?.diaSemana)
    if (diaSemana >= 1 && diaSemana <= 7) porDia.set(diaSemana, inteiro(linha?.total))
  }
  return Array.from({ length: 7 }, (_, indice) => {
    const diaSemana = indice + 1
    return { diaSemana, total: porDia.get(diaSemana) ?? 0 }
  })
}

function converterPorNatureza(valor: unknown): ContagemNatureza[] {
  const lista = Array.isArray(valor) ? (valor as readonly unknown[]) : []
  const naturezas: ContagemNatureza[] = []
  for (const item of lista) {
    const linha = item as Record<string, unknown> | null
    const nome = texto(linha?.nome)
    if (nome.length === 0) continue
    naturezas.push({ nome, total: inteiro(linha?.total) })
  }
  return naturezas
}

function converterTopSolicitantes(valor: unknown): TopSolicitante[] {
  const lista = Array.isArray(valor) ? (valor as readonly unknown[]) : []
  const solicitantes: TopSolicitante[] = []
  for (const item of lista) {
    const linha = item as Record<string, unknown> | null
    const responsavel = texto(linha?.responsavel)
    if (responsavel.length === 0) continue
    solicitantes.push({ responsavel, total: inteiro(linha?.total) })
  }
  return solicitantes
}

/** Converte o JSON da RPC para o shape tipado, ignorando campos inválidos. */
export function converterDashboard(data: unknown): DashboardAgregados {
  const linha = (data ?? {}) as Record<string, unknown>
  const catalogo = Array.isArray(linha.catalogoSemPoligono)
    ? (linha.catalogoSemPoligono as readonly unknown[]).filter((n): n is string => typeof n === 'string')
    : []
  const filtroObj = linha.filtro && typeof linha.filtro === 'object' ? (linha.filtro as Record<string, unknown>) : null
  return {
    geradoEm: texto(linha.geradoEm),
    hoje: texto(linha.hoje),
    proximos7Dias: converterCartaoSemana(linha.proximos7Dias),
    noMes: converterCartaoMes(linha.noMes),
    mapa: converterMapa(linha.mapa),
    catalogoSemPoligono: catalogo,
    // Novos campos Marco 15
    kpis: converterKpis(linha.kpis),
    tiposEspaco: converterTiposEspaco(linha.tiposEspaco),
    topLocais: converterTopLocais(linha.topLocais),
    porMes: converterPorMes(linha.porMes),
    porDiaSemana: converterPorDiaSemana(linha.porDiaSemana),
    porNatureza: converterPorNatureza(linha.porNatureza),
    topSolicitantes: converterTopSolicitantes(linha.topSolicitantes),
    filtro: {
      ano: filtroObj?.ano as number | null ?? null,
      mes: filtroObj?.mes as number | null ?? null,
      bairros: Array.isArray(filtroObj?.bairros)
        ? (filtroObj.bairros as readonly unknown[]).filter((n): n is string => typeof n === 'string')
        : [],
      status: filtroObj ? texto(filtroObj.status, undefined) : null,
      natureza: filtroObj ? texto(filtroObj.natureza, undefined) : null,
      apenasInterdicao: filtroObj ? (filtroObj.apenasInterdicao === true) : false,
      apenasGrandePorte: filtroObj ? (filtroObj.apenasGrandePorte === true) : false,
    },
  }
}

function parametrosRpcDashboard(filtros: FiltrosDashboard): Record<string, unknown> {
  return {
    p_ano: filtros.ano,
    p_mes: filtros.mes,
    p_data_inicio: filtros.dataInicio,
    p_data_fim: filtros.dataFim,
    p_bairros: filtros.bairros.length > 0 ? [...filtros.bairros] : null,
    p_status: filtros.status === '' ? null : filtros.status,
    p_natureza: filtros.naturezaId === '' ? null : filtros.naturezaId,
    p_apenas_interdicao: filtros.apenasInterdicao === true,
    p_apenas_grande_porte: filtros.apenasGrandePorte === true,
  }
}

function tipoTaxaValido(valor: unknown): valor is TipoTaxa {
  return typeof valor === 'string' && (TIPOS_TAXA as readonly string[]).includes(valor)
}

function converterFiltroDashboard(valor: unknown): DashboardAgregados['filtro'] {
  const filtroObj = valor && typeof valor === 'object' ? (valor as Record<string, unknown>) : null
  return {
    ano: (filtroObj?.ano as number | null | undefined) ?? null,
    mes: (filtroObj?.mes as number | null | undefined) ?? null,
    bairros: Array.isArray(filtroObj?.bairros)
      ? (filtroObj.bairros as readonly unknown[]).filter((n): n is string => typeof n === 'string')
      : [],
    status: filtroObj ? texto(filtroObj.status, undefined) : null,
    natureza: filtroObj ? texto(filtroObj.natureza, undefined) : null,
    apenasInterdicao: filtroObj ? (filtroObj.apenasInterdicao === true) : false,
    apenasGrandePorte: filtroObj ? (filtroObj.apenasGrandePorte === true) : false,
  }
}

function converterPorTipoTributario(valor: unknown): ComposicaoTaxa[] {
  const lista = Array.isArray(valor) ? (valor as readonly unknown[]) : []
  const mapa = new Map<TipoTaxa, ComposicaoTaxa>()
  for (const item of lista) {
    const linha = item as Record<string, unknown> | null
    const tipo = linha?.tipo
    if (!tipoTaxaValido(tipo)) continue
    mapa.set(tipo, {
      tipo,
      quantidade: inteiro(linha?.quantidade),
      valor: numero(linha?.valor),
    })
  }
  // Garante as três chaves (inclusive zero) na ordem canônica.
  return TIPOS_TAXA.map((tipo) => mapa.get(tipo) ?? { tipo, quantidade: 0, valor: 0 })
}

function converterContribuintes(valor: unknown): ContribuinteTributario[] {
  const lista = Array.isArray(valor) ? (valor as readonly unknown[]) : []
  const contribuintes: ContribuinteTributario[] = []
  for (const item of lista) {
    const linha = item as Record<string, unknown> | null
    const responsavel = texto(linha?.responsavel)
    if (responsavel.length === 0) continue
    const taxasBrutas = Array.isArray(linha?.taxas) ? (linha.taxas as readonly unknown[]) : []
    const taxas = taxasBrutas.filter(tipoTaxaValido)
    const valorBruto = linha?.valor
    contribuintes.push({
      responsavel,
      eventos: inteiro(linha?.eventos),
      taxas,
      valor: valorBruto === null || valorBruto === undefined ? null : numero(valorBruto),
    })
  }
  return contribuintes
}

function converterBairrosTributarios(valor: unknown): BairroTributarioMapa[] {
  const lista = Array.isArray(valor) ? (valor as readonly unknown[]) : []
  const bairros: BairroTributarioMapa[] = []
  for (const item of lista) {
    const linha = item as Record<string, unknown> | null
    const chave = texto(linha?.chave)
    if (chave.length === 0) continue
    bairros.push({
      chave,
      nome: texto(linha?.nome, chave),
      eventosTributados: inteiro(linha?.eventosTributados),
      valor: numero(linha?.valor),
    })
  }
  return bairros
}

/** Converte o JSON da RPC tributária para o shape tipado. */
export function converterDashboardTributario(data: unknown): DashboardTributario {
  const linha = (data ?? {}) as Record<string, unknown>
  return {
    geradoEm: texto(linha.geradoEm),
    totalEventos: inteiro(linha.totalEventos),
    eventosTributados: inteiro(linha.eventosTributados),
    arrecadacaoTotal: numero(linha.arrecadacaoTotal),
    eventosComValor: inteiro(linha.eventosComValor),
    eventosPendentes: inteiro(linha.eventosPendentes),
    taxasLancadas: inteiro(linha.taxasLancadas),
    taxasPendentes: inteiro(linha.taxasPendentes),
    eventosComMultiplasTaxas: inteiro(linha.eventosComMultiplasTaxas),
    arrecadacaoMedia: numero(linha.arrecadacaoMedia),
    porTipo: converterPorTipoTributario(linha.porTipo),
    topContribuintes: converterContribuintes(linha.topContribuintes),
    bairros: converterBairrosTributarios(linha.bairros),
    semBairro: inteiro(linha.semBairro),
    filtro: converterFiltroDashboard(linha.filtro),
  }
}

/** Chama a RPC `dashboard_agregados` com os filtros (RF-3.4/RF-3.5 + Marco 23). */
export async function carregarDashboard(filtros: FiltrosDashboard): Promise<DashboardAgregados> {
  const { data, error } = await supabase.rpc('dashboard_agregados', parametrosRpcDashboard(filtros))
  if (error !== null) throw new Error(`Falha ao carregar o dashboard: ${error.message}`)
  return converterDashboard(data)
}

/** Chama a RPC agregada do modo Inteligência Tributária com os mesmos filtros globais. */
export async function carregarDashboardTributario(filtros: FiltrosDashboard): Promise<DashboardTributario> {
  const { data, error } = await supabase.rpc('dashboard_tributario', parametrosRpcDashboard(filtros))
  if (error !== null) throw new Error(`Falha ao carregar o dashboard tributário: ${error.message}`)
  return converterDashboardTributario(data)
}