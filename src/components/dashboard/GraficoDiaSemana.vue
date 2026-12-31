<script setup lang="ts">
import { computed } from 'vue'
import type { ContagemDiaSemana } from '@/types/dashboard'

const props = defineProps<{
  dias: readonly ContagemDiaSemana[]
  titulo: string
  subtitulo?: string
  totalEventos?: number
}>()

const DIAS = [
  'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo',
] as const

const dados = computed(() =>
  DIAS.map((rotulo, indice) => {
    const diaSemana = indice + 1
    const encontrado = props.dias.find((item) => item.diaSemana === diaSemana)
    return {
      diaSemana,
      rotulo,
      total: encontrado?.total ?? 0,
      fimDeSemana: diaSemana >= 6,
    }
  }),
)

const maximo = computed(() => Math.max(1, ...dados.value.map((item) => item.total)))
const pico = computed(() => {
  let maior = dados.value[0]
  for (const item of dados.value) {
    if (maior === undefined || item.total > maior.total) maior = item
  }
  return maior?.rotulo ?? '—'
})
const somaDias = computed(() => dados.value.reduce((soma, item) => soma + item.total, 0))
const denominador = computed(() =>
  props.totalEventos !== undefined && props.totalEventos > 0 ? props.totalEventos : somaDias.value,
)

function formatarNumero(valor: number): string {
  return valor.toLocaleString('pt-BR')
}

function percentual(total: number): number {
  if (denominador.value <= 0) return 0
  return (total / denominador.value) * 100
}

function larguraBarra(total: number): number {
  if (total <= 0) return 0
  return Math.max(3, (total / maximo.value) * 100)
}

function formatarPercentual(valor: number): string {
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}
</script>

<template>
  <section class="dashboard-grafico" aria-labelledby="grafico-dias-titulo">
    <header class="dashboard-grafico__cabecalho">
      <div>
        <h3 id="grafico-dias-titulo" class="dashboard-grafico__titulo">{{ titulo }}</h3>
        <p v-if="subtitulo" class="dashboard-grafico__subtitulo">{{ subtitulo }}</p>
      </div>
      <span class="dashboard-grafico__total">
        Pico: {{ pico }}
      </span>
    </header>

    <ul class="grafico-dias" role="list">
      <li
        v-for="item in dados"
        :key="item.diaSemana"
        class="grafico-dias__item"
        :class="{ 'grafico-dias__item--fim-semana': item.fimDeSemana }"
      >
        <span class="grafico-dias__rotulo">{{ item.rotulo }}</span>
        <span
          class="grafico-dias__barra-container"
          role="img"
          :aria-label="`${item.rotulo}: ${formatarNumero(item.total)} eventos (${formatarPercentual(percentual(item.total))})`"
        >
          <span
            class="grafico-dias__barra"
            :style="{ width: `${larguraBarra(item.total)}%` }"
          />
        </span>
        <span class="grafico-dias__valor">
          {{ formatarNumero(item.total) }}
          <small>{{ formatarPercentual(percentual(item.total)) }}</small>
        </span>
      </li>
    </ul>
  </section>
</template>
