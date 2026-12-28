import type { BlocoDatas, ExcecaoHorario, MomentoParseado, Ocorrencia } from '@/types/evento'
import type {
  DataISO,
  HoraTexto,
  Instante,
  IntervaloHorario,
  Minutos,
  MinutosEstendidos,
} from '@/types/tempo'
import { formatarDataBR, formatarDataISO, formatarHora } from './formatacao'
import { chaveComparacao } from './normalizacao'

/**
 * Conversão de datas e horários da especificação (seções 6.4, 6.6 e 6.7).
 * Todas as funções são puras e o banco é a fonte da verdade; a interface usa
 * estes conversores para exibição, validação em linha e prévia de conflitos.
 */

const MS_POR_DIA = 86_400_000
const MINUTOS_POR_DIA = 1440

// ---------------------------------------------------------------------------
// Datas isoladas
// ---------------------------------------------------------------------------

const DATA_BR = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/u

/** '19/01/2027' ou '1/1/2027' → '2027-01-19'. Ano com dois dígitos é rejeitado. */
export function parseDataBR(texto: string): DataISO | null {
  const t = texto.trim()
  const m = DATA_BR.exec(t)
  if (m === null) return null
  const dia = Number(m[1])
  const mes = Number(m[2])
  const ano = Number(m[3])
  if (mes < 1 || mes > 12) return null
  if (dia < 1 || dia > diasNoMes(mes, ano)) return null
  return formatarDataISO(dia, mes, ano)
}

function diasNoMes(mes: number, ano: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate()
}

function eBissexto(ano: number): boolean {
  return (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0
}

/** Minutos do dia 'HH:MM' → 0–1439. */
export function parseHora(texto: string): Minutos | null {
  const m = /^(\d{1,2}):(\d{2})$/u.exec(texto.trim())
  if (m === null) return null
  const hora = Number(m[1])
  const minuto = Number(m[2])
  if (hora > 23 || minuto > 59) return null
  return hora * 60 + minuto
}

const HORARIO_AS = /\s+AS\s+/u

/**
 * 'HH:MM ÀS HH:MM' → intervalo. Término anterior ao início indica o dia
 * seguinte; término igual ao início é inválido.
 */
export function parseHorario(texto: string): IntervaloHorario | null {
  const normalizado = chaveComparacao(texto)
  const partes = normalizado.split(HORARIO_AS)
  if (partes.length !== 2) return null
  const inicio = parseHora(partes[0] ?? '')
  const fimBruto = parseHora(partes[1] ?? '')
  if (inicio === null || fimBruto === null) return null
  if (fimBruto === inicio) return null
  const fim: MinutosEstendidos = fimBruto < inicio ? fimBruto + MINUTOS_POR_DIA : fimBruto
  return { inicio, fim }
}

// ---------------------------------------------------------------------------
// Campo "Datas" (seção 6.7): uma data, lista, intervalo ou combinação
// ---------------------------------------------------------------------------

export interface ResultadoParseDatas {
  readonly blocos: readonly BlocoDatas[]
  readonly avisos: readonly string[]
  readonly erros: readonly string[]
}

const SEPARADORES_LISTA = /[,;]|\s+E\s+/u
const MARCADOR_INTERVALO = /\s+A\s+/u

/**
 * Lê o texto do campo Datas e devolve os blocos (data isolada ou intervalo).
 * Erros: data inválida, intervalo com fim antes do início, mais de 366 dias.
 * Aviso: data repetida é ignorada.
 */
export function parseDatas(texto: string): ResultadoParseDatas {
  const avisos: string[] = []
  const erros: string[] = []
  const blocos: BlocoDatas[] = []
  const datasVistas = new Set<DataISO>()

  const normalizado = chaveComparacao(texto)
  if (normalizado.length === 0) {
    return { blocos, avisos, erros: ['Informe ao menos uma data.'] }
  }

  for (const parte of normalizado.split(SEPARADORES_LISTA)) {
    const trecho = parte.trim()
    if (trecho.length === 0) continue

    const intervalo = trecho.split(MARCADOR_INTERVALO)
    if (intervalo.length === 2) {
      const inicioISO = parseDataBR(intervalo[0] ?? '')
      const fimISO = parseDataBR(intervalo[1] ?? '')
      if (inicioISO === null || fimISO === null) {
        erros.push(`Data inválida no intervalo: "${trecho}".`)
        continue
      }
      if (fimISO < inicioISO) {
        erros.push(`A data final é anterior à inicial: "${trecho}".`)
        continue
      }
      if (diferencaDias(inicioISO, fimISO) + 1 > 366) {
        erros.push(`Intervalo maior que 366 dias: "${trecho}".`)
        continue
      }
      blocos.push({ tipo: 'INTERVALO', inicio: inicioISO, fim: fimISO })
      continue
    }

    const dataISO = parseDataBR(trecho)
    if (dataISO === null) {
      erros.push(`Data inválida: "${trecho}".`)
      continue
    }
    if (datasVistas.has(dataISO)) {
      avisos.push(`Data repetida ignorada: ${formatarDataBR(dataISO)}.`)
      continue
    }
    datasVistas.add(dataISO)
    blocos.push({ tipo: 'UNICA', inicio: dataISO, fim: dataISO })
  }

  if (blocos.length === 0 && erros.length === 0) {
    erros.push('Informe ao menos uma data.')
  }
  return { blocos, avisos, erros }
}

/** Exceção de horário para uma data que não está em Datas é erro (seção 6.7). */
export function validarExcecoes(
  excecoes: readonly ExcecaoHorario[],
  blocos: readonly BlocoDatas[],
): readonly string[] {
  const erros: string[] = []
  for (const excecao of excecoes) {
    const coberta = blocos.some(
      (bloco) => excecao.data >= bloco.inicio && excecao.data <= bloco.fim,
    )
    if (!coberta) {
      erros.push(
        `Exceção de horário para data fora das Datas: ${formatarDataBR(excecao.data)}.`,
      )
    }
  }
  return erros
}

// ---------------------------------------------------------------------------
// Horário padrão com exceções (seção 6.7)
// ---------------------------------------------------------------------------

export interface HorarioParseado {
  readonly padrao: IntervaloHorario | null
  readonly excecoes: readonly ExcecaoHorario[]
  readonly erros: readonly string[]
}

/**
 * Formato do campo Horário: '18:00 ÀS 22:00; 21/11/2026: 14:00 ÀS 20:00'.
 * A data da exceção pode ser um intervalo: '08/11/2026 À 10/11/2026: 10:00 ÀS 14:00'.
 */
export function parseHorarioTexto(texto: string): HorarioParseado {
  const erros: string[] = []
  let padrao: IntervaloHorario | null = null
  const excecoes: ExcecaoHorario[] = []

  for (const parte of chaveComparacao(texto).split(';')) {
    const segmento = parte.trim()
    if (segmento.length === 0) continue

    const mExcecao = /^([^:]+):\s*(.+)$/u.exec(segmento)
    if (mExcecao !== null && (mExcecao[1] ?? '').includes('/')) {
      const horario = parseHorario(mExcecao[2] ?? '')
      if (horario === null) {
        erros.push(`Horário inválido na exceção: "${segmento}".`)
        continue
      }
      const datas = parseDatas(mExcecao[1] ?? '')
      for (const erro of datas.erros) erros.push(erro)
      for (const bloco of datas.blocos) {
        let data = bloco.inicio
        while (true) {
          excecoes.push({ data, horario })
          if (data >= bloco.fim) break
          data = adicionarDias(data, 1)
        }
      }
      continue
    }

    const horario = parseHorario(segmento)
    if (horario === null) {
      erros.push(`Horário inválido: "${segmento}".`)
      continue
    }
    if (padrao !== null) {
      erros.push('Mais de um horário padrão informado.')
      continue
    }
    padrao = horario
  }

  if (padrao === null && excecoes.length === 0 && erros.length === 0) {
    erros.push('Informe o horário no formato HH:MM ÀS HH:MM.')
  }
  return { padrao, excecoes, erros }
}

// ---------------------------------------------------------------------------
// Instantes absolutos (minutos de Maceió; ver convenção em types/tempo)
// ---------------------------------------------------------------------------

/** Dias desde a época (1970-01-01) de uma DataISO. */
export function diasDesdeEpoca(data: DataISO): number {
  const [ano, mes, dia] = data.split('-').map(Number)
  if (ano === undefined || mes === undefined || dia === undefined) return 0
  return Math.round(Date.UTC(ano, mes - 1, dia) / MS_POR_DIA)
}

export function dataDeDias(dias: number): DataISO {
  const d = new Date(dias * MS_POR_DIA)
  return formatarDataISO(d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCFullYear())
}

/** Instante absoluto de uma data com minutos (possivelmente estendidos). */
export function instante(data: DataISO, minutos: MinutosEstendidos): Instante {
  return diasDesdeEpoca(data) * MINUTOS_POR_DIA + minutos
}

/** Inverso de `instante` para minutos 0–1439. */
export function deInstante(i: Instante): { data: DataISO; minutos: Minutos } {
  const dias = Math.floor(i / MINUTOS_POR_DIA)
  return { data: dataDeDias(dias), minutos: i - dias * MINUTOS_POR_DIA }
}

/**
 * Instante absoluto → timestamp ISO com o fuso fixo de Maceió (-03:00).
 * Usado ao enviar intervalos para o banco (RPC de conflitos) e ao ler
 * timestamptz de volta.
 */
export function instanteParaTimestamp(i: Instante): string {
  const { data, minutos } = deInstante(i)
  return `${data}T${formatarHora(minutos)}:00-03:00`
}

/** Inverso de `instanteParaTimestamp`: qualquer timestamptz → instante de Maceió. */
export function instanteDeTimestamp(iso: string): Instante {
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return 0
  // epoch do instante 0 = 1970-01-01T00:00 em Maceió = 03:00 UTC.
  return Math.round((ms - 3 * 60 * 60 * 1000) / 60_000)
}

/**
 * Timestamps de início/fim de uma ocorrência (timestamptz) → minutos do dia de
 * referência. O fim fica acima de 1440 quando cruza a meia-noite.
 */
export function horarioDeTimestamps(
  data: DataISO,
  inicioIso: string,
  fimIso: string,
): IntervaloHorario {
  const base = diasDesdeEpoca(data) * MINUTOS_POR_DIA
  return {
    inicio: instanteDeTimestamp(inicioIso) - base,
    fim: instanteDeTimestamp(fimIso) - base,
  }
}

/** Desloca uma DataISO em n dias (n pode ser negativo). */
export function adicionarDias(data: DataISO, n: number): DataISO {
  return dataDeDias(diasDesdeEpoca(data) + n)
}

/** Dias de `a` até `b` (positivo quando b é posterior). */
export function diferencaDias(a: DataISO, b: DataISO): number {
  return diasDesdeEpoca(b) - diasDesdeEpoca(a)
}

/** Dia da semana: 0 = domingo ... 6 = sábado. */
export function diaSemana(data: DataISO): number {
  const dias = diasDesdeEpoca(data)
  return ((dias % 7) + 11) % 7
}

// ---------------------------------------------------------------------------
// Ocorrências (seção 6.6)
// ---------------------------------------------------------------------------

export interface OcorrenciasCalculadas {
  readonly ocorrencias: readonly Ocorrencia[]
  readonly erros: readonly string[]
}

/**
 * Expande os blocos de datas em ocorrências diárias. Cada ocorrência usa o
 * horário padrão do processo ou a exceção da sua data. Sem horário padrão,
 * toda data precisa de horário próprio — caso contrário é erro.
 */
export function calcularOcorrencias(
  blocos: readonly BlocoDatas[],
  padrao: IntervaloHorario | null,
  excecoes: readonly ExcecaoHorario[],
): OcorrenciasCalculadas {
  const erros: string[] = []
  const porData = new Map<DataISO, IntervaloHorario>()
  for (const excecao of excecoes) porData.set(excecao.data, excecao.horario)

  const ocorrencias: Ocorrencia[] = []
  for (const bloco of blocos) {
    let data = bloco.inicio
    while (true) {
      const horario = porData.get(data) ?? padrao
      if (horario === null) {
        erros.push(`Sem horário para ${formatarDataBR(data)}.`)
      } else {
        ocorrencias.push({ data, horario })
      }
      if (data >= bloco.fim) break
      data = adicionarDias(data, 1)
    }
  }
  ocorrencias.sort((a, b) => instante(a.data, a.horario.inicio) - instante(b.data, b.horario.inicio))
  return { ocorrencias, erros }
}

// ---------------------------------------------------------------------------
// Montagem e desmontagem (seção 6.4)
// ---------------------------------------------------------------------------

export interface ContextoResolucao {
  readonly blocos: readonly BlocoDatas[]
  readonly padrao: IntervaloHorario | null
  readonly excecoes: readonly ExcecaoHorario[]
}

const DATA_COM_HORA = /^(\S+)\s+(\d{1,2}:\d{2})$/u

/**
 * Resolve a montagem: vazio assume o início da primeira ocorrência; HH:MM vale
 * a última ocorrência desse horário até o início da primeira ocorrência;
 * DD/MM/AAAA usa o horário de início da primeira ocorrência; data e hora
 * informam um instante exato. Montagem posterior ao início da primeira
 * ocorrência é erro.
 */
export function resolverMontagem(texto: string, ctx: ContextoResolucao): MomentoParseado {
  const { ocorrencias, erros } = calcularOcorrencias(ctx.blocos, ctx.padrao, ctx.excecoes)
  const primeira = ocorrencias[0]
  if (primeira === undefined) {
    return { momento: null, erro: erros[0] ?? 'Informe datas e horário válidos.' }
  }
  const inicioPrimeira = instante(primeira.data, primeira.horario.inicio)

  const t = texto.trim()
  if (t.length === 0) {
    return {
      momento: { texto: '', informado: false, data: primeira.data, minutos: primeira.horario.inicio },
      erro: null,
    }
  }

  const soHora = parseHora(t)
  if (soHora !== null) {
    const data =
      soHora <= primeira.horario.inicio ? primeira.data : adicionarDias(primeira.data, -1)
    return { momento: { texto: t, informado: true, data, minutos: soHora }, erro: null }
  }

  const soData = parseDataBR(t)
  if (soData !== null) {
    const minutos = primeira.horario.inicio
    if (instante(soData, minutos) > inicioPrimeira) {
      return { momento: null, erro: 'Montagem posterior ao início da primeira ocorrência.' }
    }
    return { momento: { texto: t, informado: true, data: soData, minutos }, erro: null }
  }

  const m = DATA_COM_HORA.exec(chaveComparacao(t))
  if (m !== null) {
    const dataISO = parseDataBR(m[1] ?? '')
    const minutos = parseHora(m[2] ?? '')
    if (dataISO === null || minutos === null) {
      return { momento: null, erro: `Montagem inválida: "${t}".` }
    }
    if (instante(dataISO, minutos) > inicioPrimeira) {
      return { momento: null, erro: 'Montagem posterior ao início da primeira ocorrência.' }
    }
    return { momento: { texto: t, informado: true, data: dataISO, minutos }, erro: null }
  }

  return {
    momento: null,
    erro: 'Montagem inválida: informe HH:MM, DD/MM/AAAA ou DD/MM/AAAA HH:MM.',
  }
}

/**
 * Resolve a desmontagem: vazio assume o término da última ocorrência; HH:MM
 * vale a primeira ocorrência desse horário a partir do término da última
 * (ex.: 22:00 ÀS 02:00 com desmontagem 04:00 termina às 04:00 do dia
 * seguinte); DD/MM/AAAA usa o horário de término da última ocorrência; data e
 * hora informam um instante exato. Desmontagem anterior ao término da última
 * ocorrência é erro.
 */
export function resolverDesmontagem(texto: string, ctx: ContextoResolucao): MomentoParseado {
  const { ocorrencias, erros } = calcularOcorrencias(ctx.blocos, ctx.padrao, ctx.excecoes)
  const ultima = ocorrencias[ocorrencias.length - 1]
  if (ultima === undefined) {
    return { momento: null, erro: erros[0] ?? 'Informe datas e horário válidos.' }
  }
  const fimUltima = instante(ultima.data, ultima.horario.fim)
  const fimDias = Math.floor(fimUltima / MINUTOS_POR_DIA)
  const fimResto = fimUltima - fimDias * MINUTOS_POR_DIA

  const t = texto.trim()
  if (t.length === 0) {
    return {
      momento: { texto: '', informado: false, data: dataDeDias(fimDias), minutos: fimResto },
      erro: null,
    }
  }

  const soHora = parseHora(t)
  if (soHora !== null) {
    const data = fimResto <= soHora ? dataDeDias(fimDias) : dataDeDias(fimDias + 1)
    return { momento: { texto: t, informado: true, data, minutos: soHora }, erro: null }
  }

  const soData = parseDataBR(t)
  if (soData !== null) {
    if (instante(soData, fimResto) < fimUltima) {
      return { momento: null, erro: 'Desmontagem anterior ao término da última ocorrência.' }
    }
    return { momento: { texto: t, informado: true, data: soData, minutos: fimResto }, erro: null }
  }

  const m = DATA_COM_HORA.exec(chaveComparacao(t))
  if (m !== null) {
    const dataISO = parseDataBR(m[1] ?? '')
    const minutos = parseHora(m[2] ?? '')
    if (dataISO === null || minutos === null) {
      return { momento: null, erro: `Desmontagem inválida: "${t}".` }
    }
    if (instante(dataISO, minutos) < fimUltima) {
      return { momento: null, erro: 'Desmontagem anterior ao término da última ocorrência.' }
    }
    return { momento: { texto: t, informado: true, data: dataISO, minutos }, erro: null }
  }

  return {
    momento: null,
    erro: 'Desmontagem inválida: informe HH:MM, DD/MM/AAAA ou DD/MM/AAAA HH:MM.',
  }
}

// ---------------------------------------------------------------------------
// Intervalos de ocupação (seção 6.6) — base da detecção de conflitos
// ---------------------------------------------------------------------------

export interface IntervalosOcupacao {
  readonly intervalos: readonly { readonly inicio: Instante; readonly fim: Instante }[]
  readonly erros: readonly string[]
}

/**
 * Um por bloco: data isolada ocupa do início ao término do horário; intervalo
 * de datas ocupa sem interrupção, do início da primeira data ao término da
 * última. A montagem estende o primeiro bloco para trás e a desmontagem estende
 * o último para a frente. Intervalos são semiabertos [inicio, fim).
 */
export function calcularOcupacao(
  blocos: readonly BlocoDatas[],
  padrao: IntervaloHorario | null,
  excecoes: readonly ExcecaoHorario[],
  montagem: string,
  desmontagem: string,
): IntervalosOcupacao {
  const resultadoMontagem = resolverMontagem(montagem, { blocos, padrao, excecoes })
  if (resultadoMontagem.erro !== null || resultadoMontagem.momento === null) {
    return { intervalos: [], erros: [resultadoMontagem.erro ?? 'Montagem inválida.'] }
  }
  const resultadoDesmontagem = resolverDesmontagem(desmontagem, { blocos, padrao, excecoes })
  if (resultadoDesmontagem.erro !== null || resultadoDesmontagem.momento === null) {
    return { intervalos: [], erros: [resultadoDesmontagem.erro ?? 'Desmontagem inválida.'] }
  }
  const { ocorrencias, erros } = calcularOcorrencias(blocos, padrao, excecoes)
  if (erros.length > 0) return { intervalos: [], erros }

  const porData = new Map<DataISO, Ocorrencia>(ocorrencias.map((o) => [o.data, o]))
  const intervalos: { inicio: Instante; fim: Instante }[] = []

  for (const bloco of blocos) {
    const primeiro = porData.get(bloco.inicio)
    const ultimo = porData.get(bloco.fim)
    if (primeiro === undefined || ultimo === undefined) continue
    intervalos.push({
      inicio: instante(bloco.inicio, primeiro.horario.inicio),
      fim: instante(bloco.fim, ultimo.horario.fim),
    })
  }

  const montagemMomento = resultadoMontagem.momento
  const desmontagemMomento = resultadoDesmontagem.momento
  const primeiroIntervalo = intervalos[0]
  const ultimoIntervalo = intervalos[intervalos.length - 1]
  if (primeiroIntervalo !== undefined && montagemMomento !== null) {
    primeiroIntervalo.inicio = instante(montagemMomento.data, montagemMomento.minutos)
  }
  if (ultimoIntervalo !== undefined && desmontagemMomento !== null) {
    // Intervalos são semiabertos: o instante da desmontagem é o fim exclusivo.
    ultimoIntervalo.fim = Math.max(
      ultimoIntervalo.fim,
      instante(desmontagemMomento.data, desmontagemMomento.minutos),
    )
  }

  return { intervalos, erros: [] }
}

/** Dois intervalos semiabertos [início, fim) se sobrepõem? */
export function sobrepoe(a: { inicio: Instante; fim: Instante }, b: { inicio: Instante; fim: Instante }): boolean {
  return a.inicio < b.fim && b.inicio < a.fim
}

// ---------------------------------------------------------------------------
// Presença em períodos (seção 6.6)
// ---------------------------------------------------------------------------

/** Dias em que a ocorrência aparece, incluindo continuação após a meia-noite. */
export function diasDaOcorrencia(ocorrencia: Ocorrencia): readonly DataISO[] {
  const dias: DataISO[] = []
  // Intervalo semiaberto: terminar exatamente às 00:00 não invade o dia seguinte.
  const diasExtras = Math.ceil(ocorrencia.horario.fim / MINUTOS_POR_DIA) - 1
  const fimDias = diasDesdeEpoca(ocorrencia.data) + diasExtras
  let diasAtual = diasDesdeEpoca(ocorrencia.data)
  while (true) {
    dias.push(dataDeDias(diasAtual))
    if (diasAtual >= fimDias) break
    diasAtual += 1
  }
  return dias
}

/** O evento tem alguma ocorrência que toca o dia (inclusive continuação)? */
export function ocorreNoDia(ocorrencias: readonly Ocorrencia[], data: DataISO): boolean {
  return ocorrencias.some((o) => diasDaOcorrencia(o).includes(data))
}

/** A ocorrência do dia começou em dia anterior (indicador de continuação). */
export function eContinuacao(ocorrencias: readonly Ocorrencia[], data: DataISO): boolean {
  return ocorrencias.some((o) => o.data < data && diasDaOcorrencia(o).includes(data))
}

/** O evento aparece no mês (com ocorrência ou continuação)? */
export function ocorreNoMes(ocorrencias: readonly Ocorrencia[], ano: number, mes: number): boolean {
  const prefixo = `${ano}-${String(mes).padStart(2, '0')}-`
  return ocorrencias.some((o) => diasDaOcorrencia(o).some((d) => d.startsWith(prefixo)))
}

/** O evento aparece no ano? */
export function ocorreNoAno(ocorrencias: readonly Ocorrencia[], ano: number): boolean {
  return ocorrencias.some((o) => diasDaOcorrencia(o).some((d) => d.startsWith(`${ano}-`)))
}

/** Primeira data do evento (base das contagens de mapa e totais anuais). */
export function primeiraData(blocos: readonly BlocoDatas[]): DataISO | null {
  return blocos[0]?.inicio ?? null
}

/**
 * Data de hoje em America/Maceio (UTC-3 fixo, sem horário de verão): desloca
 * o relógio do navegador 3h para trás e lê os componentes UTC. Usada como
 * padrão inicial de mês/ano das visões (seção 4).
 */
export function hojeMaceio(): DataISO {
  const deslocado = new Date(Date.now() - 3 * 60 * 60 * 1000)
  return formatarDataISO(deslocado.getUTCDate(), deslocado.getUTCMonth() + 1, deslocado.getUTCFullYear())
}

/** 'HH:MM' de uma ocorrência para exibição ('22:00 ÀS 02:00'). */
export function horarioTexto(horario: IntervaloHorario): HoraTexto {
  return `${formatarHora(horario.inicio)} ÀS ${formatarHora(horario.fim % MINUTOS_POR_DIA)}`
}

export { eBissexto }
