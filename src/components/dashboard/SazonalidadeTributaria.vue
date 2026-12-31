<script setup lang="ts">
import { computed } from 'vue'
import type { SazonalidadeTributariaItem } from '@/types/dashboard'
import { formatarMoeda } from '@/utils/formatacao'

const props = defineProps<{
  itens: readonly SazonalidadeTributariaItem[]
}>()

const MESES_CURTOS = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
] as const

const dados = computed(() =>
  MESES_CURTOS.map((rotulo, indice) => {
    const mes = indice + 1
    const encontrado = (props.itens ?? []).find((item) => item.mes === mes)
    const valor = encontrado?.valor ?? 0
    return { mes, rotulo, valor, rotuloValor: formatarValorCompacto(valor) }
  }),
)

const maximo = computed(() => Math.max(1, ...dados.value.map((item) => item.valor)))
const total = computed(() => dados.value.reduce((soma, item) => soma + item.valor, 0))

function formatarValorCompacto(valor: number): string {
  if (valor <= 0) return 'R$ 0'
  if (valor >= 1_000_000) {
    return `R$ ${(valor / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}mi`
  }
  if (valor >= 1000) {
    return `R$ ${(valor / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`
  }
  return `R$ ${valor.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`
}

function alturaPercentual(valor: number): number {
  if (valor <= 0) return 0
  return Math.max(4, (valor / maximo.value) * 100)
}
</script>

<template>
  <section class="dashboard-grafico tributario-grafico" aria-labelledby="sazonalidade-tributaria-titulo">
    <header class="dashboard-grafico__cabecalho">
      <div>
        <h3 id="sazonalidade-tributaria-titulo" class="dashboard-grafico__titulo">
          Sazonalidade de Arrecadação
        </h3>
        <p class="dashboard-grafico__subtitulo">Arrecadação por mês no período filtrado</p>
      </div>
      <span class="dashboard-grafico__total">{{ formatarMoeda(total) }}</span>
    </header>

    <ol class="grafico-meses" role="list">
      <li
        v-for="item in dados"
        :key="item.mes"
        class="grafico-meses__item"
        :aria-label="`${item.rotulo}: ${formatarMoeda(item.valor)}`"
      >
        <span class="grafico-meses__valor tributario-sazonalidade__valor">{{ item.rotuloValor }}</span>
        <span class="grafico-meses__trilho" aria-hidden="true">
          <span
            class="grafico-meses__barra"
            :style="{ height: `${alturaPercentual(item.valor)}%` }"
          />
        </span>
        <span class="grafico-meses__rotulo">{{ item.rotulo }}</span>
      </li>
    </ol>
  </section>
</template>
