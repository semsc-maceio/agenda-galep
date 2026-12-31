import type { DataISO, Minutos } from '@/types/tempo'
import { parseDatas, diaSemana, diferencaDias, adicionarDias } from './datas'
import { formatarDataBR, DIAS_SEMANA_PT } from './formatacao'

/** Dias no mês (1–12), UTC para fuso fixo. */
function diasNoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate()
}

/**
 * Visual representation of a date block for the UI.
 */
export interface BlocoVisual {
  readonly tipo: 'AVULSO' | 'PERIODO'
  readonly inicio: DataISO
  readonly fim: DataISO
  readonly dias: number
  readonly texto: string
}

/**
 * Result of parsing the Datas field into visual blocks.
 */
export interface ComposicaoDatas {
  readonly blocos: readonly BlocoVisual[]
  readonly totalDias: number
  readonly resumo: string
  readonly erros: readonly string[]
}

/**
 * Calendar cell for rendering a month grid.
 */
export interface CelulaCalendario {
  readonly data: DataISO | null
  readonly dia: number | null
  readonly hoje: boolean
  readonly selecionado: boolean
  readonly emPeriodoSelecao: boolean
}

/**
 * Parses the Datas text and produces a canonical composition with visual blocks.
 * Merges overlapping/adjacent periods, drops avulso dates covered by periods,
 * sorts by start date.
 */
export function compor(datasTexto: string): ComposicaoDatas {
  const resultado = parseDatas(datasTexto)
  const erros = [...resultado.erros]

  // Convert to visual blocks
  const blocosVisuais: BlocoVisual[] = resultado.blocos.map((bloco) => ({
    tipo: bloco.tipo === 'UNICA' ? 'AVULSO' : 'PERIODO',
    inicio: bloco.inicio,
    fim: bloco.fim,
    dias: bloco.tipo === 'UNICA' ? 1 : diferencaDias(bloco.inicio, bloco.fim) + 1,
    texto:
      bloco.tipo === 'UNICA'
        ? formatarDataBR(bloco.inicio)
        : `${formatarDataBR(bloco.inicio)} a ${formatarDataBR(bloco.fim)}`,
  }))

  // Canonicalize: sort by inicio
  blocosVisuais.sort((a, b) => a.inicio.localeCompare(b.inicio))

  // Merge overlapping/adjacent PERIODO blocks, and drop AVULSO covered by any PERIODO
  const periodos: BlocoVisual[] = []
  const avulsos: BlocoVisual[] = []

  for (const bloco of blocosVisuais) {
    if (bloco.tipo === 'PERIODO') {
      // Merge with existing periods if overlapping or adjacent (fim + 1 >= next.inicio)
      let mesclado = false
      for (let i = 0; i < periodos.length; i++) {
        const p = periodos[i]!
        if (bloco.inicio <= adicionarDias(p.fim, 1) && bloco.fim >= adicionarDias(p.inicio, -1)) {
          // Overlap or adjacency: merge
          const novoInicio = bloco.inicio < p.inicio ? bloco.inicio : p.inicio
          const novoFim = bloco.fim > p.fim ? bloco.fim : p.fim
          periodos[i] = {
            ...p,
            inicio: novoInicio,
            fim: novoFim,
            dias: diferencaDias(novoInicio, novoFim) + 1,
            texto: `${formatarDataBR(novoInicio)} a ${formatarDataBR(novoFim)}`,
          }
          mesclado = true
          break
        }
      }
      if (!mesclado) periodos.push(bloco)
    } else {
      avulsos.push(bloco)
    }
  }

  // After merging periods, re-check if any remaining avulsos are covered by a period
  const avulsosFiltrados = avulsos.filter(
    (a) => !periodos.some((p) => a.inicio >= p.inicio && a.inicio <= p.fim),
  )

  // Re-sort everything by inicio
  const todos = [...periodos, ...avulsosFiltrados].sort((a, b) => a.inicio.localeCompare(b.inicio))

  const totalDias = periodos.reduce((s, p) => s + p.dias, 0) + avulsosFiltrados.length
  const resumo = gerarResumo(avulsosFiltrados.length, periodos.length, totalDias)

  return { blocos: todos, totalDias, resumo, erros }
}

/**
 * Generates a human-readable summary of the composition.
 */
function gerarResumo(avulsos: number, periodos: number, totalDias: number): string {
  const partes: string[] = []
  if (avulsos > 0) {
    partes.push(`${avulsos} ${avulsos === 1 ? 'data' : 'datas'} avulsa${avulsos > 1 ? 's' : ''}`)
  }
  if (periodos > 0) {
    partes.push(`${periodos} período${periodos > 1 ? 's' : ''} contínuo${periodos > 1 ? 's' : ''}`)
  }
  if (partes.length === 0) return 'Nenhuma data selecionada'
  return `${partes.join(' e ')} — ${totalDias} ${totalDias === 1 ? 'dia' : 'dias'} no total`
}

/**
 * Returns the canonical text representation of the visual blocks
 * (sorted, merged, de-duplicated).
 */
export function textoDeBlocos(blocos: readonly BlocoVisual[]): string {
  return blocos.map((b) => b.texto).join(', ')
}

/**
 * Toggles an avulso day: adds if not present, removes if present.
 * Does nothing if the day is inside a PERIODO block.
 */
export function alternarDiaAvulso(blocos: readonly BlocoVisual[], data: DataISO): BlocoVisual[] {
  // Check if covered by a period
  if (blocos.some((b) => b.tipo === 'PERIODO' && data >= b.inicio && data <= b.fim)) {
    return [...blocos] // no-op: day is part of a continuous period
  }

  const avulsoExistente = blocos.find((b) => b.tipo === 'AVULSO' && b.inicio === data)
  if (avulsoExistente) {
    return blocos.filter((b) => !(b.tipo === 'AVULSO' && b.inicio === data))
  }

  // Add new avulso
  const novo: BlocoVisual = {
    tipo: 'AVULSO',
    inicio: data,
    fim: data,
    dias: 1,
    texto: formatarDataBR(data),
  }
  const novos = [...blocos, novo]
  novos.sort((a, b) => a.inicio.localeCompare(b.inicio))
  return novos
}

/**
 * Adds a continuous period, merging with any overlapping/adjacent existing periods
 * and removing covered avulso days.
 */
export function adicionarPeriodo(
  blocos: readonly BlocoVisual[],
  inicio: DataISO,
  fim: DataISO,
): BlocoVisual[] {
  if (fim < inicio) [inicio, fim] = [fim, inicio]

  // If single day, treat as avulso
  if (inicio === fim) {
    return alternarDiaAvulso(blocos, inicio)
  }

  // Start with existing periods, add the new one, then merge
  const periodos = blocos.filter((b) => b.tipo === 'PERIODO')
  const avulsos = blocos.filter((b) => b.tipo === 'AVULSO')

  const novoPeriodo: BlocoVisual = {
    tipo: 'PERIODO',
    inicio,
    fim,
    dias: diferencaDias(inicio, fim) + 1,
    texto: `${formatarDataBR(inicio)} a ${formatarDataBR(fim)}`,
  }

  const todosPeriodos = [...periodos, novoPeriodo].sort((a, b) => a.inicio.localeCompare(b.inicio))

  // Merge overlapping/adjacent periods
  const mesclados: BlocoVisual[] = []
  for (const p of todosPeriodos) {
    if (mesclados.length === 0) {
      mesclados.push(p)
    } else {
      const ultimo = mesclados[mesclados.length - 1]!
      if (p.inicio <= adicionarDias(ultimo.fim, 1)) {
        // Merge
        mesclados[mesclados.length - 1] = {
          ...ultimo,
          fim: p.fim > ultimo.fim ? p.fim : ultimo.fim,
          dias: diferencaDias(ultimo.inicio, p.fim > ultimo.fim ? p.fim : ultimo.fim) + 1,
          texto: `${formatarDataBR(ultimo.inicio)} a ${formatarDataBR(p.fim > ultimo.fim ? p.fim : ultimo.fim)}`,
        }
      } else {
        mesclados.push(p)
      }
    }
  }

  // Update merged blocks with correct dias/texto
  const periodosFinais = mesclados.map((p) => ({
    ...p,
    dias: diferencaDias(p.inicio, p.fim) + 1,
    texto: `${formatarDataBR(p.inicio)} a ${formatarDataBR(p.fim)}`,
  })) as BlocoVisual[]

  // Remove avulsos covered by any period
  const avulsosFiltrados = avulsos.filter(
    (a) => !periodosFinais.some((p) => a.inicio >= p.inicio && a.inicio <= p.fim),
  )

  const resultado = [...periodosFinais, ...avulsosFiltrados].sort((a, b) =>
    a.inicio.localeCompare(b.inicio),
  )
  return resultado
}

/**
 * Removes a block by its index in the visual array.
 */
export function removerBloco(blocos: readonly BlocoVisual[], indice: number): BlocoVisual[] {
  return blocos.filter((_, i) => i !== indice)
}

/**
 * Returns a month grid (domingo-first) for the calendar.
 * Each cell has the date (or null for padding) and flags.
 */
export function gradeDoMes(
  ano: number,
  mes: number,
  blocos: readonly BlocoVisual[],
  hoje: DataISO,
  _dataInicioSelecao: DataISO | null,
): readonly CelulaCalendario[] {
  const total = diasNoMes(ano, mes)
  // domingo-first: getUTCDay() 0=domingo...6=sábado
  const primeiroDia = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay()
  const celulas: CelulaCalendario[] = []

  // Empty cells before the 1st
  for (let i = 0; i < primeiroDia; i++) {
    celulas.push({ data: null, dia: null, hoje: false, selecionado: false, emPeriodoSelecao: false })
  }

  // Real days
  for (let dia = 1; dia <= total; dia++) {
    const data = `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
    const selecionado = blocos.some(
      (b) => (b.tipo === 'AVULSO' && b.inicio === data) || (b.tipo === 'PERIODO' && data >= b.inicio && data <= b.fim),
    )
    celulas.push({
      data,
      dia,
      hoje: data === hoje,
      selecionado,
      emPeriodoSelecao: false, // preview is computed in the composable
    })
  }

  return celulas
}

/**
 * Creates a month object for the current month in Maceió time.
 */
export function mesAtualMaceio(): { ano: number; mes: number } {
  const agora = new Date(Date.now() - 3 * 60 * 60 * 1000) // UTC-3 fixed
  return { ano: agora.getUTCFullYear(), mes: agora.getUTCMonth() + 1 }
}

/**
 * Shifts a month by delta (±1).
 */
export function deslocarMes(ano: number, mes: number, delta: number): { ano: number; mes: number } {
  let m = mes + delta
  let a = ano
  while (m < 1) {
    m += 12
    a -= 1
  }
  while (m > 12) {
    m -= 12
    a += 1
  }
  return { ano: a, mes: m }
}

/**
 * Returns today in Maceió (UTC-3) as DataISO.
 */
export function hojeMaceio(): DataISO {
  const deslocado = new Date(Date.now() - 3 * 60 * 60 * 1000)
  const dia = deslocado.getUTCDate()
  const mes = deslocado.getUTCMonth() + 1
  const ano = deslocado.getUTCFullYear()
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

/**
 * Returns the weekday name (D/S/T/Q/Q/S/S) for a DataISO.
 */
export function nomeDiaSemana(data: DataISO): string {
  const idx = diaSemana(data) ?? 0
  return DIAS_SEMANA_PT[idx] ?? 'D'
}

/**
 * Checks if a horario interval crosses midnight (fim < inicio in day minutes).
 * The fim in IntervaloHorario is already extended (MinutosEstendidos), so:
 * crosses midnight if fim >= 1440.
 */
export function cruzaMeiaNoite(fim: Minutos): boolean {
  return fim >= 1440
}

/**
 * Formats the display of the last day considering midnight crossing.
 * If the last occurrence's horario.fim crosses midnight, returns
 * "DD/MM/AAAA (dia seguinte)".
 */
export function formatarTerminoComMeiaNoite(
  ultimaOcorrencia: { data: DataISO; fim: Minutos } | null,
): string {
  if (!ultimaOcorrencia) return '—'
  const base = formatarDataBR(ultimaOcorrencia.data)
  if (cruzaMeiaNoite(ultimaOcorrencia.fim)) {
    const prox = adicionarDias(ultimaOcorrencia.data, 1)
    return `${base} (dia seguinte: ${formatarDataBR(prox)})`
  }
  return base
}

/**
 * Computes the alvará validity date from the form's validated data.
 * Uses desmontagem informada if present; otherwise last occurrence date.
 */
export function validadeAlvara(
  desmontagem: { momento: { informado: boolean; data: DataISO } | null },
  ocorrencias: readonly { data: DataISO }[],
): DataISO | null {
  if (desmontagem.momento?.informado && desmontagem.momento.data) {
    return desmontagem.momento.data
  }
  if (ocorrencias.length > 0) {
    return ocorrencias[ocorrencias.length - 1]!.data
  }
  return null
}