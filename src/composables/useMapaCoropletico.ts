import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { markRaw } from 'vue'
import L from 'leaflet'
import type { Feature, FeatureCollection, Polygon } from 'geojson'
import { corDaContagem, type FaixaEscala } from '@/utils/escalaMapa'
import {
  CAMADA_BASE_FALLBACK,
  CAMADA_BASE_PRIMARIA,
  precisaFallback,
  type CamadaBase,
} from '@/utils/camadaBase'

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

  const corFiltro = '#0b5cad' // cor institucional para bairros filtrados
  const corSelecao = '#b42318' // vermelho para o bairro aberto no painel
  // Borda escura garante que os limites dos bairros fiquem visíveis sobre
  // qualquer tom de mapa (antes era branca e sumia no fundo claro do OSM).
  const corBorda = '#344054'

  function estiloBase(feature: Feature<Polygon> | undefined): L.PathOptions {
    if (!feature) {
      return {
        fillColor: '#eef2f6',
        weight: 1,
        opacity: 0.9,
        color: corBorda,
        fillOpacity: 0.25,
      }
    }
    const chave = feature.properties?.BAIRRO ?? ''
    const total = props.contagens[chave] ?? 0
    const selecionado = props.selecionados.includes(chave)
    const ativo = props.bairroAtivo === chave

    return {
      fillColor: corDaContagem(total, props.faixas),
      weight: ativo ? 3.5 : (selecionado ? 2.5 : 1.2),
      opacity: 1,
      color: ativo ? corSelecao : (selecionado ? corFiltro : corBorda),
      fillOpacity: total > 0 ? 0.72 : 0.28,
    }
  }

  function estiloHover(feature: Feature<Polygon> | undefined): L.PathOptions {
    if (!feature) {
      return {
        fillColor: '#fff3cd',
        weight: 2.5,
        opacity: 1,
        color: '#856404',
        fillOpacity: 0.85,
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
    tooltipAtual
      .setLatLng(e.latlng)
      .setContent(
        `<strong>${nome}</strong><br>` +
        `Eventos: <strong>${total}</strong><br>` +
        `Público estimado: <strong>${publico.toLocaleString('pt-BR')}</strong><br>` +
        `Pendentes: <strong>${pendentes}</strong>`
      )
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
    [() => props.contagens, () => props.selecionados, () => props.bairroAtivo, () => props.bairrosDados],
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
        pathLayer.setStyle({
          fillColor: corDaContagem(total, props.faixas),
          weight: ativo ? 3.5 : (selecionado ? 2.5 : 1.2),
          opacity: 1,
          color: ativo ? corSelecao : (selecionado ? corFiltro : corBorda),
          fillOpacity: total > 0 ? 0.72 : 0.28,
        })
      })
    },
    { deep: true },
  )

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
    if (mapa) {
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