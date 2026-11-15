<script setup lang="ts">
import { useStatusBadge } from '@/composables/useStatusBadge'
import type { StatusEvento } from '@/types/evento'

const props = defineProps<{ status: StatusEvento }>()

const { rotulo, icone, classe } = useStatusBadge(props)
</script>

<template>
  <span :class="classe">
    <span class="selo__icone" aria-hidden="true">{{ icone }}</span>
    {{ rotulo }}
  </span>
</template>
