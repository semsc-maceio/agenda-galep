/**
 * Impedimentos (Marco 8): funções puras de validação, formatação e tradução
 * de erros. O banco é a fonte da verdade (trigger `recalcular_impedimento`
 * deriva o local_chave e `verificar_impedimento` bloqueia a gravação); o
 * front apenas valida a entrada e traduz mensagens.
 */

import { paraCaixaAlta, semAcentos } from './normalizacao'
import { formatarDataHoraBR } from './formatacao'

export interface EntradaImpedimento {
  readonly endereco: string
  readonly motivo: string
  /** Valor do input datetime-local (ex.: "2026-11-18T08:00"). */
  readonly inicio: string
  readonly fim: string
}

/** Converte o valor do input datetime-local (horário de Brasília) em ISO; inválido → null. */
export function paraISODoDatetimeLocal(valor: string): string | null {
  if (valor.trim().length === 0) return null
  const instante = new Date(valor)
  return Number.isNaN(instante.getTime()) ? null : instante.toISOString()
}

/** Lista de erros da entrada; vazio quando válida. */
export function validarImpedimento(entrada: EntradaImpedimento): readonly string[] {
  const erros: string[] = []
  if (paraCaixaAlta(entrada.endereco).length === 0) {
    erros.push('Informe o endereço do local impedido.')
  }
  if (paraCaixaAlta(entrada.motivo).length === 0) {
    erros.push('Informe o motivo do impedimento (ex.: OBRA, DETERMINAÇÃO SUPERIOR).')
  }
  const inicio = paraISODoDatetimeLocal(entrada.inicio)
  const fim = paraISODoDatetimeLocal(entrada.fim)
  if (inicio === null) erros.push('Informe a data e hora de início.')
  if (fim === null) erros.push('Informe a data e hora de fim.')
  if (inicio !== null && fim !== null && !(new Date(fim).getTime() > new Date(inicio).getTime())) {
    erros.push('A data de fim deve ser posterior à data de início.')
  }
  return erros
}

const FUSO = 'America/Maceio'

/** "18/11/2026 08:00 — 18/11/2026 18:00" em America/Maceio. */
export function formatarPeriodoImpedimento(inicioISO: string, fimISO: string): string {
  const inicio = formatarDataHoraBR(inicioISO)
  const fim = formatarDataHoraBR(fimISO)
  return inicio.length === 0 || fim.length === 0 ? '' : `${inicio} — ${fim}`
}

/** Valor para input datetime-local a partir de ISO (exibição/edição). */
export function paraDatetimeLocal(iso: string): string {
  const instante = new Date(iso)
  if (Number.isNaN(instante.getTime())) return ''
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(instante)
  const mapa = Object.fromEntries(partes.map((p) => [p.type, p.value]))
  return `${mapa['year']}-${mapa['month']}-${mapa['day']}T${mapa['hour']}:${mapa['minute']}`
}

/**
 * Converte a exceção `IMPEDIMENTO|motivo|início|fim` do banco em mensagem
 * amigável; devolve null quando a mensagem não é de impedimento.
 */
export function traduzirErroImpedimento(mensagem: string): string | null {
  if (!mensagem.startsWith('IMPEDIMENTO|')) return null
  const partes = mensagem.split('|')
  const fim = partes[partes.length - 1]?.trim() ?? ''
  const inicio = partes[partes.length - 2]?.trim() ?? ''
  const motivo = partes.slice(1, Math.max(1, partes.length - 2)).join('|').trim()
  const detalhe = motivo.length > 0 ? motivo : 'Impedimento cadastrado'
  return `Não foi possível gravar: o local está impedido — ${detalhe} (de ${inicio} a ${fim}).`
}

/** Mensagem da prévia: o impedimento é detectado antes de tentar salvar. */
export function mensagemImpedimentoPrevisto(
  motivo: string,
  inicioISO: string,
  fimISO: string,
): string {
  const detalhe = motivo.trim().length > 0 ? motivo.trim() : 'Impedimento cadastrado'
  const inicio = formatarDataHoraBR(inicioISO) || inicioISO
  const fim = formatarDataHoraBR(fimISO) || fimISO
  return (
    `Local bloqueado por impedimento ativo — ${detalhe} (de ${inicio} a ${fim}). ` +
    'O evento não poderá ser salvo enquanto o bloqueio existir.'
  )
}

/** Erro tipado lançado quando o banco rejeita a gravação por impedimento ativo. */
export class ErroImpedimento extends Error {
  readonly motivo: string
  readonly inicio: string
  readonly fim: string

  constructor(mensagem: string) {
    super(traduzirErroImpedimento(mensagem) ?? mensagem)
    this.name = 'ErroImpedimento'
    const partes = mensagem.split('|')
    this.motivo = partes.slice(1, Math.max(1, partes.length - 2)).join('|').trim()
    this.inicio = partes[partes.length - 2]?.trim() ?? ''
    this.fim = partes[partes.length - 1]?.trim() ?? ''
  }
}

/** Extrai os dados de impedimento de uma mensagem de erro do banco, se houver. */
export function extrairImpedimento(mensagem: string): ErroImpedimento | null {
  if (!mensagem.startsWith('IMPEDIMENTO|')) return null
  return new ErroImpedimento(mensagem)
}

/** Normaliza uma lista (apelidos, palavras-chave): caixa alta, sem vazios, sem duplicadas, ordem estável. */
export function normalizarListaAdmin(itens: readonly string[]): string[] {
  const vistos = new Set<string>()
  const resultado: string[] = []
  for (const item of itens) {
    const limpo = paraCaixaAlta(item)
    if (limpo.length === 0) continue
    const chave = semAcentos(limpo)
    if (vistos.has(chave)) continue
    vistos.add(chave)
    resultado.push(limpo)
  }
  return resultado
}
