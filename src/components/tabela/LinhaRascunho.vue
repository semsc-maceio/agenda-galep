<script setup lang="ts">
import { useLinhaRascunho } from '@/composables/useLinhaRascunho'
import type { LinhaRascunhoProps, LinhaRascunhoEmits } from '@/composables/useLinhaRascunho'

const props = defineProps<LinhaRascunhoProps>()
const emit = defineEmits<LinhaRascunhoEmits>()

const { colspan, novo } = useLinhaRascunho(props, emit)
</script>

<template>
  <tr class="tabela__rascunho">
    <td :colspan="colspan">
      <button type="button" class="rascunho" @click="novo">
        <span class="rascunho__mais" aria-hidden="true">+</span>
        <span class="rascunho__texto">
          <strong>Novo evento</strong>
          <small>Linha de rascunho · clique ou pressione Enter para abrir o formulário</small>
        </span>
      </button>
    </td>
  </tr>
</template>
