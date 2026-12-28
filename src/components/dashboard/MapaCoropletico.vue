<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import LegendaMapa from '@/components/dashboard/LegendaMapa.vue'
import { useMapaCoropletico } from '@/composables/useMapaCoropletico'
import type { FaixaEscala } from '@/utils/escalaMapa'
import type { BairroMapa } from '@/types/dashboard'

export interface MapaCoropleticoInstance {
  redimensionar(): void
  garantirMapa(): void
}

const props = defineProps<{
  /** Contagem de eventos por chave de bairro; ausência = 0. */
  contagens: Readonly<Record<string, number>>
  /** Nome de exibição por chave de bairro. */
  nomes: Readonly<Record<string, string>>
  /** Chaves dos bairros selecionados no filtro (contorno azul). */
  selecionados: readonly string[]
  /** Eventos com bairro não reconhecido (indicador fora do mapa). */
  semBairro: number
  /** Faixas da escala relativa ao máximo do filtro atual. */
  faixas: readonly FaixaEscala[]
  /** Maior contagem de eventos entre os bairros do filtro atual. */
  maximo: number
  /** Dados enriquecidos dos bairros (Marco 15). */
  bairrosDados: Readonly<Record<string, {
    publicoTotal: number
    grandePorte: number
    pendentes: number
    autorizados: number
    topLocal: string | null
  }>>
  /** Bairro atualmente selecionado no painel (para highlight persistente). */
  bairroAtivo: string | null
  /** Marco 19: Filtro "Apenas interdição de via" */
  apenasInterdicao: boolean
  /** Marco 19: Interdições por bairro (chave -> contagem) */
  interdicoesPorBairro: Readonly<Record<string, number>>
  /** Marco 19: Lista de chaves de local (local_chave) com interdição ativa */
  locaisInterditados: readonly string[]
  /** Inteligência Tributária: tooltip com quantidade e arrecadação por bairro. */
  tooltipMetrica?: Readonly<Record<string, { readonly quantidade: number; readonly valor: number }>> | undefined
  /** Inteligência Tributária: título/nota opcionais da legenda. */
  legendaTitulo?: string | undefined
  legendaNota?: string | undefined
  /** Inteligência Tributária: organiza as faixas em coluna única. */
  legendaVertical?: boolean | undefined
}>()

const emit = defineEmits<{
  (e: 'selecionar-bairro', bairro: BairroMapa): void
}>()

const mapaContainer = ref<HTMLElement | null>(null)

const { estado, mensagemErro, aoMontar, zoomIn, zoomOut, redimensionar, garantirMapa } = useMapaCoropletico(props, {
  aoClicarBairro: (bairro: BairroMapa) => emit('selecionar-bairro', bairro),
})

// Marco 19: reagir ao filtro de interdição (caso o mapa já esteja montado)
watch(
  () => props.apenasInterdicao,
  () => { void redimensionar() },
  { immediate: false },
)

defineExpose({ redimensionar, garantirMapa })

// Montar o mapa quando o container estiver disponível
onMounted(() => {
  if (mapaContainer.value) {
    void aoMontar(mapaContainer.value)
  }
})

onBeforeUnmount(() => {
  mapaContainer.value = null
})

// Sempre que o componente for renderizado (incluindo ao maximizar/restaurar)
// o Leaflet precisa recalcular o tamanho do mapa.
watch(
  () => props.bairroAtivo,
  () => { redimensionar() },
  { immediate: false },
)
</script>

<template>
  <div class="mapa-coropletico">
    <div
      ref="mapaContainer"
      class="mapa-coropletico__canvas"
      aria-label="Mapa coroplético de eventos por bairro de Maceió"
      role="application"
    />

    <div v-if="estado === 'CARREGANDO'" class="mapa-coropletico__carregando" aria-live="polite">
      Carregando mapa…
    </div>

    <div v-else-if="estado === 'ERRO'" class="mapa-coropletico__erro" role="alert">
      <p>{{ mensagemErro }}</p>
      <button type="button" class="botao botao--secundario" @click="$forceUpdate()">Tentar novamente</button>
    </div>

    <div class="mapa-coropletico__controles" aria-label="Controles de zoom do mapa">
      <button type="button" class="mapa-coropletico__zoom" aria-label="Aproximar" title="Aproximar (Ctrl++)" @click="zoomIn">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
          <line x1="11" y1="8" x2="11" y2="14" />
          <line x1="8" y1="11" x2="14" y2="11" />
        </svg>
      </button>
      <button type="button" class="mapa-coropletico__zoom" aria-label="Afastar" title="Afastar (Ctrl+-)" @click="zoomOut">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
          <line x1="8" y1="11" x2="14" y2="11" />
        </svg>
      </button>
    </div>

    <LegendaMapa
      :faixas="faixas"
      :sem-bairro="semBairro"
      :maximo="maximo"
      :apenas-interdicao="apenasInterdicao"
      :titulo="legendaTitulo"
      :nota="legendaNota"
      :legenda-vertical="legendaVertical"
    />
  </div>
</template>