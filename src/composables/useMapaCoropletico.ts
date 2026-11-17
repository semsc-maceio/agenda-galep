import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import L from 'leaflet'
import type { Feature, FeatureCollection, Polygon } from 'geojson'
import { corDaContagem, type FaixaEscala } from '@/utils/escalaMapa'
import urlBairros from '@/assets/geo/bairros.json?url'

/**
 * Mapa coroplético por bairro (RF-3.2/RF-3.3). O GeoJSON dos bairros de
 * Maceió é versionado em src/assets/geo/bairros.json e carregado sob
 * demanda (sem inflar o bundle); as cores vêm das contagens do servidor em
 * uma escala relativa ao máximo do filtro atual (verde → vermelho).
 * O componente .vue só monta o container (`:ref="aoMontar"`) e os controles;
 * todo o Leaflet vive aqui.
 */

export interface PainelHover {
  readonly nome: string
  readonly total: number
}

export interface MapaCoropleticoProps {
  /** Contagem de eventos por chave de bairro (BAIRRO); ausência = 0. */
  readonly contagens: Readonly<Record<string, number>>
  /** Nome de exibição por chave; cai para a própria chave quando ausente. */
  readonly nomes: Readonly<Record<string, string>>
  /** Chaves dos bairros selecionados no filtro (contorno azul, RF-3.3). */
  readonly selecionados: readonly string[]
  /** Faixas da escala relativa ao máximo do filtro atual. */
  readonly faixas: readonly FaixaEscala[]
}

export interface MapaCoropleticoApi {
  readonly estado: Ref<'CARREGANDO' | 'ERRO' | 'PRONTO'>
  readonly mensagemErro: Ref<string>
  readonly painel: Ref<PainelHover | null>
  /** `:ref` do canvas do mapa (o elemento é guardado internamente). */
  aoMontar(elemento: unknown): void
  zoomIn(): void
  zoomOut(): void
}

interface BairroGeoJsonProperties {
  readonly BAIRRO: string
}

const COR_CONTORNO = '#ffffff'
const COR_SELECIONADO = '#1d4ed8'

function estiloDe(props: MapaCoropleticoProps, chave: string): L.PathOptions {
  const selecionado = props.selecionados.includes(chave)
  return {
    fillColor: corDaContagem(props.contagens[chave] ?? 0, props.faixas),
    fillOpacity: 0.92,
    color: selecionado ? COR_SELECIONADO : COR_CONTORNO,
    weight: selecionado ? 3 : 1,
  }
}

export function useMapaCoropletico(props: MapaCoropleticoProps): MapaCoropleticoApi {
  const estado = ref<'CARREGANDO' | 'ERRO' | 'PRONTO'>('CARREGANDO')
  const mensagemErro = ref<string>('')
  const painel = ref<PainelHover | null>(null)
  let map: L.Map | null = null
  let camada: L.GeoJSON | null = null
  let iniciado = false
  let observador: ResizeObserver | null = null

  function reestilizar(): void {
    if (camada === null) return
    camada.eachLayer((layer) => {
      const feature = (layer as L.Layer & {
        feature?: Feature<Polygon, BairroGeoJsonProperties>
      }).feature
      const chave = feature?.properties?.BAIRRO
      if (typeof chave === 'string' && layer instanceof L.Path) {
        layer.setStyle(estiloDe(props, chave))
      }
    })
  }

  async function iniciar(el: HTMLDivElement): Promise<void> {
    try {
      const resposta = await fetch(urlBairros)
      if (!resposta.ok) throw new Error(`Falha ao carregar o mapa (HTTP ${resposta.status}).`)
      const geo = (await resposta.json()) as FeatureCollection<Polygon, BairroGeoJsonProperties>

      const mapa = L.map(el, {
        zoomControl: false,
        minZoom: 9,
        maxZoom: 15,
        scrollWheelZoom: true,
      })
      // Base clara sem chave (adequada a mapas coropláticos) + camada de rótulos.
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        {
          attribution:
            'Esri, DeLorme, HERE, MapmyIndia · Dados &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 16,
        },
      ).addTo(mapa)
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 16 },
      ).addTo(mapa)

      const camadaGeo = L.geoJSON(geo, {
        style: (feature) => estiloDe(props, feature?.properties?.BAIRRO ?? ''),
        onEachFeature: (feature, layer) => {
          const chave = feature.properties?.BAIRRO ?? ''
          layer.on('mouseover', () => {
            painel.value = {
              nome: props.nomes[chave] ?? chave,
              total: props.contagens[chave] ?? 0,
            }
            if (layer instanceof L.Path) layer.setStyle({ weight: 2.5 })
          })
          layer.on('mouseout', () => {
            painel.value = null
            if (layer instanceof L.Path) layer.setStyle(estiloDe(props, chave))
          })
        },
      }).addTo(mapa)
      camada = camadaGeo

      // O :ref pode chegar antes do layout final do container; invalidar o
      // tamanho (e reajustar no próximo frame) evita ficar no zoom mínimo.
      const reajustar = (): void => {
        mapa.invalidateSize()
        mapa.fitBounds(camadaGeo.getBounds(), { padding: [10, 10], maxZoom: 12 })
      }
      reajustar()
      requestAnimationFrame(reajustar)
      // O Leaflet só redesenha no resize da janela; uma mudança de largura
      // do container (painel redimensionado) deixa a área da direita sem
      // tiles. O ResizeObserver cobre esse caso (e a montagem inicial).
      observador = new ResizeObserver(() => { mapa.invalidateSize() })
      observador.observe(el)
      map = mapa
      estado.value = 'PRONTO'
    } catch (erro) {
      mensagemErro.value = erro instanceof Error ? erro.message : 'Falha ao carregar o mapa.'
      estado.value = 'ERRO'
    }
  }

  function aoMontar(elemento: unknown): void {
    if (!(elemento instanceof HTMLDivElement)) return
    if (iniciado) return
    iniciado = true
    void iniciar(elemento)
  }

  watch(() => props.contagens, reestilizar, { deep: true })
  watch(() => props.faixas, reestilizar, { deep: true })
  watch(() => props.selecionados, reestilizar, { deep: true })

  onBeforeUnmount(() => {
    observador?.disconnect()
    observador = null
    map?.remove()
    map = null
    camada = null
  })

  function zoomIn(): void {
    map?.zoomIn()
  }

  function zoomOut(): void {
    map?.zoomOut()
  }

  return { estado, mensagemErro, painel, aoMontar, zoomIn, zoomOut }
}
