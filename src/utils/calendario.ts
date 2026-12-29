import type { Evento, Ocorrencia, StatusEvento } from '@/types/evento'
import type { DataISO } from '@/types/tempo'
import type { IndicadorLinha, LinhaTabela } from '@/types/tabela'
import { ORDEM_STATUS } from '@/types/evento'
import { RESUMO_DIA_VAZIO, type ResumoDia } from '@/types/calendario'
import { adicionarDias, diaSemana, diasDaOcorrencia, diasDesdeEpoca } from './datas'
import { formatarDataBR } from './formatacao'
import { chaveComparacao } from './normalizacao'

/**
 * Grade mensal (RF-1.1/RF-1.2) e modal do dia (RF-1.3): funções puras que
 * transformam as ocorrências do mês em semanas, resumos por dia e linhas da
 * tabela do dia. O banco continua sendo a fonte da verdade; aqui só se
 * distribui o que já veio calculado.
 */

const DIAS_POR_SEMANA = 7
const MINUTOS_POR_DIA = 1440
const MAX_MARCADORES = 3

function ultimoDiaDoMes(ano: number, mes: number): DataISO {
  return new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10)
}

/** Semanas completas de domingo a sábado que cobrem o mês (RF-1.1). */
export function semanasDoMes(ano: number, mes: number): readonly (readonly DataISO[])[] {
  const primeiro = `${ano}-${String(mes).padStart(2, '0')}-01`
  const ultimo = ultimoDiaDoMes(ano, mes)
  const inicio = adicionarDias(primeiro, -diaSemana(primeiro))
  const fim = adicionarDias(ultimo, DIAS_POR_SEMANA - 1 - diaSemana(ultimo))

  const semanas: DataISO[][] = []
  let atual = inicio
  while (atual <= fim) {
    const semana: DataISO[] = []
    for (let i = 0; i < DIAS_POR_SEMANA; i += 1) {
      semana.push(atual)
      atual = adicionarDias(atual, 1)
    }
    semanas.push(semana)
  }
  return semanas
}

interface AcumuladoDia {
  readonly ids: Set<string>
  readonly statuses: Map<StatusEvento, number>
  continuacao: boolean
}

function resumoDe(acumulado: AcumuladoDia | undefined): ResumoDia {
  if (acumulado === undefined) return RESUMO_DIA_VAZIO
  const ordenados = [...acumulado.statuses.entries()].sort(
    (a, b) => ORDEM_STATUS[a[0]] - ORDEM_STATUS[b[0]],
  )
  return {
    total: acumulado.ids.size,
    marcadores: ordenados.slice(0, MAX_MARCADORES).map(([status, total]) => ({ status, total })),
    statusesExtras: Math.max(0, ordenados.length - MAX_MARCADORES),
    continuacao: acumulado.continuacao,
  }
}

export interface CalendarioDoMes {
  readonly semanas: readonly (readonly DataISO[])[]
  readonly resumos: ReadonlyMap<DataISO, ResumoDia>
}

export const VISUALIZACOES_CALENDARIO = [
  { valor: 'todos', rotulo: 'Todos os eventos' },
  { valor: 'capelinha', rotulo: 'Capelinha' },
  { valor: 'shows', rotulo: 'Shows' },
  { valor: 'corridas', rotulo: 'Corridas' },
  { valor: 'orla', rotulo: 'Eventos Orla' },
  { valor: 'carnaval', rotulo: 'Carnaval' },
  { valor: 'sao-joao', rotulo: 'São João' },
] as const

export type VisualizacaoCalendario = (typeof VISUALIZACOES_CALENDARIO)[number]['valor']

const NATUREZAS_CARNAVALESCAS = new Set(['CARNAVALESCO', 'CULTURAL', 'ACAO CULTURAL', 'SOCIAL'])
const NATUREZAS_JUNINAS = new Set([
  'CULTURAL',
  'ACAO CULTURAL',
  'SOCIAL',
  'SHOW/FESTA',
  'RELIGIOSO',
  'OUTROS',
])
const NATUREZAS_SHOWS = new Set(['CULTURAL', 'ACAO CULTURAL', 'SHOW/FESTA'])

const TERMOS_CARNAVAL = [
  'CARNAVAL',
  'BLOCO',
  'BLOQUIN',
  'CAMAROTE',
  'MICA',
  'ESCOLA DE SAMBA',
  'ESCOLAS DE SAMBA',
  'TRIO AMOSTRADINHO',
  'BANHO DE MAR E FANTASIA',
]
const TERMOS_CARNAVAL_COMPLEMENTARES = ['FOLIA', 'FREVO', 'ARRASTAO', 'TRIO AMOSTRADINHO']
const TERMOS_JUNINOS = [
  'SAO JOAO',
  'JUNIN',
  'ARRAIA',
  'QUADRILHA',
  'SANFONEIR',
  'PALHOCAO',
]
const TERMOS_CORRIDA = [
  'CORRIDA',
  'MARATONA',
  'TRIATLO',
  'TRIATHLON',
  'AQUATHLON',
  'AQUATLHON',
]
const TERMOS_SHOWS = [
  'FESTIVAL',
  'FESTA',
  'BAILE',
  'BANDA',
  'SAMBA',
  'PAGODE',
  'REGGAE',
  'ROCK',
  'LUAU',
  'MASSAYO',
  'REVEILLON',
]
const TERMOS_RESTRITOS_A_SHOWS = [
  'PADROEIRO',
  'SANTO',
  'SANTA',
  'MISSA',
  'PROCISSAO',
  'CULTO',
  'IGREJA',
  'CATEDRAL',
  'NATAL',
  'PASCOA',
  'CORPUS CHRISTI',
]

function contemTermo(texto: string, termos: readonly string[]): boolean {
  const normalizado = chaveComparacao(texto)
  return termos.some((termo) => normalizado.includes(termo))
}

function contemPalavra(texto: string, palavras: readonly string[]): boolean {
  const conjunto = new Set(chaveComparacao(texto).split(/[^A-Z0-9]+/u))
  return palavras.some((palavra) => conjunto.has(palavra))
}

/** Filtra o calendário nas visualizações temáticas da antiga agenda. */
export function filtrarEventosPorVisualizacao(
  eventos: readonly Evento[],
  visualizacao: VisualizacaoCalendario,
): readonly Evento[] {
  if (visualizacao === 'todos') return eventos

  return eventos.filter((evento) => {
    const nome = chaveComparacao(evento.nomeEvento)
    const natureza = chaveComparacao(evento.naturezaNome)
    const local = chaveComparacao([
      evento.endereco,
      evento.bairroTexto,
      evento.bairroNome,
      evento.localChave,
    ].join(' '))
    const nomeCarnavalesco = contemTermo(nome, TERMOS_CARNAVAL)
    const naturezaCarnavalesca = natureza === 'CARNAVALESCO'
    const naturezaCapelinha = natureza === 'CAPELINHA'
    const nomeCarnavalComplementar = contemTermo(nome, TERMOS_CARNAVAL_COMPLEMENTARES)
    const arrastaoMassayo = contemTermo(nome, ['ARRASTAO'])
      && contemTermo(nome, ['MASSAYO'])
    const eventoJunino = contemTermo(nome, TERMOS_JUNINOS)
      || (
        natureza === 'CULTURAL'
        && contemTermo(nome, ['FORRO'])
        && evento.primeiraData !== null
        && [4, 5, 6, 7, 8].includes(Number(evento.primeiraData.slice(5, 7)))
      )
    const eventoDeCorrida = natureza === 'CORRIDA'
      || contemTermo(nome, TERMOS_CORRIDA)
      || contemPalavra(nome, ['RUN'])
    const eventoDeShow = contemTermo(nome, TERMOS_SHOWS)
      || contemPalavra(nome, ['SHOW', 'DJ'])
    const nomeReligioso = contemTermo(nome, TERMOS_RESTRITOS_A_SHOWS)

    switch (visualizacao) {
      case 'capelinha':
        return naturezaCapelinha
          || contemTermo(nome, ['CAPELINHA'])
          || contemTermo(local, ['CAPELINHA DO JARAGUA', 'CAPELINHA JARAGUA'])
      case 'shows':
        return !nomeCarnavalesco
          && !naturezaCarnavalesca
          && !eventoJunino
          && !eventoDeCorrida
          && !nomeReligioso
          && eventoDeShow
          && (
            NATUREZAS_SHOWS.has(natureza)
            || contemPalavra(nome, ['SHOW', 'DJ'])
            || contemTermo(nome, ['MASSAYO'])
            || contemTermo(nome, ['FESTIVAL'])
          )
      case 'corridas':
        return eventoDeCorrida
      case 'orla':
        return contemTermo(local, [
          'ORLA',
          'PAJUCARA',
          'JARAGUA',
          'PONTA VERDE',
          'PONTA DA TERRA',
          'AVENIDA DA PAZ',
          'AVENIDA CICERO TOLEDO',
          'AVENIDA ANTONIO GOUVEIA',
          'AVENIDA SILVIO CARLOS VIANA',
          'MARCO DOS CORAIS',
          'PRAIA DA AVENIDA',
        ])
      case 'carnaval':
        return naturezaCarnavalesca
          || nomeCarnavalesco
          || arrastaoMassayo
          || (NATUREZAS_CARNAVALESCAS.has(natureza) && nomeCarnavalComplementar)
      case 'sao-joao':
        return !nomeCarnavalesco
          && !naturezaCarnavalesca
          && NATUREZAS_JUNINAS.has(natureza)
          && eventoJunino
    }
  })
}

/**
 * Distribui os eventos pelas semanas do mês. Um evento que cruza a meia-noite
 * aparece nos dois dias; o segundo recebe `continuacao` (seção 6.6). Várias
 * ocorrências do mesmo evento no mesmo dia contam uma única vez.
 */
export function construirCalendario(
  ano: number,
  mes: number,
  eventos: readonly Evento[],
  ocorrencias: ReadonlyMap<string, readonly Ocorrencia[]>,
): CalendarioDoMes {
  const semanas = semanasDoMes(ano, mes)
  const porDia = new Map<DataISO, AcumuladoDia>()

  function acumular(dia: DataISO): AcumuladoDia {
    const existente = porDia.get(dia)
    if (existente !== undefined) return existente
    const novo: AcumuladoDia = { ids: new Set(), statuses: new Map(), continuacao: false }
    porDia.set(dia, novo)
    return novo
  }

  for (const evento of eventos) {
    for (const ocorrencia of ocorrencias.get(evento.id) ?? []) {
      for (const dia of diasDaOcorrencia(ocorrencia)) {
        const acumulado = acumular(dia)
        if (!acumulado.ids.has(evento.id)) {
          acumulado.ids.add(evento.id)
          acumulado.statuses.set(evento.status, (acumulado.statuses.get(evento.status) ?? 0) + 1)
        }
        if (ocorrencia.data < dia) acumulado.continuacao = true
      }
    }
  }

  const resumos = new Map<DataISO, ResumoDia>()
  for (const semana of semanas) {
    for (const dia of semana) resumos.set(dia, resumoDe(porDia.get(dia)))
  }
  return { semanas, resumos }
}

/**
 * Linhas do modal do dia (RF-1.3): todos os eventos que tocam o dia, inclusive
 * os que começaram no dia anterior ou terminam no seguinte, com os
 * indicadores de continuação.
 */
export function linhasDoDia(
  eventos: readonly Evento[],
  ocorrencias: ReadonlyMap<string, readonly Ocorrencia[]>,
  data: DataISO,
): readonly LinhaTabela<Evento>[] {
  const prefixoMes = data.slice(0, 7)
  const linhas: LinhaTabela<Evento>[] = []

  for (const evento of eventos) {
    const lista = ocorrencias.get(evento.id) ?? []
    const noDia = lista.filter((o) => diasDaOcorrencia(o).includes(data))
    if (noDia.length === 0) continue

    const indicadores: IndicadorLinha[] = []
    const anterior = lista.find((o) => o.data < data && diasDaOcorrencia(o).includes(data))
    if (anterior !== undefined) {
      indicadores.push({
        tipo: 'CONTINUACAO',
        texto: `continuação de ${formatarDataBR(anterior.data)}`,
      })
    }
    const continuaPara = noDia.some((o) => o.data === data && o.horario.fim >= MINUTOS_POR_DIA)
    if (continuaPara) {
      indicadores.push({
        tipo: 'CONTINUA_EM',
        texto: `continua em ${formatarDataBR(adicionarDias(data, 1))}`,
      })
    }
    const datasNoMes = lista.filter((o) => o.data.startsWith(prefixoMes)).length
    if (datasNoMes > 1) {
      indicadores.push({ tipo: 'N_DATAS', texto: `${datasNoMes} datas neste mês` })
    }

    linhas.push({ item: evento, indicadores, valorData: diasDesdeEpoca(data) })
  }

  return linhas
}
