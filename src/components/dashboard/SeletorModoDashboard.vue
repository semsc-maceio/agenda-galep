<script setup lang="ts">
import {
  useSeletorModoDashboard,
  type SeletorModoDashboardEmits,
  type SeletorModoDashboardProps,
} from '@/composables/useSeletorModoDashboard'

const props = defineProps<SeletorModoDashboardProps>()
const emit = defineEmits<SeletorModoDashboardEmits>()

const { opcoes, selecionar } = useSeletorModoDashboard(props, emit)
</script>

<template>
  <div class="dashboard-modo" role="tablist" aria-label="Modo de análise do dashboard">
    <button
      v-for="opcao in opcoes"
      :key="opcao.valor"
      type="button"
      role="tab"
      class="dashboard-modo__botao"
      :class="{ 'dashboard-modo__botao--ativo': modo === opcao.valor }"
      :aria-selected="modo === opcao.valor"
      @click="selecionar(opcao.valor)"
    >
      <!-- eslint-disable-next-line vue/no-v-html -->
      <span class="dashboard-modo__icone" aria-hidden="true" v-html="opcao.icone" />
      <span>{{ opcao.rotulo }}</span>
    </button>
  </div>
</template>
