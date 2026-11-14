<script setup lang="ts">
import { useVisaoReservada } from '@/composables/useVisaoReservada'

const { descricao } = useVisaoReservada('tabela')
</script>

<template>
  <main class="reservada">
    <h1>Importação de CSV</h1>
    <p>Feature 0: upload, mapeamento de cabeçalhos, prévia e gravação em lotes (Marco 2). Acesso de administrador.</p>
    <p class="reservada__nota">{{ descricao }}</p>
  </main>
</template>
