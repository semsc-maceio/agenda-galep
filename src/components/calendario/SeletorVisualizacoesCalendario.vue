<script setup lang="ts">
import {
  VISUALIZACOES_CALENDARIO,
  type VisualizacaoCalendario,
} from '@/utils/calendario'

defineProps<{
  visualizacao: VisualizacaoCalendario
}>()

const emit = defineEmits<{
  selecionar: [visualizacao: VisualizacaoCalendario]
}>()
</script>

<template>
  <div class="dashboard-modo calendario-modo" role="tablist" aria-label="Visualizações do calendário">
    <button
      v-for="opcao in VISUALIZACOES_CALENDARIO"
      :key="opcao.valor"
      type="button"
      role="tab"
      class="dashboard-modo__botao"
      :class="{ 'dashboard-modo__botao--ativo': visualizacao === opcao.valor }"
      :aria-selected="visualizacao === opcao.valor"
      @click="emit('selecionar', opcao.valor)"
    >
      {{ opcao.rotulo }}
    </button>
  </div>
</template>
