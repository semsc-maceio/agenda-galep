<script setup lang="ts">
import LegendaMapa from '@/components/dashboard/LegendaMapa.vue'
import { useMapaCoropletico } from '@/composables/useMapaCoropletico'
import type { FaixaEscala } from '@/utils/escalaMapa'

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
}>()

const { estado, mensagemErro, painel, aoMontar, zoomIn, zoomOut } = useMapaCoropletico(props)
</script>

<template>
  <div class="mapa-coropletico">
    <div
      :ref="aoMontar"
      class="mapa-coropletico__canvas"
      role="application"
      aria-label="Mapa coroplético de eventos por bairro"
    />
    <p v-if="estado === 'CARREGANDO'" class="mapa-coropletico__carregando" role="status">
      Carregando o mapa…
    </p>
    <p v-else-if="estado === 'ERRO'" class="mapa-coropletico__erro" role="alert">
      {{ mensagemErro }}
    </p>
    <div class="mapa-coropletico__controles">
      <button type="button" class="mapa-coropletico__zoom" aria-label="Aproximar o mapa" @click="zoomIn">+</button>
      <button type="button" class="mapa-coropletico__zoom" aria-label="Afastar o mapa" @click="zoomOut">−</button>
    </div>
    <div v-if="painel !== null" class="mapa-coropletico__painel" role="status">
      <p class="mapa-coropletico__painel-titulo">Eventos por bairro</p>
      <p class="mapa-coropletico__painel-nome">{{ painel.nome }}</p>
      <p class="mapa-coropletico__painel-total">
        {{ painel.total }} {{ painel.total === 1 ? 'evento' : 'eventos' }}
      </p>
    </div>
    <LegendaMapa
      class="mapa-coropletico__legenda"
      :faixas="faixas"
      :maximo="maximo"
      :sem-bairro="semBairro"
    />
  </div>
</template>
