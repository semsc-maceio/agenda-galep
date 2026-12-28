import type { Evento, StatusEvento } from '@/types/evento'
import type { DataISO, IntervaloDatas } from '@/types/tempo'
import { ROTULOS_STATUS } from '@/components/tabela/colunasEvento'
import { adicionarDias } from './datas'
import { formatarDataBR, nomeMes } from './formatacao'
import { semAcentos } from './normalizacao'

/**
 * Modelo compartilhado da exportação institucional da agenda (Excel, PDF e
 * resumo). As funções são puras para que a planilha, a impressão e os testes
 * usem exatamente a mesma ordenação e os mesmos rótulos.
 */

/** Hierarquia administrativa do cabeçalho institucional (Excel e impressão). */
export const HIERARQUIA_SEMSC = [
  'SECRETARIA MUNICIPAL DE SEGURANÇA CIDADÃ - SEMSC',
  'DIRETORIA DE CONVÍVIO SOCIAL - DCS',
  'COORDENAÇÃO GERAL DE CONTROLE DE ATIVIDADES NO ESPAÇO PÚBLICO E DE PROCESSOS ESPECIAIS - CGCAP',
  'GERÊNCIA DE ANÁLISE E LICENCIAMENTO DE EVENTOS, PUBLICIDADE E UTILIZAÇÃO SONORA - GALEPS',
] as const

/** Cabeçalho oficial da planilha da SEMSC, na ordem das 13 colunas. */
export const COLUNAS_EXPORTACAO = [
  'Nº PROCESSO',
  'SOLICITAÇÃO',
  'NOME DO EVENTO',
  'RESPONSAVEL',
  'ENDEREÇO',
  'BAIRRO',
  'MONTAGEM',
  'DATA',
  'HORARIO',
  'DESMONTAGEM',
  'PÚBLICO ESTIMADO',
  'NATUREZA',
  'STATUS',
] as const

export interface LinhaExportacao {
  readonly numeroProcesso: string
  readonly solicitacao: string
  readonly nomeEvento: string
  readonly responsavel: string
  readonly endereco: string
  readonly bairro: string
  readonly montagem: string
  readonly data: string
  readonly horario: string
  readonly desmontagem: string
  readonly publico: string
  readonly natureza: string
  readonly status: string
  /** Chave interna do status (não vai para as 13 colunas). */
  readonly statusChave: StatusEvento
}

/** Cores institucionais (ARGB do ExcelJS, sem o `#`). */
export const CORES_EXPORTACAO = {
  banner: 'FF0F293A',
  subBanner: 'FF0B5D4B',
  cabecalho: 'FF0F293A',
  data: 'FFFFFF00',
  borda: 'FF333333',
  texto: 'FF1F2933',
  branco: 'FFFFFFFF',
} as const

export interface CorBadge {
  readonly fundo: string
  readonly texto: string
}

const CORES_STATUS: Readonly<Record<StatusEvento, CorBadge>> = {
  AUTORIZADO: { fundo: 'FF15803D', texto: 'FFFFFFFF' },
  PENDENTE: { fundo: 'FFFEF3C7', texto: 'FF92400E' },
  INDEFERIDO: { fundo: 'FFB91C1C', texto: 'FFFFFFFF' },
  DESISTENTE: { fundo: 'FFE5E7EB', texto: 'FF374151' },
  IRREGULAR: { fundo: 'FF6B21A8', texto: 'FFFFFFFF' },
}

/** Cor do selo de status usada na planilha (mesma leitura do sistema). */
export function corDoStatus(status: StatusEvento): CorBadge {
  return CORES_STATUS[status]
}

/**
 * Cor da natureza: SOCIAL (azul), CULTURAL (verde), SHOW/FESTA (marrom),
 * ESPORTIVO/LAZER e CORRIDA (vermelho) e OUTROS (cinza-claro).
 */
export function corDaNatureza(nome: string): CorBadge {
  const chave = semAcentos(nome).toUpperCase()
  if (chave.includes('SOCIAL')) return { fundo: 'FF1D4ED8', texto: 'FFFFFFFF' }
  if (chave.includes('CULTURAL')) return { fundo: 'FF15803D', texto: 'FFFFFFFF' }
  if (chave.includes('SHOW') || chave.includes('FESTA')) {
    return { fundo: 'FF78350F', texto: 'FFFFFFFF' }
  }
  if (chave.includes('ESPORTIVO') || chave.includes('LAZER') || chave.includes('CORRIDA')) {
    return { fundo: 'FFB91C1C', texto: 'FFFFFFFF' }
  }
  return { fundo: 'FFE5E7EB', texto: 'FF374151' }
}

/** `900` → `900 PESSOAS`; vazio permanece vazio (registro sem estimativa). */
export function formatarPublico(publico: number | null): string {
  return publico === null ? '' : `${publico} PESSOAS`
}

/** Primeira data conhecida do evento, usada como chave cronológica. */
function dataInicial(evento: Evento): DataISO | null {
  return evento.primeiraData ?? evento.blocosDatas[0]?.inicio ?? null
}

/**
 * Ordena cronologicamente por data e horário de início. Eventos sem data vão
 * para o fim; o número do processo desempata para a planilha ser estável.
 */
export function ordenarEventosParaExportacao(eventos: readonly Evento[]): readonly Evento[] {
  return [...eventos].sort((a, b) => {
    const dataA = dataInicial(a)
    const dataB = dataInicial(b)
    if (dataA !== dataB) {
      if (dataA === null) return 1
      if (dataB === null) return -1
      return dataA.localeCompare(dataB)
    }
    const inicioA = a.horarioPadrao?.inicio ?? Number.MAX_SAFE_INTEGER
    const inicioB = b.horarioPadrao?.inicio ?? Number.MAX_SAFE_INTEGER
    if (inicioA !== inicioB) return inicioA - inicioB
    return a.numeroProcesso.localeCompare(b.numeroProcesso, 'pt-BR', { numeric: true })
  })
}

/** Converte os eventos no registro de 13 colunas do padrão institucional. */
export function montarLinhasExportacao(eventos: readonly Evento[]): readonly LinhaExportacao[] {
  return ordenarEventosParaExportacao(eventos).map((evento) => ({
    numeroProcesso: evento.numeroProcesso,
    solicitacao: evento.solicitacao.length > 0 ? formatarDataBR(evento.solicitacao) : '',
    nomeEvento: evento.nomeEvento,
    responsavel: evento.responsavel,
    endereco: evento.endereco,
    bairro: evento.bairroTexto.length > 0 ? evento.bairroTexto : evento.bairroNome,
    montagem: evento.montagem.informado ? evento.montagemTexto : '',
    data: evento.datasTexto,
    horario: evento.horarioTexto,
    desmontagem: evento.desmontagem.informado ? evento.desmontagemTexto : '',
    publico: formatarPublico(evento.publicoEstimado),
    natureza: evento.naturezaNome.toLocaleUpperCase('pt-BR'),
    status: ROTULOS_STATUS[evento.status],
    statusChave: evento.status,
  }))
}

interface MesAno {
  readonly ano: number
  readonly mes: number
}

/** Meses tocados pelos eventos (início e fim de cada bloco de datas). */
function mesesDosEventos(eventos: readonly Evento[]): readonly MesAno[] {
  const chaves = new Set<string>()
  const acrescentar = (data: DataISO | null): void => {
    if (data === null || data.length < 7) return
    chaves.add(data.slice(0, 7))
  }
  for (const evento of eventos) {
    acrescentar(evento.primeiraData)
    for (const bloco of evento.blocosDatas) {
      acrescentar(bloco.inicio)
      acrescentar(bloco.fim)
    }
  }
  return [...chaves]
    .sort()
    .map((chave) => ({ ano: Number(chave.slice(0, 4)), mes: Number(chave.slice(5, 7)) }))
}

/**
 * Rótulo do período do sub-banner com somente os meses extremos:
 * `NOVEMBRO 2026`, `FEVEREIRO - ABRIL 2026` ou
 * `DEZEMBRO 2026 - JANEIRO 2027`.
 */
export function periodoDosEventos(
  eventos: readonly Evento[],
  periodo?: IntervaloDatas,
): string {
  const meses =
    periodo === undefined
      ? mesesDosEventos(eventos)
      : [
          {
            ano: Number(periodo.inicio.slice(0, 4)),
            mes: Number(periodo.inicio.slice(5, 7)),
          },
          {
            ano: Number(periodo.fim.slice(0, 4)),
            mes: Number(periodo.fim.slice(5, 7)),
          },
        ]
  if (meses.length === 0) return ''
  const primeiro = meses[0]
  const ultimo = meses[meses.length - 1]
  if (primeiro === undefined || ultimo === undefined) return ''

  const nomePrimeiro = nomeMes(primeiro.mes).toLocaleUpperCase('pt-BR')
  const nomeUltimo = nomeMes(ultimo.mes).toLocaleUpperCase('pt-BR')
  if (primeiro.ano === ultimo.ano) {
    return primeiro.mes === ultimo.mes
      ? `${nomePrimeiro} ${primeiro.ano}`
      : `${nomePrimeiro} - ${nomeUltimo} ${primeiro.ano}`
  }
  return `${nomePrimeiro} ${primeiro.ano} - ${nomeUltimo} ${ultimo.ano}`
}

/** Nome do arquivo: `AGENDAMENTO_EVENTOS_<MES>_<ANO>.xlsx`. */
export function nomeArquivoPlanilha(
  eventos: readonly Evento[],
  intervalo?: IntervaloDatas,
): string {
  const periodo = semAcentos(periodoDosEventos(eventos, intervalo))
    .replace(/[^A-Za-z0-9]+/gu, '_')
    .replace(/^_+|_+$/gu, '')
    .toUpperCase()
  return `AGENDAMENTO_EVENTOS_${periodo.length > 0 ? periodo : 'SEM_PERIODO'}.xlsx`
}

/**
 * Sexta, sábado e domingo do fim de semana corrente. No sábado e no domingo
 * vale o fim de semana que está acontecendo (sexta anterior); de segunda a
 * quinta, a sexta que vem. Assim o atalho de sexta seleciona sex–dom.
 */
export function datasFimDeSemana(hoje: DataISO): readonly DataISO[] {
  const diaDaSemana = new Date(`${hoje}T12:00:00Z`).getUTCDay()
  const deslocamento =
    diaDaSemana === 5 ? 0 : diaDaSemana === 6 ? -1 : diaDaSemana === 0 ? -2 : 5 - diaDaSemana
  const sexta = adicionarDias(hoje, deslocamento)
  return [sexta, adicionarDias(sexta, 1), adicionarDias(sexta, 2)]
}

/** Resumo em texto para colar em despacho/e-mail institucional. */
export function resumoTextoAgenda(
  eventos: readonly Evento[],
  periodoSelecionado?: IntervaloDatas,
): string {
  const linhas = montarLinhasExportacao(eventos)
  const periodo = periodoDosEventos(eventos, periodoSelecionado)
  const titulo = ['AGENDAMENTO DE EVENTOS', periodo].filter((p) => p.length > 0).join(' — ')
  const corpo = linhas.map((linha) => {
    const data = [linha.data, linha.horario].filter((p) => p.length > 0).join(' · ')
    return `${linha.numeroProcesso} — ${linha.nomeEvento}${data.length > 0 ? ` (${data})` : ''}`
  })
  const total = `${linhas.length} ${linhas.length === 1 ? 'evento' : 'eventos'}`
  return [titulo, '', ...corpo, '', `Total: ${total}`].join('\n')
}
