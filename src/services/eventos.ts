import { supabase } from './supabase'
import type { Evento, ExcecaoHorario, Ocorrencia } from '@/types/evento'
import type { StatusEvento } from '@/types/evento'
import type { IntervaloDatas, IntervaloHorario, DataISO, Instante } from '@/types/tempo'
import {
  adicionarDias,
  diasDesdeEpoca,
  horarioDeTimestamps,
  instanteParaTimestamp,
  parseDatas,
} from '@/utils/datas'
import { chaveComparacao, normalizeText } from '@/utils/normalizacao'

/**
 * Consulta de eventos. O cache por ano/mês (stores/cacheEventos) compartilha
 * o resultado entre calendário, tabela, kanban e modal do dia (RF-1.6).
 */

const COLUNAS = `
  id, numero_processo, solicitacao, nome_evento, responsavel, cpf_cnpj,
  endereco, estrutura, bairro_texto, bairro_id, montagem_texto, montagem_data, montagem_minutos,
  montagem_informada, desmontagem_texto, desmontagem_data, desmontagem_minutos,
  desmontagem_informada, datas_texto, horario_texto, horario_padrao_inicio_min,
  horario_padrao_fim_min, excecoes_horario, natureza_id, naturezas(nome),
  tipo_espaco_id, tipos_espaco(nome), local_chave, grande_porte,
  publico_estimado, status, observacoes, primeira_data, criado_em, atualizado_em,
  interdicao_via, bairros_chave
`

interface LinhaEventoDb {
  id: string
  numero_processo: string
  solicitacao: string
  nome_evento: string
  responsavel: string
  cpf_cnpj: string
  endereco: string
  estrutura: string
  bairro_texto: string
  bairro_id: string | null
  montagem_texto: string
  montagem_data: string
  montagem_minutos: number
  montagem_informada: boolean
  desmontagem_texto: string
  desmontagem_data: string
  desmontagem_minutos: number
  desmontagem_informada: boolean
  datas_texto: string
  horario_texto: string
  horario_padrao_inicio_min: number | null
  horario_padrao_fim_min: number | null
  excecoes_horario: { data: string; inicio_min: number; fim_min: number }[] | null
  natureza_id: string
  naturezas: { nome: string } | null
  tipo_espaco_id: string | null
  tipos_espaco: { nome: string } | null
  local_chave: string
  grande_porte: boolean
  publico_estimado: number | null
  status: string
  observacoes: string
  primeira_data: string | null
  criado_em: string
  atualizado_em: string
  interdicao_via: boolean
  bairros_chave: string[] | null
}

export interface EventosDoMes {
  readonly eventos: readonly Evento[]
  /** Ocorrências por evento, incluindo as que cruzam para dentro do mês. */
  readonly ocorrencias: ReadonlyMap<string, readonly Ocorrencia[]>
}

export type PeriodoEventos = IntervaloDatas

function converterEvento(linha: LinhaEventoDb): Evento {
  const horarioPadrao: IntervaloHorario | null =
    linha.horario_padrao_inicio_min !== null && linha.horario_padrao_fim_min !== null
      ? { inicio: linha.horario_padrao_inicio_min, fim: linha.horario_padrao_fim_min }
      : null

  const excecoes: ExcecaoHorario[] = (linha.excecoes_horario ?? []).map((e) => ({
    data: e.data,
    horario: { inicio: e.inicio_min, fim: e.fim_min },
  }))

  return {
    id: linha.id,
    numeroProcesso: linha.numero_processo,
    solicitacao: linha.solicitacao,
    nomeEvento: linha.nome_evento,
    responsavel: linha.responsavel,
    cpfCnpj: linha.cpf_cnpj ?? '',
    endereco: linha.endereco,
    estrutura: linha.estrutura ?? '',
    bairroTexto: linha.bairro_texto,
    bairroId: linha.bairro_id,
    bairroNome: linha.bairro_texto,
    montagemTexto: linha.montagem_texto,
    montagem: {
      texto: linha.montagem_texto,
      informado: linha.montagem_informada,
      data: linha.montagem_data,
      minutos: linha.montagem_minutos,
    },
    datasTexto: linha.datas_texto,
    blocosDatas: parseDatas(linha.datas_texto).blocos,
    horarioTexto: linha.horario_texto,
    horarioPadrao,
    excecoesHorario: excecoes,
    desmontagemTexto: linha.desmontagem_texto,
    desmontagem: {
      texto: linha.desmontagem_texto,
      informado: linha.desmontagem_informada,
      data: linha.desmontagem_data,
      minutos: linha.desmontagem_minutos,
    },
    naturezaId: linha.natureza_id,
    naturezaNome: linha.naturezas?.nome ?? '',
    tipoEspacoId: linha.tipo_espaco_id,
    tipoEspacoNome: linha.tipos_espaco?.nome ?? 'OUTROS',
    localChave: linha.local_chave,
    grandePorte: linha.grande_porte,
    publicoEstimado: linha.publico_estimado,
    status: linha.status as StatusEvento,
    observacoes: linha.observacoes,
    primeiraData: linha.primeira_data,
    buscaTexto: '',
    auditoria: {
      criadoPor: '',
      criadoEm: linha.criado_em,
      atualizadoPor: '',
      atualizadoEm: linha.atualizado_em,
    },
    interdicaoVia: linha.interdicao_via,
    bairrosChave: linha.bairros_chave ?? [],
  }
}

async function idsComOcorrencia(inicio: DataISO, fim: DataISO): Promise<string[]> {
  const ids = new Set<string>()
  const LOTE = 1000
  let de = 0
  while (true) {
    const { data, error } = await supabase
      .from('evento_ocorrencias')
      .select('evento_id')
      .gte('data', inicio)
      .lte('data', fim)
      .range(de, de + LOTE - 1)
    if (error !== null) throw new Error(`Falha ao consultar ocorrências: ${error.message}`)
    const linhas = (data ?? []) as { evento_id: string }[]
    if (linhas.length === 0) break
    for (const l of linhas) ids.add(l.evento_id)
    if (linhas.length < LOTE) break
    de += LOTE
  }
  return [...ids]
}

async function eventosPorIds(ids: readonly string[]): Promise<Evento[]> {
  const eventos: Evento[] = []
  const TAMANHO = 500
  for (let de = 0; de < ids.length; de += TAMANHO) {
    const fatia = ids.slice(de, de + TAMANHO)
    const { data, error } = await supabase
      .from('eventos')
      .select(COLUNAS)
      .in('id', fatia)
    if (error !== null) throw new Error(`Falha ao carregar eventos: ${error.message}`)
    for (const linha of (data ?? []) as unknown as LinhaEventoDb[]) eventos.push(converterEvento(linha))
  }
  return eventos
}

async function ocorrenciasPorIds(ids: readonly string[]): Promise<Map<string, Ocorrencia[]>> {
  const mapa = new Map<string, Ocorrencia[]>()
  const TAMANHO = 500
  for (let de = 0; de < ids.length; de += TAMANHO) {
    const fatia = ids.slice(de, de + TAMANHO)
    const { data, error } = await supabase
      .from('evento_ocorrencias')
      .select('evento_id, data, inicio, fim')
      .in('evento_id', fatia)
    if (error !== null) throw new Error(`Falha ao carregar ocorrências: ${error.message}`)
    for (const linha of (data ?? []) as {
      evento_id: string
      data: string
      inicio: string
      fim: string
    }[]) {
      // As colunas são timestamptz: converte para minutos relativos ao dia da
      // ocorrência (fim pode passar de 1440 quando cruza a meia-noite).
      const lista = mapa.get(linha.evento_id) ?? []
      lista.push({
        data: linha.data,
        horario: horarioDeTimestamps(linha.data, linha.inicio, linha.fim),
      })
      mapa.set(linha.evento_id, lista)
    }
  }
  return mapa
}

/** Catálogo de tipos de espaço (RT-4 e prévia da linha de rascunho, RF-2.3). */
import type { TipoEspaco } from '@/types/catalogo'

export type { TipoEspaco }

interface LinhaTipoEspaco {
  readonly id: string
  readonly nome: string
  readonly palavras_chave: readonly string[]
}

export async function carregarTiposEspaco(): Promise<readonly TipoEspaco[]> {
  const { data, error } = await supabase
    .from('tipos_espaco')
    .select('id, nome, palavras_chave')
    .order('nome')
  if (error !== null) throw new Error(`Falha ao carregar tipos de espaço: ${error.message}`)
  const linhas: readonly LinhaTipoEspaco[] = data ?? []
  return linhas.map((linha) => ({
    id: linha.id,
    nome: linha.nome,
    palavrasChave: linha.palavras_chave.map((palavra) => chaveComparacao(palavra)),
  }))
}

/** Último dia do mês em ISO. */
export function ultimoDiaDoMes(ano: number, mes: number): DataISO {
  return new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10)
}

/**
 * Eventos cuja ocorrência do último dia do mês anterior termina depois da
 * meia-noite: eles aparecem no dia 1 do mês (seção 6.6). O intervalo é
 * semiaberto, então um término exatamente às 00:00 não conta.
 */
async function idsQueContinuamPara(primeiroDia: DataISO): Promise<string[]> {
  const anterior = adicionarDias(primeiroDia, -1)
  const meiaNoite = instanteParaTimestamp(diasDesdeEpoca(primeiroDia) * 1440)
  const { data, error } = await supabase
    .from('evento_ocorrencias')
    .select('evento_id')
    .eq('data', anterior)
    .gt('fim', meiaNoite)
  if (error !== null) throw new Error(`Falha ao consultar continuações: ${error.message}`)
  return [...new Set(((data ?? []) as { evento_id: string }[]).map((l) => l.evento_id))]
}

/**
 * Eventos com alguma ocorrência no mês (RF-2.1), incluindo os que começam no
 * dia anterior e continuam para dentro do mês (RF-1.2).
 */
export async function carregarEventosDoMes(ano: number, mes: number): Promise<EventosDoMes> {
  const prefixo = `${ano}-${String(mes).padStart(2, '0')}-`
  const inicio = `${prefixo}01`
  const fim = ultimoDiaDoMes(ano, mes)

  const [idsNoMes, idsContinuam] = await Promise.all([
    idsComOcorrencia(inicio, fim),
    idsQueContinuamPara(inicio),
  ])
  const ids = [...new Set([...idsNoMes, ...idsContinuam])]
  if (ids.length === 0) return { eventos: [], ocorrencias: new Map() }

  const [eventos, ocorrencias] = await Promise.all([
    eventosPorIds(ids),
    ocorrenciasPorIds(ids),
  ])
  return { eventos, ocorrencias }
}

/**
 * Eventos que têm ocorrência em qualquer dia do período, sem filtrar status.
 * Considera também ocorrências iniciadas no dia anterior e que avançam até
 * o primeiro dia do intervalo.
 */
async function idsDoPeriodo(
  inicio: DataISO,
  fim: DataISO,
): Promise<string[]> {
  if (inicio > fim) throw new Error('A data inicial deve ser anterior ou igual à data final.')

  const [idsNoPeriodo, idsContinuam] = await Promise.all([
    idsComOcorrencia(inicio, fim),
    idsQueContinuamPara(inicio),
  ])
  return [...new Set([...idsNoPeriodo, ...idsContinuam])]
}

export async function carregarEventosDoPeriodo(
  inicio: DataISO,
  fim: DataISO,
): Promise<readonly Evento[]> {
  const ids = await idsDoPeriodo(inicio, fim)
  if (ids.length === 0) return []
  return eventosPorIds(ids)
}

/** Eventos e ocorrências do período, preservando o detalhe das datas tocadas. */
export async function carregarDadosDoPeriodo(
  inicio: DataISO,
  fim: DataISO,
): Promise<EventosDoMes> {
  const ids = await idsDoPeriodo(inicio, fim)
  if (ids.length === 0) return { eventos: [], ocorrencias: new Map() }
  const [eventos, ocorrencias] = await Promise.all([
    eventosPorIds(ids),
    ocorrenciasPorIds(ids),
  ])
  return { eventos, ocorrencias }
}

/**
 * Eventos de um responsável/contribuinte (todas as ocorrências), para a
 * tabela aberta ao clicar em um contribuinte no dashboard tributário. A
 * filtragem pelo recorte global do dashboard é feita no composable; aqui a
 * consulta já restringe ao responsável exato e ignora excluídos logicamente.
 */
export async function carregarEventosDoResponsavel(responsavel: string): Promise<EventosDoMes> {
  const { data, error } = await supabase
    .from('eventos')
    .select(COLUNAS)
    .eq('responsavel', responsavel)
    .is('excluido_em', null)
    .order('primeira_data', { ascending: true, nullsFirst: false })
    .order('horario_padrao_inicio_min', { ascending: true, nullsFirst: false })
    .limit(1000)
  if (error !== null) throw new Error(`Falha ao carregar eventos do contribuinte: ${error.message}`)
  const eventos = ((data ?? []) as unknown as LinhaEventoDb[]).map(converterEvento)
  const ocorrencias = await ocorrenciasPorIds(eventos.map((evento) => evento.id))
  return { eventos, ocorrencias }
}

/**
 * Um evento pelo id (kanban RF-4.2): o card carrega um resumo; o modal de
 * detalhe precisa do evento completo, que pode não estar no cache do mês
 * quando a primeira ocorrência é de outro mês.
 */
export async function carregarEvento(id: string): Promise<Evento> {
  const { data, error } = await supabase.from('eventos').select(COLUNAS).eq('id', id).single()
  if (error !== null) throw new Error(`Falha ao carregar o evento: ${error.message}`)
  return converterEvento(data as unknown as LinhaEventoDb)
}

/**
 * Eventos de todos os períodos (escopo "Todos"): sem termos, devolve a lista
 * completa; com termos, usa o texto de busca derivado com índice trigram.
 * Cada termo casa por trecho; os termos combinam por E lógico.
 */
export async function buscarEmTodos(termos: readonly string[]): Promise<readonly Evento[]> {
  let consulta = supabase
    .from('eventos')
    .select(COLUNAS)
    .is('excluido_em', null)
  for (const termo of termos) {
    // `busca_texto` é gravado em minúsculo e sem acentos pelo banco; o termo
    // precisa da mesma forma para casar "jaraguá" com "jaragua".
    const escapado = normalizeText(termo).replace(/[%_\\]/gu, ' ')
    if (escapado.length === 0) continue
    consulta = consulta.ilike('busca_texto', `%${escapado}%`)
  }
  const { data, error } = await consulta
    .order('primeira_data', { ascending: true, nullsFirst: false })
    .order('horario_padrao_inicio_min', { ascending: true, nullsFirst: false })
    .limit(1000)
  if (error !== null) throw new Error(`Falha na busca: ${error.message}`)
  return ((data ?? []) as unknown as LinhaEventoDb[]).map(converterEvento)
}

/** Anos que têm eventos, mais o ano corrente (RF-G5). */
export async function anosDisponiveis(): Promise<readonly number[]> {
  const { data } = await supabase
    .from('eventos')
    .select('primeira_data')
    .order('primeira_data', { ascending: true, nullsFirst: false })
    .limit(1)
  const { data: maxima } = await supabase
    .from('eventos')
    .select('primeira_data')
    .order('primeira_data', { ascending: false, nullsFirst: false })
    .limit(1)
  const anoCorrente = new Date().getFullYear()
  const minimaLinha = (data ?? []) as { primeira_data: string | null }[]
  const maximaLinha = (maxima ?? []) as { primeira_data: string | null }[]
  const textoMin = minimaLinha[0]?.primeira_data
  const textoMax = maximaLinha[0]?.primeira_data
  const anoMin = textoMin !== undefined && textoMin !== null ? Number(textoMin.slice(0, 4)) : anoCorrente
  const anoMax = textoMax !== undefined && textoMax !== null ? Number(textoMax.slice(0, 4)) : anoCorrente
  const anos: number[] = []
  for (let a = Math.min(anoMin, anoCorrente); a <= Math.max(anoMax, anoCorrente); a += 1) anos.push(a)
  return anos
}

/** Primeira data do evento dentro do mês, em dias desde a época (para ordenar). */
export function primeiraDataNoMes(
  ocorrencias: readonly { readonly data: DataISO }[],
  prefixoMes: string,
): Instante | null {
  let menor: number | null = null
  for (const o of ocorrencias) {
    if (!o.data.startsWith(prefixoMes)) continue
    const dias = diasDesdeEpoca(o.data)
    if (menor === null || dias < menor) menor = dias
  }
  return menor
}
