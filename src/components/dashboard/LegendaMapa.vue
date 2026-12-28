<script setup lang="ts">
import type { FaixaEscala } from '@/utils/escalaMapa'
import { COR_VIA_INTERDITADA } from '@/utils/coresMapa'

defineProps<{
  /** Faixas da escala relativa ao máximo do filtro atual. */
  faixas: readonly FaixaEscala[]
  /** Eventos com bairro não mapeado (RF-3.2): indicador fora do mapa. */
  semBairro: number
  /** Maior contagem de eventos entre os bairros do filtro atual. */
  maximo: number
  /** No modo interdição a legenda explica a via, não a escala de bairros. */
  apenasInterdicao?: boolean
  /** Título/nota opcionais (mapa tributário). */
  titulo?: string | undefined
  nota?: string | undefined
  /** Faixas em coluna única para rótulos monetários longos. */
  legendaVertical?: boolean | undefined
}>()
</script>

<template>
  <div
    class="legenda-mapa"
    :class="{ 'legenda-mapa--vertical': legendaVertical }"
    aria-label="Legenda do mapa"
  >
    <template v-if="apenasInterdicao">
      <p class="legenda-mapa__titulo">Interdição de via</p>
      <p class="legenda-mapa__via">
        <span
          class="legenda-mapa__via-cor"
          :style="{ backgroundColor: COR_VIA_INTERDITADA }"
          aria-hidden="true"
        />
        <span>Via interditada</span>
      </p>
      <p class="legenda-mapa__nota">
        Os contornos apenas delimitam os bairros por onde o trajeto passa.
      </p>
    </template>
    <template v-else>
      <p class="legenda-mapa__titulo">{{ titulo ?? 'Eventos por bairro' }}</p>
      <ul class="legenda-mapa__faixas">
        <li v-for="faixa in faixas" :key="faixa.rotulo" class="legenda-mapa__faixa">
          <span class="legenda-mapa__cor" :style="{ backgroundColor: faixa.cor }" aria-hidden="true" />
          <span class="legenda-mapa__rotulo">{{ faixa.rotulo }}</span>
        </li>
      </ul>
      <p v-if="nota" class="legenda-mapa__nota">{{ nota }}</p>
      <p v-else class="legenda-mapa__nota">
        Escala relativa ao bairro com mais eventos no filtro (máx. {{ maximo }}
        {{ maximo === 1 ? 'evento' : 'eventos' }}).
      </p>
    </template>
    <p v-if="semBairro > 0" class="legenda-mapa__naomapeado">
      <span class="legenda-mapa__naomapeado-cor" aria-hidden="true" />
      <span>Bairro não mapeado: <strong>{{ semBairro }}</strong> registros</span>
    </p>
  </div>
</template>
