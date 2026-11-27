<script setup lang="ts">
import type { BairroMapa } from '@/types/dashboard'

defineProps<{
  bairro: BairroMapa | null
  ranking: readonly BairroMapa[]
  /** Oculta o ranking de top 5 (útil em modo mapa em tela cheia). */
  ocultar?: boolean
}>()

defineEmits<{
  (e: 'filtrar'): void
  (e: 'ir-tabela'): void
  (e: 'ir-calendario'): void
  (e: 'fechar'): void
  (e: 'selecionar', bairro: BairroMapa): void
}>()

const iconeClose = `
<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <line x1="18" y1="6" x2="6" y2="18" />
  <line x1="6" y1="6" x2="18" y2="18" />
</svg>
`

const iconeFiltro = `
<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
</svg>
`

const iconeTabela = `
<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
  <line x1="3" y1="9" x2="21" y2="9" />
  <line x1="9" y1="21" x2="9" y2="9" />
</svg>
`

const iconeCalendario = `
<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
  <line x1="16" y1="2" x2="16" y2="6" />
  <line x1="8" y1="2" x2="8" y2="6" />
  <line x1="3" y1="10" x2="21" y2="10" />
</svg>
`

function formatarNumero(valor: number): string {
  return valor.toLocaleString('pt-BR')
}

function formatarPublico(valor: number): string {
  if (valor >= 1000000) return `${(valor / 1000000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  if (valor >= 1000) return `${(valor / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
  return String(valor)
}
</script>

<template>
  <aside v-if="bairro" class="bairro-detalhe" aria-label="Detalhe do bairro" role="region">
    <header class="bairro-detalhe__cabecalho">
      <h3 class="bairro-detalhe__nome">{{ bairro.nome }}</h3>
      <button
        type="button"
        class="bairro-detalhe__fechar"
        aria-label="Fechar painel do bairro"
        @click="$emit('fechar')"
      >
        <!-- eslint-disable-next-line vue/no-v-html -->
        <span aria-hidden="true" v-html="iconeClose" />
      </button>
    </header>

    <div class="bairro-detalhe__badge">
      <span class="badge badge--primario">{{ formatarNumero(bairro.total) }} evento{{ bairro.total !== 1 ? 's' : '' }}</span>
    </div>

    <dl class="bairro-detalhe__grid">
      <div class="bairro-detalhe__item">
        <dt>Autorizados</dt>
        <dd class="bairro-detalhe__valor--sucesso">{{ formatarNumero(bairro.autorizados) }}</dd>
      </div>
      <div class="bairro-detalhe__item">
        <dt>Pendentes</dt>
        <dd class="bairro-detalhe__valor--alerta">{{ formatarNumero(bairro.pendentes) }}</dd>
      </div>
      <div class="bairro-detalhe__item">
        <dt>Indeferidos / Irregulares</dt>
        <dd class="bairro-detalhe__valor--perigo">{{ formatarNumero(bairro.total - bairro.autorizados - bairro.pendentes) }}</dd>
      </div>
      <div class="bairro-detalhe__item">
        <dt>Público estimado</dt>
        <dd class="bairro-detalhe__valor">{{ formatarPublico(bairro.publicoTotal) }}</dd>
      </div>
      <div class="bairro-detalhe__item">
        <dt>Grande porte (≥ 500)</dt>
        <dd class="bairro-detalhe__valor">{{ formatarNumero(bairro.grandePorte) }}</dd>
      </div>
      <div v-if="bairro.topLocal" class="bairro-detalhe__item">
        <dt>Local mais solicitado</dt>
        <dd class="bairro-detalhe__valor bairro-detalhe__valor--top-local">{{ bairro.topLocal }}</dd>
      </div>
    </dl>

    <div class="bairro-detalhe__acoes">
      <button
        type="button"
        class="botao botao--primario bairro-detalhe__botao"
        :aria-label="`Filtrar dashboard por ${bairro.nome}`"
        @click="$emit('filtrar')"
      >
        <!-- eslint-disable-next-line vue/no-v-html -->
        <span aria-hidden="true" v-html="iconeFiltro" />
        Filtrar dashboard
      </button>
      <button
        type="button"
        class="botao botao--secundario bairro-detalhe__botao"
        :aria-label="`Abrir ${bairro.nome} na tabela`"
        @click="$emit('ir-tabela')"
      >
        <!-- eslint-disable-next-line vue/no-v-html -->
        <span aria-hidden="true" v-html="iconeTabela" />
        Abrir na Tabela
      </button>
      <button
        type="button"
        class="botao botao--secundario bairro-detalhe__botao"
        :aria-label="`Abrir ${bairro.nome} no calendário`"
        @click="$emit('ir-calendario')"
      >
        <!-- eslint-disable-next-line vue/no-v-html -->
        <span aria-hidden="true" v-html="iconeCalendario" />
        Abrir no Calendário
      </button>
    </div>
  </aside>

  <aside v-if="!ocultar && !bairro" class="bairro-detalhe bairro-detalhe--ranking" aria-label="Ranking de bairros" role="region">
    <header class="bairro-detalhe__cabecalho bairro-detalhe__cabecalho--ranking">
      <h3 class="bairro-detalhe__nome">Top 5 Bairros</h3>
    </header>
    <p class="bairro-detalhe__vazio">Clique em um bairro no mapa ou na lista para ver o detalhe</p>
    <ol v-if="ranking.length > 0" class="bairro-detalhe__ranking" role="list">
      <li v-for="(item, index) in ranking.slice(0, 5)" :key="item.chave">
        <button
          type="button"
          class="bairro-detalhe__ranking-item"
          :aria-label="`Abrir detalhe de ${item.nome}: ${item.total} eventos`"
          @click="$emit('selecionar', item)"
        >
          <span class="bairro-detalhe__ranking-posicao">{{ index + 1 }}</span>
          <span class="bairro-detalhe__ranking-nome">{{ item.nome }}</span>
          <span class="bairro-detalhe__ranking-total">{{ formatarNumero(item.total) }}</span>
          <span class="bairro-detalhe__ranking-barra" aria-hidden="true">
            <span
              class="bairro-detalhe__ranking-preenchimento"
              :style="{ width: `${ranking[0] && ranking[0].total > 0 ? (item.total / ranking[0].total) * 100 : 0}%` }"
            />
          </span>
        </button>
      </li>
    </ol>
  </aside>
</template>