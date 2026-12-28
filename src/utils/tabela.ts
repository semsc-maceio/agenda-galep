import type {
  DirecaoOrdenacao,
  FiltroRascunho,
  FiltrosEvento,
  LinhaTabela,
} from '@/types/tabela'
import { ORDEM_STATUS } from '@/types/evento'
import type { StatusEvento } from '@/types/evento'
import type { DataISO } from '@/types/tempo'
import { bairrosDoTexto, chaveComparacao, normalizeText, semAcentos } from './normalizacao'

/**
 * Módulo de dados do componente de tabela (seção 8): ordenação (RT-3),
 * filtros (RT-4), busca global com destaque (8.3) e paginação (RT-2).
 * Funções puras — os testes cobrem as regras sem montar componentes.
 */

export interface OrdenacaoTabela {
  readonly chave: string
  readonly direcao: DirecaoOrdenacao
}

// ---------------------------------------------------------------------------
// Ordenação (RT-3)
// ---------------------------------------------------------------------------

function textoMenor(a: string, b: string): number {
  return chaveComparacao(a).localeCompare(chaveComparacao(b), 'pt-BR')
}

/** Vazios sempre por último, crescente ou decrescente. */
function comparar(
  a: string | number | null,
  b: string | number | null,
  texto: boolean,
  fator: number,
): number {
  // Vazios sempre por último, crescente ou decrescente (fora do fator).
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  if (texto) {
    if (typeof a !== 'string' || typeof b !== 'string') return 0
    return textoMenor(a, b) * fator
  }
  return (Number(a) - Number(b)) * fator
}

/** Ordena o conjunto inteiro (não só a página visível), sem mutar a entrada. */
export function ordenarLinhas<T>(
  linhas: readonly LinhaTabela<T>[],
  coluna: { readonly tipoOrdenacao: 'TEXTO' | 'NUMERO' | 'DATA' | 'STATUS'; readonly valorOrdenacao: (linha: LinhaTabela<T>) => string | number | null } | undefined,
  direcao: DirecaoOrdenacao,
): readonly LinhaTabela<T>[] {
  if (coluna === undefined || direcao === 'NENHUMA') return linhas
  const fator = direcao === 'DECRESCENTE' ? -1 : 1
  return [...linhas].sort((a, b) => {
    const va = coluna.valorOrdenacao(a)
    const vb = coluna.valorOrdenacao(b)
    if (coluna.tipoOrdenacao === 'STATUS') {
      const sa = a.item as unknown as { status: StatusEvento }
      const sb = b.item as unknown as { status: StatusEvento }
      const delta = (ORDEM_STATUS[sa.status] - ORDEM_STATUS[sb.status]) * fator
      return delta !== 0 ? delta : comparar(va, vb, false, fator)
    }
    return comparar(va, vb, coluna.tipoOrdenacao === 'TEXTO', fator)
  })
}

// ---------------------------------------------------------------------------
// Filtros (RT-4): grupos combinam por E, opções dentro do grupo por OU
// ---------------------------------------------------------------------------

export function filtrarEventos<Item extends {
  readonly status: StatusEvento
  readonly naturezaId: string
  readonly tipoEspacoId: string | null
  readonly grandePorte: boolean
  readonly interdicaoVia?: boolean
  readonly bairroId?: string | null
  readonly bairroTexto?: string
}>(
  linhas: readonly LinhaTabela<Item>[],
  filtros: FiltrosEvento,
): readonly LinhaTabela<Item>[] {
  const statusAtivo = filtros.status.length > 0
  const naturezaAtiva = filtros.naturezaIds.length > 0
  const tipoAtivo = filtros.tipoEspacoIds.length > 0
  const porteAtivo = filtros.grandePorte !== null
  const interdicaoAtiva = filtros.interdicaoVia === true
  const bairroAtivo = filtros.bairroIds.length > 0

  return linhas.filter((linha) => {
    const evento = linha.item
    if (statusAtivo && !filtros.status.includes(evento.status)) return false
    if (naturezaAtiva && !filtros.naturezaIds.includes(evento.naturezaId)) return false
    if (tipoAtivo && !filtros.tipoEspacoIds.includes(evento.tipoEspacoId ?? '')) return false
    if (porteAtivo && evento.grandePorte !== filtros.grandePorte) return false
    if (interdicaoAtiva && evento.interdicaoVia !== true) return false
    if (bairroAtivo) {
      const bairroIdIgual =
        evento.bairroId !== null && filtros.bairroIds.includes(evento.bairroId as string)
      if (bairroIdIgual) return true
      // Fallback: casar pelo texto do bairro (eventos importados sem bairroId
      // preenchido) ou por qualquer bairro de um trajeto com vários bairros.
      const chavesBairroEvento = bairrosDoTexto(evento.bairroTexto ?? '')
      const bairroTextoIgual = filtros.bairroIds.some((id) =>
        chavesBairroEvento.includes(chaveComparacao(id)),
      )
      if (!bairroTextoIgual) return false
    }
    return true
  })
}

/** Tem algum filtro ativo? (botão "Limpar filtros") */
export function temFiltroAtivo(filtros: FiltrosEvento): boolean {
  return (
    filtros.status.length > 0 ||
    filtros.naturezaIds.length > 0 ||
    filtros.tipoEspacoIds.length > 0 ||
    filtros.grandePorte !== null ||
    filtros.interdicaoVia === true ||
    filtros.bairroIds.length > 0
  )
}

// ---------------------------------------------------------------------------
// Filtro progressivo do rascunho (RF-2.3)
// ---------------------------------------------------------------------------

/**
 * Estreita a tabela conforme a linha de rascunho é preenchida: com período
 * digitado, fica só nos eventos que caem nas datas do rascunho; quando o
 * bairro entra e a prévia de conflitos responde, estreita para os eventos
 * apontados (mesmo bairro ou local parecido). Não muta a entrada.
 */
export function filtrarPorRascunho<Item extends { readonly id: string }>(
  linhas: readonly LinhaTabela<Item>[],
  filtro: FiltroRascunho,
  datasDoEvento: (evento: Item) => readonly DataISO[],
): readonly LinhaTabela<Item>[] {
  if (filtro.fase === 'NENHUMA') return linhas
  if (filtro.fase === 'LOCAL') {
    const ids = filtro.ids
    if (ids === null) return linhas
    return linhas.filter((linha) => ids.has(linha.item.id))
  }
  const { de, ate } = filtro
  if (de === null || ate === null) return linhas
  return linhas.filter((linha) =>
    datasDoEvento(linha.item).some((data) => data >= de && data <= ate),
  )
}

/** Assinatura estável do filtro (reinício de página e retomada do aviso). */
export function assinaturaFiltroRascunho(filtro: FiltroRascunho): string {
  const ids = filtro.ids === null ? '' : [...filtro.ids].sort().join(',')
  return `${filtro.fase}|${filtro.de ?? ''}|${filtro.ate ?? ''}|${ids}`
}

// ---------------------------------------------------------------------------
// Busca global (8.3): todos os termos em qualquer coluna (E lógico)
// ---------------------------------------------------------------------------

export interface LinhasEncontradas<T> {
  readonly linhas: readonly LinhaTabela<T>[]
  /** Casos em que a correspondência está só nas observações (8.3). */
  readonly nasObservacoes: ReadonlySet<T>
}

export function buscarLinhas<T>(
  linhas: readonly LinhaTabela<T>[],
  termos: readonly string[],
  textoDe: (linha: LinhaTabela<T>) => readonly string[],
  observacoesDe: (linha: LinhaTabela<T>) => string,
): LinhasEncontradas<T> {
  if (termos.length === 0) {
    return { linhas, nasObservacoes: new Set() }
  }
  const nasObservacoes = new Set<T>()
  const resultado = linhas.filter((linha) => {
    const textos = textoDe(linha).map(normalizeText)
    const casou = termos.every((termo) => {
      const chave = normalizeText(termo)
      if (chave.length === 0) return true
      if (textos.some((t) => t.includes(chave))) return true
      // Casou apenas nas observações: marca o indicador "nas observações".
      if (normalizeText(observacoesDe(linha)).includes(chave)) {
        nasObservacoes.add(linha.item)
        return true
      }
      return false
    })
    return casou
  })
  return { linhas: resultado, nasObservacoes }
}

/**
 * Separa o texto digitado por espaços e normaliza cada termo (minúsculo e sem
 * acentos). Assim a busca client-side, a busca no servidor e o destaque usam
 * exatamente a mesma forma de comparação.
 */
export function separarTermos(busca: string): readonly string[] {
  return busca
    .split(/\s+/u)
    .map(normalizeText)
    .filter((t) => t.length > 0)
}

// ---------------------------------------------------------------------------
// Destaque do trecho casado (8.3), ignorando caixa e acentos
// ---------------------------------------------------------------------------

export interface SegmentoTexto {
  readonly texto: string
  readonly destacado: boolean
}

/** Índice no texto original onde o termo casa (ignorando caixa e acentos). */
export function encontrarTrecho(texto: string, termo: string, desde = 0): number {
  if (termo.length === 0) return -1
  const alvo = mapaNormalizado(texto)
  const busca = mapaNormalizado(termo).normalizado
  if (busca.length === 0) return -1
  const posicao = alvo.normalizado.indexOf(busca, desdeNormalizado(alvo, desde))
  return posicao < 0 ? -1 : (alvo.origem[posicao] ?? -1)
}

function desdeNormalizado(mapa: { normalizado: string; origem: readonly number[] }, desde: number): number {
  const pos = mapa.origem.findIndex((o) => o >= desde)
  return pos < 0 ? mapa.normalizado.length : pos
}

/** Normaliza caractere a caractere, guardando o índice de origem de cada letra. */
function mapaNormalizado(texto: string): { normalizado: string; origem: number[] } {
  const origem: number[] = []
  let normalizado = ''
  let cursor = 0
  for (const caractere of texto) {
    const base = semAcentos(caractere).toUpperCase()
    for (let i = 0; i < base.length; i += 1) origem.push(cursor)
    normalizado += base
    cursor += caractere.length
  }
  return { normalizado, origem }
}

/** Divide o texto em segmentos, destacando cada ocorrência de qualquer termo. */
export function destacar(texto: string, termos: readonly string[]): readonly SegmentoTexto[] {
  const segmentos: SegmentoTexto[] = []
  let inicio = 0
  while (inicio < texto.length && segmentos.length < 50) {
    let melhor = -1
    let termoMelhor = ''
    for (const termo of termos) {
      const pos = encontrarTrecho(texto, termo, inicio)
      if (pos >= 0 && (melhor < 0 || pos < melhor)) {
        melhor = pos
        termoMelhor = termo
      }
    }
    if (melhor < 0) break
    if (melhor > inicio) segmentos.push({ texto: texto.slice(inicio, melhor), destacado: false })
    segmentos.push({ texto: texto.slice(melhor, melhor + termoMelhor.length), destacado: true })
    inicio = melhor + termoMelhor.length
  }
  if (inicio < texto.length) segmentos.push({ texto: texto.slice(inicio), destacado: false })
  if (segmentos.length === 0) segmentos.push({ texto, destacado: false })
  return segmentos
}

// ---------------------------------------------------------------------------
// Paginação (RT-2): exatamente 15 por página
// ---------------------------------------------------------------------------

export const POR_PAGINA = 15

export function paginar<T>(
  linhas: readonly LinhaTabela<T>[],
  pagina: number,
): { readonly linhas: readonly LinhaTabela<T>[]; readonly totalPaginas: number; readonly pagina: number } {
  const totalPaginas = Math.max(1, Math.ceil(linhas.length / POR_PAGINA))
  const paginaAtual = Math.min(Math.max(1, pagina), totalPaginas)
  const de = (paginaAtual - 1) * POR_PAGINA
  return { linhas: linhas.slice(de, de + POR_PAGINA), totalPaginas, pagina: paginaAtual }
}

/** "Mostrando X–Y de N" (RT-2). */
export function textoMostrando(total: number, pagina: number): string {
  if (total === 0) return 'Mostrando 0 de 0'
  const de = (pagina - 1) * POR_PAGINA + 1
  const ate = Math.min(pagina * POR_PAGINA, total)
  return `Mostrando ${de}–${ate} de ${total}`
}
