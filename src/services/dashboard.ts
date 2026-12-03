import { supabase } from './supabase'
import { STATUSES_EVENTO } from '@/types/evento'
import type { StatusEvento } from '@/types/evento'
import type {
  CartaoMes,
  CartaoSemana,
  ContagemStatus,
  DashboardAgregados,
  FiltrosDashboard,
  ResumoMapa,
  BairroMapa,
  KpisExecutivos,
  TipoEspacoAgregado,
  TopLocal,
} from '@/types/dashboard'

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

function converterKpis(valor: unknown): KpisExecutivos {
  const linha = (valor ?? {}) as Record<string, unknown>
  return {
    totalEventos: inteiro(linha.totalEventos),
    publicoTotal: numero(linha.publicoTotal),
    publicoAutorizado: numero(linha.publicoAutorizado),
    grandePorte: inteiro(linha.grandePorte),
    indeferidoIrregular: inteiro(linha.indeferidoIrregular),
    pendentesUrgentes7Dias: inteiro(linha.pendentesUrgentes7Dias),
    antecedenciaMediaDias: numero(linha.antecedenciaMediaDias),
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

/** Chama a RPC `dashboard_agregados` com os filtros (RF-3.4/RF-3.5 + Marco 23). */
export async function carregarDashboard(filtros: FiltrosDashboard): Promise<DashboardAgregados> {
  const { data, error } = await supabase.rpc('dashboard_agregados', {
    p_ano: filtros.ano,
    p_mes: filtros.mes,
    p_bairros: filtros.bairros.length > 0 ? [...filtros.bairros] : null,
    p_status: filtros.status === '' ? null : filtros.status,
    p_natureza: filtros.naturezaId === '' ? null : filtros.naturezaId,
    p_apenas_interdicao: filtros.apenasInterdicao === true,
    p_apenas_grande_porte: filtros.apenasGrandePorte === true,
  })
  if (error !== null) throw new Error(`Falha ao carregar o dashboard: ${error.message}`)
  return converterDashboard(data)
}