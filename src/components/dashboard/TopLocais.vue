<script setup lang="ts">
import { computed } from 'vue'
import type { TopLocal } from '@/types/dashboard'

const props = defineProps<{
  items: readonly TopLocal[]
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

const maxTotal = computed(() => Math.max(1, ...props.items.map((i: TopLocal) => i.total)))
</script>

<template>
  <section class="inteligencia-urbana" aria-labelledby="top-locais-titulo">
    <header class="inteligencia-urbana__cabecalho">
      <h3 id="top-locais-titulo" class="inteligencia-urbana__titulo">{{ titulo }}</h3>
      <p class="top-locais__legenda">Aut. = autorizados · Pend. = pendentes</p>
    </header>
    <ul class="inteligencia-urbana__lista top-locais__lista" role="list">
      <li
        v-for="(item, index) in items"
        :key="item.localChave"
        class="top-locais__item"
      >
        <span class="top-locais__posicao">{{ index + 1 }}</span>
        <div class="top-locais__info">
          <span class="top-locais__local">{{ item.localChave }}</span>
          <span v-if="item.bairroNome" class="top-locais__bairro">{{ item.bairroNome }}</span>
        </div>
        <div class="top-locais__totais">
          <span class="top-locais__eventos">{{ formatarNumero(item.total) }} evento{{ item.total !== 1 ? 's' : '' }}</span>
          <span class="top-locais__publico">{{ formatarPublico(item.publicoTotal) }} pessoas</span>
        </div>
        <div class="top-locais__status">
          <span
            v-if="item.autorizados > 0"
            class="badge badge--sucesso top-locais__badge"
            :title="`${item.autorizados} evento${item.autorizados !== 1 ? 's' : ''} autorizado${item.autorizados !== 1 ? 's' : ''}`"
          >{{ item.autorizados }} aut.</span>
          <span
            v-if="item.pendentes > 0"
            class="badge badge--alerta top-locais__badge"
            :title="`${item.pendentes} evento${item.pendentes !== 1 ? 's' : ''} pendente${item.pendentes !== 1 ? 's' : ''}`"
          >{{ item.pendentes }} pend.</span>
        </div>
        <div
          class="top-locais__barra-container"
          role="img"
          :aria-label="`${item.localChave}: ${item.total} eventos`"
        >
          <div
            class="top-locais__barra"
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