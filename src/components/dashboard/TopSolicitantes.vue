<script setup lang="ts">
import { computed } from 'vue'
import type { TopSolicitante } from '@/types/dashboard'

const props = defineProps<{
  itens: readonly TopSolicitante[]
  titulo: string
  totalEventos: number
}>()

const maximo = computed(() => Math.max(1, ...props.itens.map((item) => item.total)))
const somaItens = computed(() =>
  props.itens.reduce((soma, item) => soma + item.total, 0),
)
const denominador = computed(() =>
  props.totalEventos > 0 ? props.totalEventos : somaItens.value,
)

function formatarNumero(valor: number): string {
  return valor.toLocaleString('pt-BR')
}

function percentual(total: number): number {
  if (denominador.value <= 0) return 0
  return (total / denominador.value) * 100
}

function formatarPercentual(valor: number): string {
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}

function larguraBarra(total: number): number {
  if (total <= 0) return 0
  return Math.max(2, (total / maximo.value) * 100)
}
</script>

<template>
  <section class="inteligencia-urbana ranking-top" aria-labelledby="top-solicitantes-titulo">
    <header class="inteligencia-urbana__cabecalho">
      <h3 id="top-solicitantes-titulo" class="inteligencia-urbana__titulo">{{ titulo }}</h3>
      <p class="top-locais__legenda">
        Top 10 por volume · {{ formatarNumero(somaItens) }} evento{{ somaItens !== 1 ? 's' : '' }}
      </p>
    </header>

    <ol v-if="itens.length > 0" class="ranking-top__lista" role="list">
      <li
        v-for="(item, index) in itens"
        :key="item.responsavel"
        class="ranking-top__item"
      >
        <span class="ranking-top__posicao">{{ index + 1 }}</span>
        <div class="ranking-top__info">
          <span class="ranking-top__nome" :title="item.responsavel">{{ item.responsavel }}</span>
          <span class="ranking-top__detalhe">
            {{ formatarPercentual(percentual(item.total)) }} do total
          </span>
        </div>
        <span class="ranking-top__total">
          {{ formatarNumero(item.total) }}
          <small>evento{{ item.total !== 1 ? 's' : '' }}</small>
        </span>
        <span
          class="ranking-top__barra-container"
          role="img"
          :aria-label="`${item.responsavel}: ${formatarNumero(item.total)} eventos (${formatarPercentual(percentual(item.total))})`"
        >
          <span
            class="ranking-top__barra"
            :style="{ width: `${larguraBarra(item.total)}%` }"
          />
        </span>
      </li>
    </ol>
    <p v-else class="dashboard-grafico__vazio">Sem dados para o filtro atual</p>
  </section>
</template>
