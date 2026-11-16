<script setup lang="ts">
import { useModal } from '@/composables/useModal'
import type { ModalProps, ModalEmits } from '@/composables/useModal'

const props = defineProps<ModalProps>()
const emit = defineEmits<ModalEmits>()

const { estilo, aoMontar, fechar, aoTecla, aoClicarFundo } = useModal(props, emit)
</script>

<template>
  <div class="modal" :style="{ zIndex: estilo.zIndex }" @click="aoClicarFundo" @keydown="aoTecla">
    <div
      :ref="aoMontar"
      class="modal__caixa"
      role="dialog"
      aria-modal="true"
      :aria-label="titulo"
      :style="{ maxWidth: estilo.maxWidth }"
      tabindex="-1"
    >
      <header class="modal__cabecalho">
        <h2 class="modal__titulo">{{ titulo }}</h2>
        <button type="button" class="modal__fechar" aria-label="Fechar" @click="fechar">×</button>
      </header>
      <div class="modal__corpo">
        <slot />
      </div>
    </div>
  </div>
</template>
