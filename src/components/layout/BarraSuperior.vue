<script setup lang="ts">
import { VISAOES } from '@/types/visao'
import type { VisaoId } from '@/types/visao'

defineProps<{
  visaoAtiva: VisaoId
  usuarioEmail: string
}>()

const emit = defineEmits<{
  (e: 'trocar-visao', id: VisaoId): void
  (e: 'sair'): void
}>()
</script>

<template>
  <header class="barra">
    <span class="barra__marca">Agenda de Eventos · SEMSC</span>

    <nav class="barra__visoes" aria-label="Visualização">
      <button
        v-for="visao in VISAOES"
        :key="visao.id"
        type="button"
        class="barra__visao"
        :class="{ 'barra__visao--ativa': visao.id === visaoAtiva }"
        :aria-current="visao.id === visaoAtiva ? 'page' : undefined"
        @click="emit('trocar-visao', visao.id)"
      >
        {{ visao.rotulo }}
      </button>
    </nav>

    <div class="barra__usuario">
      <span>{{ usuarioEmail }}</span>
      <button type="button" class="barra__sair" @click="emit('sair')">Sair</button>
    </div>
  </header>
</template>
