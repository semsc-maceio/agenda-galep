<script setup lang="ts">
import { useTextoDestacado } from '@/composables/useTextoDestacado'

const props = defineProps<{ texto: string; termos: readonly string[] }>()

const { segmentos } = useTextoDestacado(props)
</script>

<template>
  <template v-if="termos.length > 0">
    <template v-for="(segmento, i) in segmentos" :key="i">
      <mark v-if="segmento.destacado" class="destaque">{{ segmento.texto }}</mark>
      <template v-else>{{ segmento.texto }}</template>
    </template>
  </template>
  <template v-else>{{ texto }}</template>
</template>
