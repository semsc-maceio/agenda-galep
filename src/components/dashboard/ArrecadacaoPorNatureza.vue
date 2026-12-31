<script setup lang="ts">
import { computed } from 'vue'
import type { ArrecadacaoPorNaturezaItem } from '@/types/dashboard'
import { formatarMoeda } from '@/utils/formatacao'

const props = defineProps<{
  itens: readonly ArrecadacaoPorNaturezaItem[]
}>()

const itensOrdenados = computed(() =>
  [...(props.itens ?? [])].sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, 'pt-BR')),
)

const maximo = computed(() => Math.max(1, ...itensOrdenados.value.map((item) => item.valor)))

function formatarPercentual(valor: number): string {
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}

function larguraBarra(valor: number): number {
  if (valor <= 0) return 0
  return Math.max(2, (valor / maximo.value) * 100)
}
</script>

<template>
  <section class="dashboard-grafico tributario-grafico" aria-labelledby="arrecadacao-natureza-titulo">
    <header class="dashboard-grafico__cabecalho">
      <div>
        <h3 id="arrecadacao-natureza-titulo" class="dashboard-grafico__titulo">
          Arrecadação por Natureza
        </h3>
        <p class="dashboard-grafico__subtitulo">Ordenado do maior para o menor no período filtrado</p>
      </div>
    </header>

    <ul v-if="itensOrdenados.length > 0" class="tributario-barras" role="list">
      <li v-for="item in itensOrdenados" :key="item.nome" class="tributario-barras__item">
        <div class="tributario-barras__linha">
          <span class="tributario-barras__nome">{{ item.nome }}</span>
          <span class="tributario-barras__valores">
            <strong>{{ formatarMoeda(item.valor) }}</strong>
            <small class="tributario-barras__pct">{{ formatarPercentual(item.pct) }}</small>
          </span>
        </div>
        <span
          class="tributario-barras__trilho"
          role="img"
          :aria-label="`${item.nome}: ${formatarMoeda(item.valor)} (${formatarPercentual(item.pct)})`"
        >
          <span
            class="tributario-barras__preenchimento"
            :style="{ width: `${larguraBarra(item.valor)}%` }"
          />
        </span>
        <p class="tributario-barras__detalhe">
          Ticket Médio:
          <strong>{{ item.ticketMedio === null ? '—' : formatarMoeda(item.ticketMedio) }}</strong>
          · {{ item.eventosTributados }} evento{{ item.eventosTributados !== 1 ? 's' : '' }} tributado{{ item.eventosTributados !== 1 ? 's' : '' }}
        </p>
      </li>
    </ul>
    <p v-else class="dashboard-grafico__vazio">Sem arrecadação para o filtro atual</p>
  </section>
</template>
