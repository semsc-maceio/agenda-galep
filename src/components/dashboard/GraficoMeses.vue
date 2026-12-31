<script setup lang="ts">
import { computed } from 'vue'
import type { ContagemMes } from '@/types/dashboard'

const props = defineProps<{
  meses: readonly ContagemMes[]
  titulo: string
  subtitulo?: string
}>()

const MESES_CURTOS = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
] as const

const dados = computed(() =>
  MESES_CURTOS.map((rotulo, indice) => {
    const mes = indice + 1
    const encontrado = props.meses.find((item) => item.mes === mes)
    return { mes, rotulo, total: encontrado?.total ?? 0 }
  }),
)

const maximo = computed(() => Math.max(1, ...dados.value.map((item) => item.total)))
const totalPeriodo = computed(() => dados.value.reduce((soma, item) => soma + item.total, 0))

function formatarNumero(valor: number): string {
  return valor.toLocaleString('pt-BR')
}

function alturaPercentual(total: number): number {
  if (total <= 0) return 0
  return Math.max(4, (total / maximo.value) * 100)
}
</script>

<template>
  <section class="dashboard-grafico" aria-labelledby="grafico-meses-titulo">
    <header class="dashboard-grafico__cabecalho">
      <div>
        <h3 id="grafico-meses-titulo" class="dashboard-grafico__titulo">{{ titulo }}</h3>
        <p v-if="subtitulo" class="dashboard-grafico__subtitulo">{{ subtitulo }}</p>
      </div>
      <span class="dashboard-grafico__total">
        {{ formatarNumero(totalPeriodo) }} evento{{ totalPeriodo !== 1 ? 's' : '' }}
      </span>
    </header>

    <ol class="grafico-meses" role="list">
      <li
        v-for="item in dados"
        :key="item.mes"
        class="grafico-meses__item"
        :aria-label="`${item.rotulo}: ${formatarNumero(item.total)} eventos`"
      >
        <span class="grafico-meses__valor">{{ formatarNumero(item.total) }}</span>
        <span class="grafico-meses__trilho" aria-hidden="true">
          <span
            class="grafico-meses__barra"
            :style="{ height: `${alturaPercentual(item.total)}%` }"
          />
        </span>
        <span class="grafico-meses__rotulo">{{ item.rotulo }}</span>
      </li>
    </ol>
  </section>
</template>
