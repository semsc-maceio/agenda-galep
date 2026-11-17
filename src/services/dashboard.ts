import { supabase } from './supabase'
import { STATUSES_EVENTO } from '@/types/evento'
import type { StatusEvento } from '@/types/evento'
import type {
  CartaoMes,
  CartaoSemana,
  ContagemBairro,
  ContagemStatus,
  DashboardAgregados,
  FiltrosDashboard,
  ResumoMapa,
} from '@/types/dashboard'

/**
 * Dashboard (Feature 3): tudo vem contado do servidor via RPC
 * `dashboard_agregados` — o navegador nunca recebe linhas de eventos (RF-3.5).
 * Este módulo apenas chama a RPC e normaliza o JSON para o shape tipado.
 */

function texto(valor: unknown, padrao = ''): string {
  return typeof valor === 'string' ? valor : padrao
}

function inteiro(valor: unknown, padrao = 0): number {
  const n = Number(valor)
  return Number.isFinite(n) ? Math.trunc(n) : padrao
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

function converterPorBairro(valor: unknown): ContagemBairro[] {
  const lista = Array.isArray(valor) ? (valor as readonly unknown[]) : []
  const contagens: ContagemBairro[] = []
  for (const item of lista) {
    const linha = item as Record<string, unknown> | null
    const chave = texto(linha?.chave)
    if (chave.length === 0) continue
    contagens.push({ chave, nome: texto(linha?.nome, chave), total: inteiro(linha?.total) })
  }
  return contagens
}

function converterMapa(valor: unknown): ResumoMapa {
  const linha = (valor ?? {}) as Record<string, unknown>
  const ano = linha.ano === null || linha.ano === undefined ? null : inteiro(linha.ano, 0) || null
  const mes = linha.mes === null || linha.mes === undefined ? null : inteiro(linha.mes, 0) || null
  return {
    ano,
    mes,
    total: inteiro(linha.total),
    porBairro: converterPorBairro(linha.porBairro),
    semBairro: inteiro(linha.semBairro),
  }
}

/** Converte o JSON da RPC para o shape tipado, ignorando campos inválidos. */
export function converterDashboard(data: unknown): DashboardAgregados {
  const linha = (data ?? {}) as Record<string, unknown>
  const catalogo = Array.isArray(linha.catalogoSemPoligono)
    ? (linha.catalogoSemPoligono as readonly unknown[]).filter((n): n is string => typeof n === 'string')
    : []
  return {
    geradoEm: texto(linha.geradoEm),
    hoje: texto(linha.hoje),
    proximos7Dias: converterCartaoSemana(linha.proximos7Dias),
    noMes: converterCartaoMes(linha.noMes),
    mapa: converterMapa(linha.mapa),
    catalogoSemPoligono: catalogo,
  }
}

/** Chama a RPC `dashboard_agregados` com os filtros (RF-3.4/RF-3.5). */
export async function carregarDashboard(filtros: FiltrosDashboard): Promise<DashboardAgregados> {
  const { data, error } = await supabase.rpc('dashboard_agregados', {
    p_ano: filtros.ano,
    p_mes: filtros.mes,
    p_bairros: filtros.bairros.length > 0 ? [...filtros.bairros] : null,
    p_status: filtros.status === '' ? null : filtros.status,
    p_natureza: filtros.naturezaId === '' ? null : filtros.naturezaId,
  })
  if (error !== null) throw new Error(`Falha ao carregar o dashboard: ${error.message}`)
  return converterDashboard(data)
}
