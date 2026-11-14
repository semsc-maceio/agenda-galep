<script setup lang="ts">
import { useVisaoReservada } from '@/composables/useVisaoReservada'

const { titulo, descricao } = useVisaoReservada('calendario')
</script>

<template>
  <main class="reservada">
    <h1>{{ titulo }}</h1>
    <p>{{ descricao }}</p>
  </main>
</template>
