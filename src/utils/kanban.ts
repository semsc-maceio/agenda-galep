import { ORDEM_GRAVIDADE_CONFLITO, type StatusEvento } from '@/types/evento'
import type { GrupoConflito } from '@/types/conflito'
import {
  COLUNAS_KANBAN,
  type CardKanban,
  type ColunaKanban,
  type ContadoresKanban,
  type FiltrosKanban,
  type RaiaKanban,
} from '@/types/kanban'
import type { IntervaloAbsoluto, Instante } from '@/types/tempo'
import { deInstante } from '@/utils/datas'
import { formatarDataBR } from '@/utils/formatacao'
import { bairrosDoTexto, chaveComparacao, normalizeText } from '@/utils/normalizacao'
import { separarTermos } from '@/utils/tabela'

/**
 * Funções puras do kanban de conflitos (seção 7.6): montagem das raias,
 * distribuição dos cards por coluna, filtros, busca e contadores (RF-4.1 a
 * RF-4.7). Nenhuma consulta acontece aqui — o banco entrega os grupos.
 */

/** Texto do bloco em conflito (RF-4.2): um dia ou um intervalo com À. */
export function textoDoBloco(inicio: Instante, fim: Instante): string {
  const da = deInstante(inicio).data
  const ate = deInstante(Math.max(fim - 1, inicio)).data
  return da === ate ? formatarDataBR(da) : `${formatarDataBR(da)} À ${formatarDataBR(ate)}`
}

/** Identificador estável de uma raia: local + janela. */
export function idDaRaia(grupo: GrupoConflito): string {
  const inicio = deInstante(grupo.janela.inicio).data
  const fim = deInstante(grupo.janela.fim).data
  return `${grupo.chaveLocal}|${inicio}|${fim}`
}

/** Blocos de ocupação de um evento dentro do grupo, em ordem cronológica. */
function blocosDoEvento(grupo: GrupoConflito, eventoId: string): readonly IntervaloAbsoluto[] {
  return grupo.blocos
    .filter((b) => b.eventoId === eventoId)
    .map((b) => b.bloco)
    .sort((a, b) => a.inicio - b.inicio)
}

/** Bloco destacado no card (RF-4.2): o primeiro bloco do evento no grupo. */
export function blocoDoEvento(grupo: GrupoConflito, eventoId: string): IntervaloAbsoluto | null {
  const blocos = blocosDoEvento(grupo, eventoId)
  return blocos[0] ?? null
}

/** Dois intervalos semiabertos [início, fim) se sobrepõem. */
function sobrepoe(a: IntervaloAbsoluto, b: IntervaloAbsoluto): boolean {
  return a.inicio < b.fim && b.inicio < a.fim
}

/**
 * O grupo ainda é um conflito (RF-4.4): existem dois ou mais eventos ativos
 * (Pendente/Autorizado) com blocos sobrepostos. Ao mover o último card que
 * causava a disputa, a raia passa a exibir "Resolvida" sem nova consulta.
 */
export function grupoResolvido(grupo: GrupoConflito): boolean {
  const ativos = grupo.eventos.filter(
    (e) => e.status === 'PENDENTE' || e.status === 'AUTORIZADO',
  )
  if (ativos.length < 2) return true
  for (let i = 0; i < ativos.length; i += 1) {
    for (let j = i + 1; j < ativos.length; j += 1) {
      const ai = ativos[i]?.id
      const aj = ativos[j]?.id
      if (ai === undefined || aj === undefined) continue
      for (const blocoA of blocosDoEvento(grupo, ai)) {
        for (const blocoB of blocosDoEvento(grupo, aj)) {
          if (sobrepoe(blocoA, blocoB)) return false
        }
      }
    }
  }
  return true
}

/** Monta as raias (RF-4.1): grupos em conflito + snapshots resolvidos, ordenadas por gravidade e início. */
export function montarRaias(
  grupos: readonly GrupoConflito[],
  resolvidas: ReadonlyMap<string, GrupoConflito>,
): readonly RaiaKanban[] {
  const emConflito: RaiaKanban[] = grupos
    .filter((grupo) => !resolvidas.has(idDaRaia(grupo)))
    .map((grupo) => ({ id: idDaRaia(grupo), grupo, resolvida: false }))
  const snapshots: RaiaKanban[] = [...resolvidas.values()].map((grupo) => ({
    id: idDaRaia(grupo),
    grupo,
    resolvida: true,
  }))
  const todas = [...emConflito, ...snapshots]
  return todas.sort((a, b) => {
    const gravidade =
      ORDEM_GRAVIDADE_CONFLITO[a.grupo.tipo] - ORDEM_GRAVIDADE_CONFLITO[b.grupo.tipo]
    if (gravidade !== 0) return gravidade
    if (a.grupo.janela.inicio !== b.grupo.janela.inicio) {
      return a.grupo.janela.inicio - b.grupo.janela.inicio
    }
    return a.grupo.chaveLocal.localeCompare(b.grupo.chaveLocal)
  })
}

/** Distribui os eventos do grupo nas quatro colunas (RF-4.2). */
export function colunasDaRaia(raia: RaiaKanban): Readonly<Record<ColunaKanban, readonly CardKanban[]>> {
  const colunas: Record<ColunaKanban, CardKanban[]> = {
    PENDENTE: [],
    AUTORIZADO: [],
    INDEFERIDO: [],
    DESISTENTE: [],
  }
  for (const evento of raia.grupo.eventos) {
    const coluna = COLUNAS_KANBAN.find((c) => c === evento.status)
    if (coluna === undefined) continue // IRREGULAR não tem coluna própria
    const bloco = blocoDoEvento(raia.grupo, evento.id)
    if (bloco === null) continue
    colunas[coluna].push({ evento, bloco })
  }
  for (const coluna of COLUNAS_KANBAN) {
    colunas[coluna].sort(
      (a, b) =>
        a.bloco.inicio - b.bloco.inicio ||
        a.evento.numeroProcesso.localeCompare(b.evento.numeroProcesso),
    )
  }
  return colunas
}

/** Texto da janela no cabeçalho da raia (RF-4.1). */
export function textoDaJanela(grupo: GrupoConflito): string {
  return textoDoBloco(grupo.janela.inicio, grupo.janela.fim)
}

/** true quando algum card do grupo passa nos filtros por evento (RF-4.6). */
function grupoPassaPorEvento(
  grupo: GrupoConflito,
  filtros: FiltrosKanban,
  tipoEspacoPorEvento: ReadonlyMap<string, string>,
): boolean {
  if (
    filtros.naturezaId === '' &&
    filtros.tipoEspacoId === '' &&
    filtros.grandePorte === null
  ) {
    return true
  }
  return grupo.eventos.some((evento) => {
    if (filtros.naturezaId !== '' && evento.naturezaId !== filtros.naturezaId) return false
    if (filtros.grandePorte === true && !evento.grandePorte) return false
    if (filtros.tipoEspacoId !== '') {
      const tipo = tipoEspacoPorEvento.get(evento.id) ?? ''
      if (tipo !== filtros.tipoEspacoId) return false
    }
    return true
  })
}

/** Aplica bairro, natureza, tipo de espaço, grande porte e situação (RF-4.6). */
export function filtrarRaias(
  raias: readonly RaiaKanban[],
  filtros: FiltrosKanban,
  tipoEspacoPorEvento: ReadonlyMap<string, string>,
): readonly RaiaKanban[] {
  const semFiltro =
    filtros.bairro === '' &&
    filtros.naturezaId === '' &&
    filtros.tipoEspacoId === '' &&
    filtros.grandePorte === null &&
    filtros.situacao === 'TODOS'
  if (semFiltro) return raias
  return raias.filter((raia) => {
    if (filtros.situacao === 'EM_CONFLITO' && raia.resolvida) return false
    if (filtros.situacao === 'RESOLVIDOS' && !raia.resolvida) return false
    // Um trajeto pode listar vários bairros: o filtro casa com qualquer um.
    if (
      filtros.bairro !== ''
      && !bairrosDoTexto(raia.grupo.bairroTexto).includes(chaveComparacao(filtros.bairro))
    ) {
      return false
    }
    return grupoPassaPorEvento(raia.grupo, filtros, tipoEspacoPorEvento)
  })
}

/** Textos pesquisáveis de um grupo (RF-4.6): nº, nome, responsável, local, bairro, horários. */
export function textosDoGrupo(grupo: GrupoConflito): readonly string[] {
  const textos: string[] = [
    grupo.chaveLocal,
    grupo.localExibivel,
    grupo.bairroTexto,
  ]
  for (const evento of grupo.eventos) {
    textos.push(
      evento.numeroProcesso,
      evento.nomeEvento,
      evento.responsavel,
      evento.horarioTexto,
      evento.bairroTexto,
    )
  }
  return textos
}

/** Busca com E-lógico sobre os textos do grupo (RF-4.6). */
export function buscarRaias(
  raias: readonly RaiaKanban[],
  busca: string,
): readonly RaiaKanban[] {
  const termos = separarTermos(busca)
  if (termos.length === 0) return raias
  return raias.filter((raia) => {
    const chaves = textosDoGrupo(raia.grupo).map(normalizeText)
    return termos.every((termo) => {
      const chaveTermo = normalizeText(termo)
      return chaves.some((chave) => chave.includes(chaveTermo))
    })
  })
}

/** Contadores da barra (RF-4.6), sobre as raias já filtradas. */
export function contadoresKanban(raias: readonly RaiaKanban[]): ContadoresKanban {
  const contadores: ContadoresKanban = {
    critico: 0,
    atencao: 0,
    cotacao: 0,
    resolvidos: 0,
  }
  for (const raia of raias) {
    if (raia.resolvida) contadores.resolvidos += 1
    if (raia.grupo.tipo === 'CRITICO') contadores.critico += 1
    else if (raia.grupo.tipo === 'ATENCAO') contadores.atencao += 1
    else contadores.cotacao += 1
  }
  return contadores
}

/** Etiquetas das colunas (RF-4.2). */
export const ROTULOS_COLUNA: Readonly<Record<ColunaKanban, string>> = {
  PENDENTE: 'Pendente',
  AUTORIZADO: 'Autorizado',
  INDEFERIDO: 'Indeferido',
  DESISTENTE: 'Desistente',
}

/** Etiquetas dos tipos de conflito (seção 7.6). */
export const ROTULOS_TIPO_CONFLITO: Readonly<Record<string, string>> = {
  CRITICO: 'Crítico',
  ATENCAO: 'Atenção',
  COTACAO_MULTIPLA: 'Cotação múltipla',
}

/** Resumo do conflito de um evento, para os indicadores das outras telas (RF-4.8). */
export interface ConflitoDoEvento {
  readonly tipo: GrupoConflito['tipo']
  readonly rotulo: string
  /** Identificador da raia no kanban, para abrir já filtrado no grupo. */
  readonly raiaId: string
}

/**
 * Índice evento → conflito (RF-4.8): a partir dos grupos detectados, diz
 * para cada evento qual é o tipo do seu conflito e em qual raia do kanban
 * ele está. Um evento participa de um único grupo por período (os grupos
 * não se cruzam), então o último grupo que o contém vale.
 */
export function indiceDeConflitos(
  grupos: readonly GrupoConflito[],
): ReadonlyMap<string, ConflitoDoEvento> {
  const indice = new Map<string, ConflitoDoEvento>()
  for (const grupo of grupos) {
    const raiaId = idDaRaia(grupo)
    for (const evento of grupo.eventos) {
      indice.set(evento.id, {
        tipo: grupo.tipo,
        rotulo: ROTULOS_TIPO_CONFLITO[grupo.tipo] ?? '',
        raiaId,
      })
    }
  }
  return indice
}

/**
 * Destinos de movimento de um card (RF-4.3): todas as colunas exceto a atual.
 */
export function destinosDe(status: StatusEvento): readonly ColunaKanban[] {
  return COLUNAS_KANBAN.filter((coluna) => coluna !== status)
}
