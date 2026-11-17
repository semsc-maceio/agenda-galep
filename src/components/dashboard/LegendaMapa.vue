<script setup lang="ts">
import type { FaixaEscala } from '@/utils/escalaMapa'

defineProps<{
  /** Faixas da escala relativa ao máximo do filtro atual. */
  faixas: readonly FaixaEscala[]
  /** Eventos com bairro não mapeado (RF-3.2): indicador fora do mapa. */
  semBairro: number
  /** Maior contagem de eventos entre os bairros do filtro atual. */
  maximo: number
}>()
</script>

<template>
  <div class="legenda-mapa" aria-label="Legenda do mapa">
    <p class="legenda-mapa__titulo">Eventos por bairro</p>
    <ul class="legenda-mapa__faixas">
      <li v-for="faixa in faixas" :key="faixa.rotulo" class="legenda-mapa__faixa">
        <span class="legenda-mapa__cor" :style="{ backgroundColor: faixa.cor }" aria-hidden="true" />
        <span class="legenda-mapa__rotulo">{{ faixa.rotulo }}</span>
      </li>
    </ul>
    <p class="legenda-mapa__nota">
      Escala relativa ao bairro com mais eventos no filtro (máx. {{ maximo }}
      {{ maximo === 1 ? 'evento' : 'eventos' }}).
    </p>
    <p v-if="semBairro > 0" class="legenda-mapa__naomapeado">
      <span class="legenda-mapa__naomapeado-cor" aria-hidden="true" />
      <span>Bairro não mapeado: <strong>{{ semBairro }}</strong> registros</span>
    </p>
  </div>
</template>
