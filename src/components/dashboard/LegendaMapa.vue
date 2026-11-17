<script setup lang="ts">
import { FAIXAS_ESCALA } from '@/utils/escalaMapa'

defineProps<{
  /** Eventos com bairro não reconhecido (RF-3.2): indicador fora do mapa. */
  semBairro: number
}>()
</script>

<template>
  <div class="legenda-mapa" aria-label="Legenda do mapa">
    <p class="legenda-mapa__titulo">Eventos por bairro</p>
    <ul class="legenda-mapa__faixas">
      <li v-for="faixa in FAIXAS_ESCALA" :key="faixa.rotulo" class="legenda-mapa__faixa">
        <span class="legenda-mapa__cor" :style="{ backgroundColor: faixa.cor }" aria-hidden="true" />
        <span class="legenda-mapa__rotulo">{{ faixa.rotulo }}</span>
      </li>
    </ul>
    <p class="legenda-mapa__desconhecido">
      Bairro desconhecido: <strong>{{ semBairro }}</strong> {{ semBairro === 1 ? 'registro' : 'registros' }}
    </p>
  </div>
</template>
