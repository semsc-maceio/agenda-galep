<script setup lang="ts">
import type { CartaoPronto } from '@/composables/useDashboard'
import type { StatusEvento } from '@/types/evento'

defineProps<{
  titulo: string
  periodo: string
  cartao: CartaoPronto
}>()

defineEmits<{
  (e: 'selecionar', status: StatusEvento): void
}>()
</script>

<template>
  <article class="cartao-resumo">
    <header class="cartao-resumo__cabecalho">
      <h2 class="cartao-resumo__titulo">{{ titulo }}</h2>
      <p class="cartao-resumo__periodo">{{ periodo }}</p>
    </header>
    <ul class="cartao-resumo__linhas">
      <li v-for="linha in cartao.linhas" :key="linha.status">
        <button
          type="button"
          class="cartao-resumo__linha"
          :title="`Ver ${linha.rotulo} na tabela`"
          @click="$emit('selecionar', linha.status)"
        >
          <span class="cartao-resumo__rotulo">{{ linha.rotulo }}</span>
          <span class="cartao-resumo__trilho" aria-hidden="true">
            <span
              class="cartao-resumo__barra"
              :class="`cartao-resumo__barra--${linha.status.toLowerCase()}`"
              :style="{ width: `${linha.largura}%` }"
            />
          </span>
          <span class="cartao-resumo__total">{{ linha.total }}</span>
        </button>
      </li>
    </ul>
    <footer class="cartao-resumo__rodape">
      <span>Total</span>
      <strong>{{ cartao.total }}</strong>
    </footer>
  </article>
</template>
