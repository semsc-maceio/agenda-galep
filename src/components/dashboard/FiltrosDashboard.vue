<script setup lang="ts">
import { STATUSES_EVENTO } from '@/types/evento'
import { ROTULOS_STATUS } from '@/components/tabela/colunasEvento'
import type { StatusEvento } from '@/types/evento'
import type { Natureza } from '@/types/catalogo'
import type { BairroFiltro } from '@/composables/useDashboard'

defineProps<{
  anos: readonly number[]
  ano: number | null
  meses: readonly string[]
  mes: number | null
  status: StatusEvento | ''
  naturezaId: string
  naturezas: readonly Natureza[]
  bairros: readonly BairroFiltro[]
  buscaBairro: string
}>()

defineEmits<{
  (e: 'selecionar-ano', evento: Event): void
  (e: 'selecionar-mes', evento: Event): void
  (e: 'selecionar-status', evento: Event): void
  (e: 'selecionar-natureza', evento: Event): void
  (e: 'atualizar-busca', evento: Event): void
  (e: 'alternar-bairro', chave: string): void
  (e: 'limpar'): void
}>()
</script>

<template>
  <section class="filtros-dashboard cartao" aria-label="Filtros do dashboard">
    <div class="filtros-dashboard__linha">
      <label class="filtros-dashboard__campo">
        <span class="filtros-dashboard__rotulo">Ano</span>
        <select
          class="filtro"
          :value="ano ?? 'todos'"
          aria-label="Ano"
          @change="$emit('selecionar-ano', $event)"
        >
          <option v-for="a in anos" :key="a" :value="a">{{ a }}</option>
          <option value="todos">Todos os anos</option>
        </select>
      </label>

      <label class="filtros-dashboard__campo">
        <span class="filtros-dashboard__rotulo">Mês</span>
        <select
          class="filtro"
          :value="mes ?? 'todos'"
          aria-label="Mês"
          @change="$emit('selecionar-mes', $event)"
        >
          <option value="todos">Todos os meses</option>
          <option v-for="(nome, i) in meses" :key="nome" :value="i + 1">{{ nome }}</option>
        </select>
      </label>

      <label class="filtros-dashboard__campo">
        <span class="filtros-dashboard__rotulo">Status</span>
        <select
          class="filtro"
          :value="status"
          aria-label="Status"
          @change="$emit('selecionar-status', $event)"
        >
          <option value="">Todos os status</option>
          <option v-for="s in STATUSES_EVENTO" :key="s" :value="s">{{ ROTULOS_STATUS[s] }}</option>
        </select>
      </label>

      <label class="filtros-dashboard__campo">
        <span class="filtros-dashboard__rotulo">Natureza</span>
        <select
          class="filtro"
          :value="naturezaId"
          aria-label="Natureza"
          @change="$emit('selecionar-natureza', $event)"
        >
          <option value="">Todas as naturezas</option>
          <option v-for="n in naturezas" :key="n.id" :value="n.id">{{ n.nome }}</option>
        </select>
      </label>

      <button type="button" class="limpar-filtros" @click="$emit('limpar')">
        Limpar filtros
      </button>
    </div>

    <fieldset class="filtros-dashboard__bairros">
      <legend class="filtros-dashboard__rotulo">Bairros</legend>
      <label class="filtros-dashboard__busca">
        <svg class="filtros-dashboard__busca-icone" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-3.5-3.5" />
        </svg>
        <input
          type="search"
          class="filtros-dashboard__busca-campo"
          placeholder="Buscar bairro…"
          aria-label="Buscar bairro"
          :value="buscaBairro"
          @input="$emit('atualizar-busca', $event)"
        />
      </label>
      <ul class="filtros-dashboard__lista">
        <li v-for="bairro in bairros" :key="bairro.chave">
          <label
            class="filtros-dashboard__bairro"
            :class="{ 'filtros-dashboard__bairro--selecionado': bairro.selecionado }"
          >
            <input
              type="checkbox"
              class="filtros-dashboard__checkbox"
              :checked="bairro.selecionado"
              @change="$emit('alternar-bairro', bairro.chave)"
            />
            <span>{{ bairro.nome }}</span>
          </label>
        </li>
        <li v-if="bairros.length === 0" class="filtros-dashboard__vazio">
          Nenhum bairro encontrado.
        </li>
      </ul>
    </fieldset>
  </section>
</template>
