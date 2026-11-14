import type { DataISO, HoraTexto, IntervaloHorario, Minutos } from '@/types/tempo'

/** Formatação pt-BR (datas dd/mm/aaaa, horas HH:MM) usada por toda a interface. */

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

/** Número do mês (1–12) → nome por extenso em pt-BR. */
export function nomeMes(mes: number): string {
  return MESES_PT[mes - 1] ?? ''
}

/** 'janeiro de 2027' (exibição de cabeçalho). */
export function formatarMesAno(mes: number, ano: number): string {
  return `${nomeMes(mes)} de ${ano}`
}
