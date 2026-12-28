import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { markRaw } from 'vue'
import L from 'leaflet'
import type { Feature, FeatureCollection, Polygon, LineString, MultiLineString } from 'geojson'
import { corDaContagem, type FaixaEscala } from '@/utils/escalaMapa'
import { formatarMoeda } from '@/utils/formatacao'
import { COR_VIA_INTERDITADA, COR_VIA_INTERDITADA_ATIVA } from '@/utils/coresMapa'
import {
  CAMADA_BASE_FALLBACK,
  CAMADA_BASE_PRIMARIA,
  precisaFallback,
  type CamadaBase,
} from '@/utils/camadaBase'
import {
  slugBairro,
  carregarViasBairro,
  carregarIndiceVias,
  criarControleGeracao,
  montarSetLocaisInterditados,
  bairrosDasVias,
  filtrarViasInterditadas,
  limparCacheVias,
} from '@/utils/viasInterdicao'

// GeoJSON servido de public/geo/ (comprimido pela Vercel Edge com Brotli)
const urlBairros = '/geo/bairros.json'

/**
 * Mapa coroplético por bairro (RF-3.2/RF-3.3). O GeoJSON dos bairros de
 * Maceió é versionado em src/assets/geo/bairros.json e carregado sob
 * demanda (sem inflar o bundle); as cores vêm das contagens do servidor em
 * uma escala relativa ao máximo do filtro atual (verde → vermelho).
 * O componente .vue só monta o container (`:ref="aoMontar"`) e os controles;
 * todo o Leaflet vive aqui.
 * Marco 15: Adiciona hover tooltip e clique para seleção de bairro.
 */

export interface PainelHover {
  readonly nome: string
  readonly total: number
  readonly publicoTotal: number
  readonly pendentes: number
}

export interface BairroSelecionado {
  readonly chave: string
  readonly nome: string
  readonly total: number
  readonly publicoTotal: number
  readonly grandePorte: number
  readonly pendentes: number
  readonly autorizados: number
  readonly topLocal: string | null
  readonly interdicoes: number
}

interface LayerWithFeature extends L.Path {
  feature?: Feature<Polygon>
}

export interface MapaCoropleticoProps {
  /** Contagem de eventos por chave de bairro (BAIRRO); ausência = 0. */
  readonly contagens: Readonly<Record<string, number>>
  /** Nome de exibição por chave; cai para a própria chave quando ausente. */
  readonly nomes: Readonly<Record<string, string>>
  /** Chaves dos bairros selecionados no filtro (contorno azul). */
  readonly selecionados: readonly string[]
  /** Eventos com bairro não reconhecido (indicador fora do mapa). */
  readonly semBairro: number
  /** Faixas da escala relativa ao máximo do filtro atual. */
  readonly faixas: readonly FaixaEscala[]
  /** Maior contagem de eventos entre os bairros do filtro atual. */
  readonly maximo: number
  /** Dados enriquecidos dos bairros (Marco 15). */
  readonly bairrosDados: Readonly<Record<string, {
    publicoTotal: number
    grandePorte: number
    pendentes: number
    autorizados: number
    topLocal: string | null
  }>>
  /** Bairro atualmente selecionado no painel (para highlight persistente). */
  readonly bairroAtivo?: string | null
  /** Marco 19: Filtro "Apenas interdição de via" */
  readonly apenasInterdicao: boolean
  /** Marco 19: Interdições por bairro (chave -> contagem) */
  readonly interdicoesPorBairro: Readonly<Record<string, number>>
  /** Marco 19: Lista de chaves de local (local_chave) com interdição ativa */
  readonly locaisInterditados: readonly string[]
  /** Inteligência Tributária: tooltip com quantidade e arrecadação por bairro. */
  readonly tooltipMetrica?: Readonly<Record<string, { readonly quantidade: number; readonly valor: number }>> | undefined
  /** Inteligência Tributária: título/nota opcionais da legenda. */
  readonly legendaTitulo?: string | undefined
  readonly legendaNota?: string | undefined
  /** Inteligência Tributária: organiza as faixas em coluna única. */
  readonly legendaVertical?: boolean | undefined
}

/** Callbacks disparados pela interação com os polígonos. */
export interface MapaCoropleticoHandlers {
  readonly aoEntrarBairro?: (bairro: PainelHover) => void
  readonly aoSairBairro?: () => void
  readonly aoClicarBairro?: (bairro: BairroSelecionado) => void
}

export interface UseMapaCoropleticoReturn {
  readonly estado: Readonly<Ref<'CARREGANDO' | 'ERRO' | 'PRONTO'>>
  readonly mensagemErro: Readonly<Ref<string>>
  readonly painel: Readonly<Ref<PainelHover | null>>
  readonly aoMontar: (el: Element | null) => Promise<void>
  readonly zoomIn: () => void
  readonly zoomOut: () => void
  readonly redimensionar: () => void
  readonly garantirMapa: () => void
}

/** Tooltip de via com texto puro — nunca interpreta o nome como HTML. */
function criarTooltipVia(nome: string): HTMLElement {
  const span = document.createElement('span')
  span.textContent = nome
  return span
}

/** Tooltip do bairro montado com nós de texto, sem interpolação de HTML. */
function criarConteudoTooltipBairro(
  nome: string,
  total: number,
  publico: number,
  pendentes: number,
): HTMLElement {
  const container = document.createElement('div')
  const titulo = document.createElement('strong')
  titulo.textContent = nome
  container.append(titulo, document.createElement('br'))

  const adicionarLinha = (rotulo: string, valor: string): void => {
    container.append(document.createTextNode(`${rotulo}: `))
    const forte = document.createElement('strong')
    forte.textContent = valor
    container.append(forte, document.createElement('br'))
  }

  adicionarLinha('Eventos', String(total))
  adicionarLinha('Público estimado', publico.toLocaleString('pt-BR'))
  adicionarLinha('Pendentes', String(pendentes))
  return container
}

/** Tooltip do mapa tributário: quantidade de eventos e arrecadação do bairro. */
function criarConteudoTooltipMetrica(
  nome: string,
  quantidade: number,
  valor: number,
): HTMLElement {
  const container = document.createElement('div')
  const titulo = document.createElement('strong')
  titulo.textContent = nome
  container.append(titulo, document.createElement('br'))

  const adicionarLinha = (rotulo: string, textoValor: string): void => {
    container.append(document.createTextNode(`${rotulo}: `))
    const forte = document.createElement('strong')
    forte.textContent = textoValor
    container.append(forte, document.createElement('br'))
  }

  adicionarLinha('Eventos tributados', quantidade.toLocaleString('pt-BR'))
  adicionarLinha('Arrecadação', formatarMoeda(valor))
  return container
}

export function useMapaCoropletico(
  props: MapaCoropleticoProps,
  handlers: MapaCoropleticoHandlers = {},
): UseMapaCoropleticoReturn {
  const estado = ref<'CARREGANDO' | 'ERRO' | 'PRONTO'>('CARREGANDO')
  const mensagemErro = ref<string>('')
  const painel = ref<PainelHover | null>(null)

  let mapa: L.Map | null = null
  let camadaGeoJson: L.GeoJSON | null = null
  let camadaBase: L.TileLayer | null = null
  let tooltipAtual: L.Tooltip | null = null
  let observadorTamanho: ResizeObserver | null = null
  let htmlElRef: Element | null = null
  // Contadores da camada base: alimentam a troca automática de contingência.
  let errosTilesBase = 0
  let tilesBaseCarregados = 0
  let usandoFallback = false

  // Marco 19: Camada de vias com interdição
  let camadaVias: L.GeoJSON | null = null
  const controladorVias = criarControleGeracao()
  let setLocaisInterditados: Set<string> = new Set()

  // Catálogo de bairros válidos para validação de slug
  const bairrosCatalogo = new Set<string>()

  const corFiltro = '#0b5cad' // cor institucional para bairros filtrados
  const corSelecao = '#b42318' // vermelho para o bairro aberto no painel
  // Borda escura garante que os limites dos bairros fiquem visíveis sobre
  // qualquer tom de mapa (antes era branca e sumia no fundo claro do OSM).
  const corBorda = '#344054'

  /**
   * Estilo de um bairro. Com "Apenas interdição de via" o bairro é só
   * referência geográfica: sem preenchimento, apenas o contorno, para a via
   * vermelha ser o único destaque do mapa.
   */
  function estiloBairro(total: number, selecionado: boolean, ativo: boolean): L.PathOptions {
    return {
      fillColor: corDaContagem(total, props.faixas),
      weight: ativo ? 3.5 : (selecionado ? 2.5 : (props.apenasInterdicao ? 1.5 : 1.2)),
      opacity: 1,
      color: ativo ? corSelecao : (selecionado ? corFiltro : corBorda),
      fillOpacity: props.apenasInterdicao ? 0 : (total > 0 ? 0.72 : 0.28),
    }
  }

  function estiloBase(feature: Feature<Polygon> | undefined): L.PathOptions {
    if (!feature) {
      return {
        fillColor: '#eef2f6',
        weight: 1,
        opacity: 0.9,
        color: corBorda,
        fillOpacity: props.apenasInterdicao ? 0 : 0.25,
      }
    }
    const chave = feature.properties?.BAIRRO ?? ''
    return estiloBairro(
      props.contagens[chave] ?? 0,
      props.selecionados.includes(chave),
      props.bairroAtivo === chave,
    )
  }

  function estiloHover(feature: Feature<Polygon> | undefined): L.PathOptions {
    if (!feature || props.apenasInterdicao) {
      return {
        fillColor: '#fff3cd',
        weight: props.apenasInterdicao ? 3 : 2.5,
        opacity: 1,
        color: '#856404',
        // No modo interdição o hover não pinta o bairro: só reforça o contorno.
        fillOpacity: props.apenasInterdicao ? 0 : 0.85,
      }
    }
    return {
      fillColor: props.bairroAtivo === feature.properties?.BAIRRO
        ? corDaContagem(props.contagens[feature.properties?.BAIRRO ?? ''] ?? 0, props.faixas)
        : '#fff3cd', // amarelo claro para hover
      weight: 2.5,
      opacity: 1,
      color: '#856404', // borda amarela escura
      fillOpacity: 0.85,
    }
  }

  // Type assertion for Leaflet style function - Leaflet's StyleFunction accepts Feature | undefined
  const estiloBaseTyped = estiloBase as (feature: Feature | undefined) => L.PathOptions

  function getFeatureFromLayer(layer: L.Layer): Feature<Polygon> | undefined {
    const l = layer as LayerWithFeature
    return l.feature
  }

  /**
   * Enquadra o mapa nos bairros que têm eventos no filtro atual; sem eventos,
   * mostra todos. `maxZoom` evita que um único bairro ocupe a tela inteira.
   * Também força o Leaflet a recalcular o tamanho (importante ao maximizar).
   */
  function ajustarVisao(): void {
    if (!mapa || !camadaGeoJson) return
    mapa.invalidateSize()

    // Com o filtro de interdição ativo, o trajeto manda: enquadrar as vias
    // evita cortar trechos de corridas que atravessam vários bairros.
    if (props.apenasInterdicao && camadaVias) {
      const caixaVias = camadaVias.getBounds()
      if (caixaVias.isValid()) {
        mapa.fitBounds(caixaVias, { padding: [24, 24], maxZoom: 14 })
        return
      }
    }

    const comEventos = L.latLngBounds([])
    camadaGeoJson.eachLayer((layer) => {
      const feature = getFeatureFromLayer(layer)
      if (!feature) return
      const chave = feature.properties?.BAIRRO ?? ''
      if ((props.contagens[chave] ?? 0) <= 0) return
      const caixa = (layer as L.Polygon).getBounds()
      if (caixa.isValid()) comEventos.extend(caixa)
    })

    const alvo = comEventos.isValid() ? comEventos : camadaGeoJson.getBounds()
    if (alvo.isValid()) {
      mapa.fitBounds(alvo, { padding: [24, 24], maxZoom: 13 })
    }
  }

  function aoEntrarCamada(e: L.LeafletMouseEvent): void {
    const layer = e.target as LayerWithFeature
    const feature = getFeatureFromLayer(layer)
    if (!feature) return

    const chave = feature.properties?.BAIRRO ?? ''
    const nome = props.nomes[chave] ?? chave
    const total = props.contagens[chave] ?? 0
    const dados = props.bairrosDados[chave]

    // Highlight visual
    layer.setStyle(estiloHover(feature))
    layer.bringToFront()

    // Tooltip nativo do Leaflet
    if (!tooltipAtual) {
      tooltipAtual = L.tooltip({
        permanent: false,
        direction: 'top',
        offset: [0, -10],
        opacity: 0.95,
        className: 'mapa-tooltip-bairro',
      })
    }
    const publico = dados?.publicoTotal ?? 0
    const pendentes = dados?.pendentes ?? 0
    const metrica = props.tooltipMetrica?.[chave]
    const conteudo = metrica
      ? criarConteudoTooltipMetrica(nome, metrica.quantidade, metrica.valor)
      : criarConteudoTooltipBairro(nome, total, publico, pendentes)
    tooltipAtual
      .setLatLng(e.latlng)
      .setContent(conteudo)
      .addTo(mapa!)

    // Callback para painel externo (hover)
    handlers.aoEntrarBairro?.({
      nome,
      total,
      publicoTotal: publico,
      pendentes,
    })
  }

  function aoSairCamada(e: L.LeafletMouseEvent): void {
    const layer = e.target as LayerWithFeature
    const feature = getFeatureFromLayer(layer)
    if (!feature) return

    // Restaurar estilo base
    layer.setStyle(estiloBase(feature))

    // Remover tooltip
    if (tooltipAtual) {
      mapa?.closeTooltip(tooltipAtual)
      tooltipAtual = null
    }

    // Callback para painel externo
    handlers.aoSairBairro?.()
  }

  function aoClicarCamada(e: L.LeafletMouseEvent): void {
    const layer = e.target as LayerWithFeature
    const feature = getFeatureFromLayer(layer)
    if (!feature) return

    const chave = feature.properties?.BAIRRO ?? ''
    const nome = props.nomes[chave] ?? chave
    const total = props.contagens[chave] ?? 0
    const dados = props.bairrosDados[chave] ?? {
      publicoTotal: 0,
      grandePorte: 0,
      pendentes: 0,
      autorizados: 0,
      topLocal: null,
    }

    handlers.aoClicarBairro?.({
      chave,
      nome,
      total,
      publicoTotal: dados.publicoTotal,
      grandePorte: dados.grandePorte,
      pendentes: dados.pendentes,
      autorizados: dados.autorizados,
      topLocal: dados.topLocal,
      interdicoes: props.interdicoesPorBairro[chave] ?? 0,
    })
  }

  function criarCamadaBase(definicao: CamadaBase): L.TileLayer {
    return L.tileLayer(definicao.url, {
      maxZoom: definicao.maxZoom,
      attribution: definicao.atribuicao,
    })
  }

  /**
   * Troca a camada base primária pela contingência (CARTO Positron).
   * Ao remover/adicionar a camada, o controle de atribuição do Leaflet
   * atualiza sozinho o crédito exibido no canto do mapa. A troca é única:
   * não ficamos alternando entre provedores durante a sessão.
   */
  function trocarCamadaBase(): void {
    if (usandoFallback || !mapa) return
    usandoFallback = true

    if (camadaBase) {
      mapa.removeLayer(camadaBase)
      camadaBase.off()
      camadaBase = null
    }

    camadaBase = criarCamadaBase(CAMADA_BASE_FALLBACK).addTo(mapa)
  }

  async function aoMontar(el: Element | null): Promise<void> {
    if (!el || mapa) return
    const htmlEl = el as HTMLElement
    htmlElRef = htmlEl

    try {
      mapa = L.map(htmlEl, {
        center: [-9.6658, -35.735], // Maceió
        zoom: 11,
        zoomControl: false,
        // Atribuição obrigatória pela política de uso dos tiles do OSM
        // (e pelo ODbL). O CARTO, usado na contingência, também exige.
        attributionControl: true,
        scrollWheelZoom: true,
        doubleClickZoom: false,
        boxZoom: false,
      })

      // Camada base com contingência automática: a política de tiles exige o
      // host único (sem {s}), mas o OSM é best-effort e aplica rate-limit em
      // IPs compartilhados (NAT da Secretaria). Se a primária falhar de forma
      // predominante, trocamos para o CARTO Positron sem perder o mapa.
      camadaBase = criarCamadaBase(CAMADA_BASE_PRIMARIA)
      camadaBase.on('tileload', () => {
        tilesBaseCarregados += 1
      })
      camadaBase.on('tileerror', () => {
        errosTilesBase += 1
        if (precisaFallback(errosTilesBase, tilesBaseCarregados)) trocarCamadaBase()
      })
      camadaBase.addTo(mapa)

      // Carregar GeoJSON dos bairros
      const resp = await fetch(urlBairros)
      if (!resp.ok) throw new Error('Falha ao carregar GeoJSON dos bairros')
      const geoJson = markRaw((await resp.json()) as FeatureCollection<Polygon>)

      // Popular catálogo de bairros para validação de slug
      for (const feat of geoJson.features) {
        const chave = feat.properties?.BAIRRO
        if (chave) bairrosCatalogo.add(chave)
      }

      camadaGeoJson = L.geoJSON(geoJson, {
        style: estiloBaseTyped,
        onEachFeature: (_feature, layer) => {
          layer.on({
            mouseover: aoEntrarCamada,
            mouseout: aoSairCamada,
            click: aoClicarCamada,
          })
        },
      }).addTo(mapa)

      // Marco 19: Criar pane para vias (acima dos bairros, abaixo dos marcadores)
      if (mapa.getPane('vias') === undefined) {
        mapa.createPane('vias')
        // O overlayPane do Leaflet usa z-index 400; as vias precisam ficar
        // acima dele (e abaixo de shadowPane 500/markerPane 600) para não
        // sumirem atrás do preenchimento dos bairros.
        mapa.getPane('vias')!.style.zIndex = '450'
      }

      // Marco 19: Inicializar camada de vias se filtro ativo
      if (props.apenasInterdicao) {
        await atualizarCamadaVias()
      }

      // Enquadra nos bairros com eventos (ou em todos, se o filtro estiver vazio).
      let primeiroAjuste = true
      ajustarVisao()
      estado.value = 'PRONTO'

      // Ao maximizar/restaurar ou redimensionar a janela o Leaflet precisa
      // recalcular o tamanho; sem isso os tiles ficam cortados.
      if (typeof ResizeObserver !== 'undefined') {
        observadorTamanho = new ResizeObserver(() => {
          if (!mapa) return
          mapa.invalidateSize()
          if (primeiroAjuste) {
            primeiroAjuste = false
            ajustarVisao()
          }
        })
        observadorTamanho.observe(htmlEl)
      }
    } catch (e) {
      estado.value = 'ERRO'
      mensagemErro.value = e instanceof Error ? e.message : 'Falha ao inicializar o mapa.'
    }
  }

  function zoomIn(): void {
    mapa?.zoomIn()
  }

  function zoomOut(): void {
    mapa?.zoomOut()
  }

  // Reagir a mudanças de props (filtros, contagens, seleção)
  watch(
    [
      () => props.contagens,
      () => props.selecionados,
      () => props.bairroAtivo,
      () => props.bairrosDados,
      () => props.apenasInterdicao,
    ],
    () => {
      if (!camadaGeoJson) return
      camadaGeoJson.eachLayer((layer) => {
        const feature = getFeatureFromLayer(layer)
        if (!feature) return
        const chave = feature.properties?.BAIRRO ?? ''
        const ativo = props.bairroAtivo === chave
        const selecionado = props.selecionados.includes(chave)
        const total = props.contagens[chave] ?? 0
        const pathLayer = layer as L.Path
        pathLayer.setStyle(estiloBairro(total, selecionado, ativo))
      })
    },
    { deep: true },
  )

  // Marco 19: Reagir ao filtro de interdição
  watch(
    () => props.apenasInterdicao,
    async (novo) => {
      if (!mapa) return
      if (!novo) {
        // Remover camada de vias e cancelar cargas em andamento
        controladorVias.cancelar()
        removerCamadaVias()
        setLocaisInterditados = new Set()
        return
      }
      await atualizarCamadaVias()
      ajustarVisao()
    },
    { immediate: false },
  )

  // Marco 19: Reagir às mudanças de locais interditados (período/filtros).
  // Antes apenas atualizava o Set em memória; a camada ficava desatualizada
  // até o filtro ser desligado e ligado de novo.
  watch(
    () => props.locaisInterditados,
    async () => {
      if (!props.apenasInterdicao || !mapa) return
      await atualizarCamadaVias()
      // O novo recorte pode estar fora da área visível (outro trajeto).
      if (props.apenasInterdicao && camadaVias) ajustarVisao()
    },
    { deep: true },
  )

  /**
   * Remove a camada de vias e seus listeners antes de descartá-la. Sem o
   * `.off()` o Leaflet mantém referências aos handlers e às feições antigas,
   * vazando memória a cada troca de filtro/período.
   */
  function removerCamadaVias(): void {
    if (!camadaVias) return
    camadaVias.off()
    camadaVias.clearLayers()
    mapa?.removeLayer(camadaVias)
    camadaVias = null
  }

  /** Atualiza a camada de vias conforme o filtro de interdição */
  async function atualizarCamadaVias(): Promise<void> {
    if (!mapa) return
    if (!props.apenasInterdicao) return
    // O catálogo é populado junto com o GeoJSON dos bairros; sem ele não é
    // possível validar o slug do arquivo de vias.
    if (bairrosCatalogo.size === 0) return

    // Sem nenhuma via interditada no recorte atual não há o que desenhar:
    // evita carregar índice e GeoJSONs de bairro à toa.
    if (props.locaisInterditados.length === 0) {
      controladorVias.cancelar()
      setLocaisInterditados = new Set()
      removerCamadaVias()
      return
    }

    // Nova geração cancela qualquer carga anterior (anti-stale).
    const sinal = controladorVias.novaGeracao()

    try {
      setLocaisInterditados = montarSetLocaisInterditados(props.locaisInterditados)

      // Limpar camada anterior
      removerCamadaVias()

      // Coletar bairros com interdições ativas.
      const bairrosComInterdicao = new Set(Object.keys(props.interdicoesPorBairro))

      // O índice completa trajetos: uma rua do percurso pode estar cadastrada
      // em um bairro que não foi digitado no campo Bairro do evento.
      const indice = await carregarIndiceVias(sinal)
      if (sinal.aborted) return
      if (indice !== null) {
        for (const bairro of bairrosDasVias(props.locaisInterditados, indice)) {
          bairrosComInterdicao.add(bairro)
        }
      }

      // Carregar vias de todos os bairros com interdição (e dos bairros
      // encontrados pelo índice para completar o trajeto).
      const viasPromises = [...bairrosComInterdicao].map(async (bairro) => {
        const slug = slugBairro(bairro)
        if (!slug) return null as FeatureCollection | null
        return carregarViasBairro(slug, sinal, bairrosCatalogo)
      })

      const viasResults = await Promise.allSettled(viasPromises)

      if (sinal.aborted) return

      // Unir todas as vias em um único FeatureCollection
      const features: Feature<LineString | MultiLineString>[] = []
      for (const result of viasResults) {
        if (result.status === 'fulfilled' && result.value !== null) {
          for (const f of result.value.features) {
            features.push(f as Feature<LineString | MultiLineString>)
          }
        }
      }

      // Somente as vias realmente interditadas entram na camada. Desenhar a
      // malha inteira do bairro em vermelho dava a impressão de que todas as
      // ruas estavam interditadas.
      const interditadas = filtrarViasInterditadas(features, setLocaisInterditados)

      if (sinal.aborted || interditadas.length === 0) return

      const fc = markRaw({
        type: 'FeatureCollection',
        features: interditadas,
      }) as FeatureCollection<LineString | MultiLineString>

      camadaVias = L.geoJSON(fc, {
        pane: 'vias',
        style: () => ({
          color: COR_VIA_INTERDITADA,
          weight: 6,
          opacity: 0.95,
          lineCap: 'round',
          lineJoin: 'round',
        }),
        onEachFeature: (feat, layer) => {
          const n = (feat.properties as { nome?: string } | undefined)?.nome ?? ''
          const path = layer as L.Path
          if (n) {
            // Texto puro (não HTML): o nome vem do GeoJSON externo e nunca
            // deve ser interpretado como markup pelo Leaflet.
            path.bindTooltip(criarTooltipVia(n), {
              direction: 'top',
              className: 'mapa-tooltip-via',
              opacity: 1,
            })
          }
          path.on('mouseover', () => {
            path.setStyle({ color: COR_VIA_INTERDITADA_ATIVA, weight: 8 })
            path.bringToFront()
          })
          path.on('mouseout', () => {
            path.setStyle({ color: COR_VIA_INTERDITADA, weight: 6 })
          })
        },
      }).addTo(mapa)
    } catch (e) {
      // Erro de carregamento: ignorar silenciosamente
      console.error('Erro ao carregar vias de interdição:', e)
    }
  }

  // Reenquadra quando o filtro muda (nova distribuição de eventos) ou quando
  // a visualização é maximizada/restaurada (Leaflet precisa recalcular o mapa).
  watch(
    [() => props.contagens, () => props.bairroAtivo, () => props.maximo],
    () => { ajustarVisao() },
    { deep: true },
  )

  /** Força o Leaflet a recalcular o tamanho e reenquadrar o mapa. Chamar ao
   * maximizar/restaurar a visualização ou ao redimensionar a janela. */
  function redimensionar(): void {
    if (!mapa) {
      // Se o mapa ainda não foi inicializado (container existe mas o mapa
      // não), remontar para garantir renderização.
      return
    }
    mapa.invalidateSize()
    ajustarVisao()
  }

  /** Tenta remontar o mapa se o container existir mas o mapa não foi criado. */
  function garantirMapa(): void {
    if (!mapa && htmlElRef && !estado.value.startsWith('ERRO')) {
      void aoMontar(htmlElRef)
    }
  }

  onBeforeUnmount(() => {
    observadorTamanho?.disconnect()
    observadorTamanho = null
    controladorVias.cancelar()
    limparCacheVias()
    if (mapa) {
      removerCamadaVias()
      camadaGeoJson?.off()
      camadaBase?.off()
      mapa.remove()
      mapa = null
      camadaGeoJson = null
      camadaBase = null
      usandoFallback = false
      errosTilesBase = 0
      tilesBaseCarregados = 0
    }
  })

  return {
    estado,
    mensagemErro,
    painel,
    aoMontar,
    zoomIn,
    zoomOut,
    redimensionar,
    garantirMapa,
  }
}