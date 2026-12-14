/**
 * Utilitários para carregamento e renderização de vias com interdição (Marco 19).
 * Carregamento lazy por bairro, cache com invalidação negativa, cancelamento
 * de requisições obsoletas (anti-stale) e lookup O(1) de vias interditadas.
 */

import type { Feature, FeatureCollection, LineString, MultiLineString } from 'geojson'

/** Cache em memória: chave = slug do bairro, valor = FeatureCollection ou null (404 cacheado). */
export const cacheVias = new Map<string, FeatureCollection | null>()

/**
 * Requisições em andamento por slug. Evita disparar dois `fetch` para o mesmo
 * bairro quando o mapa atualiza contagens/filtros em sequência. O sinal é
 * guardado junto para que uma requisição abortada não seja reutilizada por
 * uma geração nova.
 */
const requisicoesVias = new Map<string, {
  readonly promise: Promise<FeatureCollection | null>
  readonly signal: AbortSignal
}>()

/** Índice opcional via → bairros, gerado junto com os arquivos de vias. */
let cacheIndiceVias: Record<string, readonly string[]> | null = null
/** Marca que o índice já foi tentado (positivo ou 404/erro) — cache negativo. */
let indiceCarregado = false
/** Requisição do índice em andamento, compartilhada entre chamadas concorrentes. */
let indiceEmAndamento: Promise<Record<string, readonly string[]> | null> | null = null

/** Controle de geração para anti-stale: incrementa a cada novo ciclo de filtro. */
export let geracaoRequisicao = 0

/** Memoiza o conjunto de slugs do catálogo para validação O(1). */
const slugsPorCatalogo = new WeakMap<Set<string>, {
  readonly tamanho: number
  readonly slugs: Set<string>
}>()

/**
 * Normaliza a chave do bairro para slug de arquivo: minúsculas, sem acentos,
 * apenas a-z 0-9 e hífen.
 */
export function slugBairro(chave: string): string | null {
  if (!chave || typeof chave !== 'string') return null
  const slug = chave
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (!/^[a-z0-9-]+$/.test(slug)) return null
  return slug
}

/**
 * Valida se o slug é seguro e existe no catálogo de bairros conhecidos.
 * O conjunto de slugs é memoizado por catálogo: a checagem vira O(1) depois
 * da primeira chamada e continua correta se o catálogo crescer.
 */
export function validarSlugBairro(slug: string, bairrosCatalogo: Set<string>): boolean {
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) return false

  let entrada = slugsPorCatalogo.get(bairrosCatalogo)
  if (!entrada || entrada.tamanho !== bairrosCatalogo.size) {
    const slugs = new Set<string>()
    for (const chave of bairrosCatalogo) {
      const chaveSlug = slugBairro(chave)
      if (chaveSlug) slugs.add(chaveSlug)
    }
    entrada = { tamanho: bairrosCatalogo.size, slugs }
    slugsPorCatalogo.set(bairrosCatalogo, entrada)
  }

  return entrada.slugs.has(slug)
}

/** Monta a URL estrita same-origin para o arquivo de vias do bairro. */
export function urlViasBairro(slug: string): string {
  return `/geo/vias/${slug}.json`
}

/** Monta a URL do índice de vias (mapa chave da via → bairros onde ela aparece). */
export function urlIndiceVias(): string {
  return '/geo/vias/index.json'
}

/**
 * Carrega o índice de vias uma única vez. O índice é opcional: se não existir
 * (ou falhar), o mapa continua funcionando apenas com os bairros que o RPC
 * informou. Ele serve para completar trajetos cuja rua está cadastrada em um
 * bairro que não veio no texto do evento (ex.: corrida que começa em outro
 * bairro).
 */
export async function carregarIndiceVias(
  signal: AbortSignal,
): Promise<Record<string, readonly string[]> | null> {
  // Cache positivo ou negativo: 404/erro não deve ser refeito a cada filtro.
  if (indiceCarregado) return cacheIndiceVias
  // Duas atualizações simultâneas compartilham o mesmo fetch.
  if (indiceEmAndamento) return indiceEmAndamento
  if (signal.aborted) return null

  const promessa = (async (): Promise<Record<string, readonly string[]> | null> => {
    try {
      const resp = await fetch(urlIndiceVias(), { signal, credentials: 'same-origin' })
      if (!resp || resp.status === 404 || !resp.ok) {
        indiceCarregado = true
        cacheIndiceVias = null
        return null
      }

      const data = (await resp.json()) as unknown
      if (typeof data !== 'object' || data === null || Array.isArray(data)) {
        indiceCarregado = true
        cacheIndiceVias = null
        return null
      }

      const indice: Record<string, readonly string[]> = {}
      for (const [chave, valor] of Object.entries(data)) {
        if (!Array.isArray(valor)) continue
        const bairros = valor.filter((item): item is string => typeof item === 'string' && item.length > 0)
        if (chave.length > 0 && bairros.length > 0) indice[chave] = bairros
      }

      cacheIndiceVias = indice
      indiceCarregado = true
      return indice
    } catch (e) {
      // Abortar não invalida o índice: a próxima geração tenta de novo.
      if (e instanceof DOMException && e.name === 'AbortError') return null
      // O índice é um complemento opcional; falhas não devem quebrar o mapa.
      indiceCarregado = true
      cacheIndiceVias = null
      return null
    }
  })()

  indiceEmAndamento = promessa
  try {
    return await promessa
  } finally {
    if (indiceEmAndamento === promessa) indiceEmAndamento = null
  }
}

/**
 * Carrega as vias de um bairro com fetch lazy, cache e abort.
 * Retorna null se 404 (cacheado como negativo) ou se abortado.
 * Lança erro para outros códigos de status (rede, 5xx) — não cacheia.
 */
export function carregarViasBairro(
  slug: string,
  signal: AbortSignal,
  bairrosCatalogo: Set<string>,
): Promise<FeatureCollection | null> {
  if (!validarSlugBairro(slug, bairrosCatalogo)) return Promise.resolve(null)

  // Cache positivo ou negativo (404)
  const cached = cacheVias.get(slug)
  if (cached !== undefined) return Promise.resolve(cached)

  // Deduplica requisições simultâneas. Se a requisição em andamento foi
  // abortada por uma geração nova, descarta o registro e busca de novo.
  const emAndamento = requisicoesVias.get(slug)
  if (emAndamento) {
    if (!emAndamento.signal.aborted) return emAndamento.promise
    requisicoesVias.delete(slug)
  }

  if (signal.aborted) return Promise.resolve(null)

  const url = urlViasBairro(slug)
  const registro: {
    promise: Promise<FeatureCollection | null>
    readonly signal: AbortSignal
  } = {
    promise: Promise.resolve(null),
    signal,
  }

  registro.promise = (async (): Promise<FeatureCollection | null> => {
    try {
      const resp = await fetch(url, { signal, credentials: 'same-origin' })
      // Se o fetch foi abortado, resp pode ser undefined (em testes) ou lançar AbortError
      if (!resp) {
        return null
      }
      if (resp.status === 404) {
        cacheVias.set(slug, null)
        return null
      }
      if (!resp.ok) {
        throw new Error(`Falha ao carregar vias: ${resp.status} ${resp.statusText}`)
      }
      const data = (await resp.json()) as FeatureCollection
      if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
        throw new Error('GeoJSON de vias inválido')
      }
      cacheVias.set(slug, data)
      return data
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return null
      // Não cacheia erros de rede/servidor para permitir retry
      throw e
    } finally {
      if (requisicoesVias.get(slug) === registro) requisicoesVias.delete(slug)
    }
  })()

  requisicoesVias.set(slug, registro)
  return registro.promise
}

/**
 * Cria um controle de geração + AbortController para cancelar requisições
 * antigas quando o filtro muda (anti-stale).
 * Uso:
 *   const { signal, novaGeracao } = criarControleGeracao()
 *   // ao mudar filtro:
 *   novaGeracao()
 *   // nas requisições, passar signal
 */
export function criarControleGeracao() {
  let controlador: AbortController | null = null

  function novaGeracao(): AbortSignal {
    controlador?.abort()
    controlador = new AbortController()
    geracaoRequisicao++
    return controlador.signal
  }

  function sinalAtual(): AbortSignal {
    if (!controlador) {
      controlador = new AbortController()
    }
    return controlador.signal
  }

  function cancelar(): void {
    controlador?.abort()
    controlador = null
  }

  return { novaGeracao, sinalAtual, cancelar }
}

const PREFIXOS_LOGRADOURO = new Set([
  'AVENIDA', 'RUA', 'TRAVESSA', 'PRACA', 'ALAMEDA', 'RODOVIA', 'ESTRADA',
  'JARDIM', 'CONJUNTO', 'VILA', 'LARGO', 'VIA', 'PASSAGEM', 'BECO',
  'PARQUE', 'POLO', 'SETOR',
])

/**
 * Títulos e patentes que costumam anteceder o nome do logradouro nas bases
 * oficiais, mas não aparecem no GeoJSON de vias (ex.: "AVENIDA DOUTOR ANTÔNIO
 * GOUVEIA" × "ANTONIO GOUVEIA").
 */
const TITULOS = new Set([
  'DOUTOR', 'DR', 'DRA', 'PROFESSOR', 'PROFESSORA', 'PROFA', 'PROF',
  'BRIGADEIRO', 'GENERAL', 'CORONEL', 'CEL', 'CAPITAO', 'TENENTE', 'TEN',
  'ENGENHEIRO', 'ENG', 'ARQUITETO', 'PADRE', 'FREI', 'DOM', 'MONSENHOR',
  'DELEGADO', 'INSPETOR', 'SARGENTO', 'SOLDADO', 'ALMIRANTE', 'MARECHAL',
  'COMENDADOR', 'SENADOR', 'DEPUTADO', 'GOVERNADOR', 'PREFEITO', 'VEREADOR',
])

/**
 * Descritores que podem fazer parte do nome oficial, mas não da chave usada
 * no GeoJSON (ex.: "AVENIDA INDUSTRIAL CÍCERO TOLEDO" × "CICERO TOLEDO").
 */
const DESCRITORES = new Set([
  'INDUSTRIAL', 'COMERCIAL', 'RESIDENCIAL', 'NOVA', 'NOVO', 'VELHA', 'VELHO',
  'ANTIGA', 'ANTIGO', 'PRINCIPAL', 'CENTRAL', 'MUNICIPAL', 'ESTADUAL',
  'FEDERAL', 'PROJETADA', 'PROJETADO',
])

/**
 * Conectivos que a base de vias às vezes omite no início do nome. O evento
 * pode vir como "RUA DO SOL" enquanto o GeoJSON guarda apenas "SOL"; sem
 * remover o conectivo a via nunca casa.
 */
const CONECTIVOS = new Set(['DE', 'DO', 'DA', 'DAS', 'DOS'])

/**
 * Normaliza uma chave de via para comparação: caixa alta, sem acentos,
 * pontuação removida e espaços simples. É a mesma normalização usada para
 * gerar a propriedade `chave` dos GeoJSONs de vias.
 */
export function normalizarChaveVia(chave: string): string {
  return chave
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .replace(/[.,;:()\-–/\\]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
}

/**
 * Variações da chave de local para casar a via com o evento:
 * - chave completa (ex.: "AVENIDA DUQUE DE CAXIAS 100")
 * - sem número final (ex.: "AVENIDA DUQUE DE CAXIAS")
 * - sem o prefixo de logradouro (ex.: "DUQUE DE CAXIAS")
 * - sem títulos/descritores iniciais (ex.: "DOUTOR ANTÔNIO GOUVEIA" →
 *   "ANTONIO GOUVEIA"; "INDUSTRIAL CÍCERO TOLEDO" → "CICERO TOLEDO").
 * - sem conectivos iniciais (ex.: "RUA DO SOL" → "SOL"; "RUA DA PAZ" →
 *   "PAZ"), pois a base de vias ora guarda o nome com conectivo, ora sem.
 */
export function variantesChaveVia(chave: string): string[] {
  const normalizada = normalizarChaveVia(chave ?? '')
  if (!normalizada) return []

  const partes = normalizada.split(' ').filter((parte) => parte.length > 0)
  const variacoes = new Set<string>()

  function adicionar(tokens: readonly string[]): void {
    if (tokens.length === 0) return
    variacoes.add(tokens.join(' '))
    // A base guarda o número do imóvel; o GeoJSON de vias não.
    if (tokens.length > 1 && /^\d+$/.test(tokens[tokens.length - 1]!)) {
      variacoes.add(tokens.slice(0, -1).join(' '))
    }
  }

  adicionar(partes)

  // Primeiro token que não é prefixo de logradouro (AVENIDA, RUA, ...).
  const primeiroUtil = partes.findIndex((parte) => !PREFIXOS_LOGRADOURO.has(parte))
  if (primeiroUtil >= 0) {
    adicionar(partes.slice(primeiroUtil))

    // Remove títulos/descritores/conectivos logo depois do prefixo, um a um,
    // para casar tanto "DOUTOR ANTÔNIO GOUVEIA" quanto "ANTONIO GOUVEIA" e
    // "RUA DO SOL" com o nome "SOL" usado pela base de vias.
    let i = primeiroUtil
    while (i < partes.length) {
      const parte = partes[i]
      const removivel = parte !== undefined && (
        TITULOS.has(parte) || DESCRITORES.has(parte) || CONECTIVOS.has(parte)
      )
      if (!removivel) break
      i += 1
      adicionar(partes.slice(i))
    }
  }

  return [...variacoes]
}

/**
 * Constrói um Set com todas as variantes das chaves dos locais interditados
 * para lookup O(1) na função de estilo do Leaflet.
 */
export function montarSetLocaisInterditados(locaisInterditados: readonly string[]): Set<string> {
  const set = new Set<string>()
  for (const local of locaisInterditados) {
    for (const variante of variantesChaveVia(local)) {
      if (variante.length > 0) set.add(variante)
    }
  }
  return set
}

/**
 * Descobre em quais bairros as vias do trajeto aparecem, usando o índice
 * `chave da via → bairros`. Serve para completar percursos que passam por um
 * bairro não listado no texto do evento.
 */
export function bairrosDasVias(
  locaisInterditados: readonly string[],
  indice: Readonly<Record<string, readonly string[]>>,
): Set<string> {
  const bairros = new Set<string>()
  for (const local of locaisInterditados) {
    for (const variante of variantesChaveVia(local)) {
      for (const bairro of indice[variante] ?? []) {
        bairros.add(bairro)
      }
    }
  }
  return bairros
}

/**
 * Verifica se uma via (pela sua chave) está na lista de interdições.
 * Lookup O(1) no Set pré-construído.
 */
export function viaInterditada(chaveVia: string, setInterditados: Set<string>): boolean {
  if (!chaveVia) return false
  // Testa a chave completa e suas variantes
  for (const variante of variantesChaveVia(chaveVia)) {
    if (setInterditados.has(variante)) return true
  }
  return false
}

/** Feição de via (LineString/MultiLineString) carregada do GeoJSON por bairro. */
export type FeicaoVia = Feature<LineString | MultiLineString>

/**
 * Mantém apenas as feições cuja via está efetivamente interditada.
 *
 * A camada do mapa deve exibir somente as vias interditadas — desenhar a
 * malha inteira do bairro em vermelho faz parecer que todas as ruas estão
 * interditadas. A comparação usa a `chave` normalizada do GeoJSON (sem
 * acentos), que é a mesma normalização do `local_chave` da RPC.
 */
export function filtrarViasInterditadas(
  features: readonly FeicaoVia[],
  setInterditados: Set<string>,
): FeicaoVia[] {
  return features.filter((feature) => {
    const props = feature.properties as { chave?: string; nome?: string } | null
    return viaInterditada(props?.chave ?? props?.nome ?? '', setInterditados)
  })
}

/** Limpa o cache de vias (útil ao trocar de período/filtro global). */
export function limparCacheVias(): void {
  cacheVias.clear()
  requisicoesVias.clear()
  geracaoRequisicao++
}

/** Limpa o índice em memória (usado em testes e em recarregamentos completos). */
export function limparCacheIndiceVias(): void {
  cacheIndiceVias = null
  indiceCarregado = false
  indiceEmAndamento = null
}