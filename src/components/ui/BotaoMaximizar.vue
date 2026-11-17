<script setup lang="ts">
defineProps<{ maximizado: boolean }>()
const emit = defineEmits<{ alternar: [] }>()
</script>

<template>
  <button
    type="button"
    class="botao-maximizar"
    :aria-pressed="maximizado"
    :aria-label="maximizado ? 'Restaurar tamanho da visualização' : 'Maximizar visualização'"
    :title="maximizado ? 'Restaurar' : 'Maximizar'"
    @click="emit('alternar')"
  >
    <svg v-if="maximizado" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
    </svg>
    <svg v-else viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </svg>
  </button>
</template>
