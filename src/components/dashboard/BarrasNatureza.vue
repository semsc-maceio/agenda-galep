<script setup lang="ts">
import { computed } from 'vue'
import type { ContagemNatureza } from '@/types/dashboard'

const props = defineProps<{
  itens: readonly ContagemNatureza[]
  titulo: string
  totalEventos: number
}>()

const itensOrdenados = computed(() =>
  [...props.itens].sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR')),
)

const maximo = computed(() => Math.max(1, ...itensOrdenados.value.map((item) => item.total)))
const somaItens = computed(() =>
  itensOrdenados.value.reduce((soma, item) => soma + item.total, 0),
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
  <section class="dashboard-grafico" aria-labelledby="grafico-natureza-titulo">
    <header class="dashboard-grafico__cabecalho">
      <div>
        <h3 id="grafico-natureza-titulo" class="dashboard-grafico__titulo">{{ titulo }}</h3>
        <p class="dashboard-grafico__subtitulo">Ordenado do maior para o menor</p>
      </div>
      <span class="dashboard-grafico__total">
        {{ formatarNumero(somaItens) }} evento{{ somaItens !== 1 ? 's' : '' }}
      </span>
    </header>

    <ul v-if="itensOrdenados.length > 0" class="grafico-categorias" role="list">
      <li v-for="item in itensOrdenados" :key="item.nome" class="grafico-categorias__item">
        <div class="grafico-categorias__linha">
          <span class="grafico-categorias__nome">{{ item.nome }}</span>
          <span class="grafico-categorias__valores">
            <strong>{{ formatarNumero(item.total) }}</strong>
            <small>{{ formatarPercentual(percentual(item.total)) }}</small>
          </span>
        </div>
        <span
          class="grafico-categorias__barra-container"
          role="img"
          :aria-label="`${item.nome}: ${formatarNumero(item.total)} eventos (${formatarPercentual(percentual(item.total))})`"
        >
          <span
            class="grafico-categorias__barra"
            :style="{ width: `${larguraBarra(item.total)}%` }"
          />
        </span>
      </li>
    </ul>
    <p v-else class="dashboard-grafico__vazio">Sem dados para o filtro atual</p>
  </section>
</template>
