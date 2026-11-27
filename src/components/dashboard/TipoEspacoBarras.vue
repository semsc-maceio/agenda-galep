<script setup lang="ts">
import { computed } from 'vue'
import type { TipoEspacoAgregado } from '@/types/dashboard'

const props = defineProps<{
  items: readonly TipoEspacoAgregado[]
  titulo: string
}>()

function formatarNumero(valor: number): string {
  return valor.toLocaleString('pt-BR')
}

function formatarPublico(valor: number): string {
  if (valor >= 1000000) return `${(valor / 1000000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  if (valor >= 1000) return `${(valor / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
  return String(valor)
}

const maxTotal = computed(() => Math.max(1, ...props.items.map((i: TipoEspacoAgregado) => i.total)))
</script>

<template>
  <section class="inteligencia-urbana" aria-labelledby="tipo-espaco-titulo">
    <header class="inteligencia-urbana__cabecalho">
      <h3 id="tipo-espaco-titulo" class="inteligencia-urbana__titulo">{{ titulo }}</h3>
    </header>
    <ul class="inteligencia-urbana__lista" role="list">
      <li
        v-for="item in items"
        :key="item.nome"
        class="inteligencia-urbana__item"
      >
        <div class="inteligencia-urbana__info">
          <span class="inteligencia-urbana__nome">{{ item.nome }}</span>
          <span class="inteligencia-urbana__totais">
            <span class="inteligencia-urbana__eventos">{{ formatarNumero(item.total) }} evento{{ item.total !== 1 ? 's' : '' }}</span>
            <span class="inteligencia-urbana__publico">{{ formatarPublico(item.publicoTotal) }} pessoas</span>
          </span>
        </div>
        <div class="inteligencia-urbana__barra-container" role="img" :aria-label="`${item.nome}: ${item.total} eventos`">
          <div
            class="inteligencia-urbana__barra"
            :style="{ width: `${(item.total / maxTotal) * 100}%` }"
          />
        </div>
      </li>
      <li v-if="items.length === 0" class="inteligencia-urbana__vazio">
        Sem dados para o filtro atual
      </li>
    </ul>
  </section>
</template>