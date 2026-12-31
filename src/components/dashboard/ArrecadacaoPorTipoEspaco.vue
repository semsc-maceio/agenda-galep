<script setup lang="ts">
import { computed } from 'vue'
import type { ArrecadacaoPorTipoEspacoItem } from '@/types/dashboard'
import { formatarMoeda, formatarNumero } from '@/utils/formatacao'

const props = defineProps<{
  itens: readonly ArrecadacaoPorTipoEspacoItem[]
}>()

function normalizarRotulo(nome: string): string {
  const chave = nome.trim().toUpperCase()
  if (chave === 'NAO CLASSIFICADO' || chave === 'NÃO CLASSIFICADO' || chave === '') {
    return 'Não Classificado'
  }
  const mapa: Record<string, string> = {
    RUA: 'Rua',
    AVENIDA: 'Avenida',
    'PRAÇA': 'Praça',
    PRACA: 'Praça',
    ORLA: 'Orla',
    ESCOLA: 'Escola',
  }
  return mapa[chave] ?? nome.charAt(0).toUpperCase() + nome.slice(1).toLowerCase()
}

const itensOrdenados = computed(() =>
  [...(props.itens ?? [])]
    .map((item) => ({ ...item, rotulo: normalizarRotulo(item.nome) }))
    .sort((a, b) => b.valor - a.valor || a.rotulo.localeCompare(b.rotulo, 'pt-BR')),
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
  <section class="tributario-card tributario-tipo-espaco" aria-labelledby="arrecadacao-espaco-titulo">
    <header class="tributario-card__cabecalho">
      <div>
        <h3 id="arrecadacao-espaco-titulo" class="tributario-card__titulo">
          Arrecadação por Tipo de Espaço
        </h3>
        <p class="tributario-card__subtitulo">Participação de cada tipo de espaço na arrecadação</p>
      </div>
    </header>

    <ul v-if="itensOrdenados.length > 0" class="tributario-barras" role="list">
      <li v-for="item in itensOrdenados" :key="item.nome" class="tributario-barras__item">
        <div class="tributario-barras__linha">
          <span class="tributario-barras__nome">{{ item.rotulo }}</span>
          <span class="tributario-barras__valores">
            <strong>{{ formatarMoeda(item.valor) }}</strong>
            <small class="tributario-barras__pct">{{ formatarPercentual(item.pct) }}</small>
          </span>
        </div>
        <span
          class="tributario-barras__trilho"
          role="img"
          :aria-label="`${item.rotulo}: ${formatarMoeda(item.valor)} (${formatarPercentual(item.pct)})`"
        >
          <span
            class="tributario-barras__preenchimento"
            :style="{ width: `${larguraBarra(item.valor)}%` }"
          />
        </span>
        <p class="tributario-barras__detalhe">
          {{ formatarNumero(item.totalEventos) }} evento{{ item.totalEventos !== 1 ? 's' : '' }} tributado{{ item.totalEventos !== 1 ? 's' : '' }}
        </p>
      </li>
    </ul>
    <p v-else class="dashboard-grafico__vazio">Sem arrecadação para o filtro atual</p>
  </section>
</template>
