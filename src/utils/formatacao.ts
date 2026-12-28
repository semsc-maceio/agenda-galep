import type { DataISO, HoraTexto, IntervaloHorario, Minutos } from '@/types/tempo'

/** Formatação pt-BR (datas dd/mm/aaaa, horas HH:MM) usada por toda a interface. */

const FUSO_MACEIO = 'America/Maceio'
const formatadorDataHora = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO_MACEIO,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** ISO timestamptz → 'DD/MM/AAAA HH:MM' em America/Maceio (vazio para entrada inválida). */
export function formatarDataHoraBR(iso: string): string {
  const instante = new Date(iso)
  if (Number.isNaN(instante.getTime())) return ''
  // Intl.DateTimeFormat insere vírgula após a data em pt-BR; o padrão da casa é sem vírgula.
  return formatadorDataHora.format(instante).replace(', ', ' ')
}

export const MESES_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const

export const DIAS_SEMANA_PT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const

/** 'AAAA-MM-DD' → 'DD/MM/AAAA'. */
export function formatarDataBR(data: DataISO): string {
  const [ano, mes, dia] = data.split('-')
  if (ano === undefined || mes === undefined || dia === undefined) return data
  return `${dia}/${mes}/${ano}`
}

/** 'DD/MM/AAAA' → 'AAAA-MM-DD' (já validado por `parseDataBR`). */
export function formatarDataISO(dia: number, mes: number, ano: number): DataISO {
  return `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

/** Minutos do dia → 'HH:MM'. */
export function formatarHora(minutos: Minutos): HoraTexto {
  const hora = Math.floor(minutos / 60) % 24
  const resto = minutos % 60
  return `${String(hora).padStart(2, '0')}:${String(resto).padStart(2, '0')}`
}

/** Intervalo → 'HH:MM ÀS HH:MM' (com o término exibido no dia a que pertence). */
export function formatarHorario(horario: IntervaloHorario): string {
  return `${formatarHora(horario.inicio)} ÀS ${formatarHora(horario.fim)}`
}

/**
 * Citação de processos na prévia de conflitos: ' (processo 31/2026)' ou
 * ' (processos 31/2026, 32/2026)'. Sem processo, devolve ''.
 */
export function citacaoProcessos(processos: readonly string[]): string {
  if (processos.length === 0) return ''
  const rotulo = processos.length === 1 ? 'processo' : 'processos'
  return ` (${rotulo} ${processos.join(', ')})`
}

/** Número do mês (1–12) → nome por extenso em pt-BR. */
export function nomeMes(mes: number): string {
  return MESES_PT[mes - 1] ?? ''
}

/** 'janeiro de 2027' (exibição de cabeçalho). */
export function formatarMesAno(mes: number, ano: number): string {
  return `${nomeMes(mes)} de ${ano}`
}

/** Valor monetário em reais: 1234.5 → 'R$ 1.234,50'. */
export function formatarMoeda(valor: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valor)
}

/** Valor monetário compacto para legendas de faixas: 12500 → 'R$ 12,5 mil'. */
export function formatarMoedaCompacta(valor: number): string {
  const absoluto = Math.abs(valor)
  if (absoluto >= 1_000_000) {
    return `R$ ${(valor / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  }
  if (absoluto >= 1000) {
    return `R$ ${(valor / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
  }
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 2,
  }).format(valor)
}

/** Inteiro/número em pt-BR: 1234 → '1.234'. */
export function formatarNumero(valor: number): string {
  return valor.toLocaleString('pt-BR')
}
