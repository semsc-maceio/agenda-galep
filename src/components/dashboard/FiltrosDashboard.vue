<script setup lang="ts">
import { STATUSES_EVENTO } from '@/types/evento'
import { ROTULOS_STATUS } from '@/components/tabela/colunasEvento'
import type { StatusEvento } from '@/types/evento'
import type { Natureza } from '@/types/catalogo'
import type { BairroFiltro } from '@/composables/useDashboard'
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'

const props = defineProps<{
  anos: readonly number[]
  ano: number | null
  meses: readonly string[]
  mes: number | null
  dataInicio: string
  dataFim: string
  status: StatusEvento | ''
  naturezaId: string
  naturezas: readonly Natureza[]
  bairros: readonly BairroFiltro[]
  buscaBairro: string
  /** Filtro "Apenas interdição de via" (Marco 19). */
  apenasInterdicao: boolean
  /** Filtro "Apenas grande porte" (Marco 23). */
  apenasGrandePorte: boolean
}>()

const emit = defineEmits<{
  (e: 'selecionar-ano', evento: Event): void
  (e: 'selecionar-mes', evento: Event): void
  (e: 'atualizar-data-inicio', evento: Event): void
  (e: 'atualizar-data-fim', evento: Event): void
  (e: 'selecionar-status', evento: Event): void
  (e: 'selecionar-natureza', evento: Event): void
  (e: 'atualizar-busca', evento: Event): void
  (e: 'alternar-bairro', chave: string): void
  (e: 'limpar'): void
  (e: 'alternar-interdicao'): void
  (e: 'alternar-grande-porte'): void
}>()

const popoverAberto = ref(false)
const popoverRef = ref<HTMLElement | null>(null)

const bairrosSelecionados = computed(() =>
  props.bairros.filter((b: BairroFiltro) => b.selecionado).map((b: BairroFiltro) => b.chave)
)

const totalBairros = computed(() => props.bairros.length)
const erroPeriodo = computed(() => {
  if ((props.dataInicio === '') !== (props.dataFim === '')) {
    return 'Informe as duas datas para filtrar o período.'
  }
  if (props.dataInicio !== '' && props.dataFim < props.dataInicio) {
    return 'A data final deve ser igual ou posterior à inicial.'
  }
  return ''
})

function fecharPopover(): void {
  popoverAberto.value = false
}

function alternarBairroPopover(chave: string): void {
  emit('alternar-bairro', chave)
}

function limparBairros(): void {
  const selecionados = props.bairros.filter((b: BairroFiltro) => b.selecionado)
  for (const b of selecionados) {
    emit('alternar-bairro', b.chave)
  }
  fecharPopover()
}

function aoCliqueFora(evento: MouseEvent): void {
  if (popoverRef.value && !popoverRef.value.contains(evento.target as Node)) {
    fecharPopover()
  }
}

onMounted(() => {
  document.addEventListener('click', aoCliqueFora)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', aoCliqueFora)
})
</script>

<template>
  <section class="filtros-dashboard cartao" aria-label="Filtros do dashboard">
    <div class="filtros-dashboard__linha filtros-dashboard__linha--selecao">
      <!-- Ano -->
      <div class="filtros-dashboard__campo">
        <label for="filtro-ano" class="filtros-dashboard__rotulo">Ano</label>
        <select
          id="filtro-ano"
          class="filtros-dashboard__select"
          :value="ano === null ? 'todos' : String(ano)"
          @change="$emit('selecionar-ano', $event)"
        >
          <option value="todos">Todos os anos</option>
          <option v-for="a in anos" :key="a" :value="String(a)">{{ a }}</option>
        </select>
      </div>

      <!-- Mês -->
      <div class="filtros-dashboard__campo">
        <label for="filtro-mes" class="filtros-dashboard__rotulo">Mês</label>
        <select
          id="filtro-mes"
          class="filtros-dashboard__select"
          :value="mes === null ? 'todos' : String(mes)"
          @change="$emit('selecionar-mes', $event)"
        >
          <option value="todos">Todos os meses</option>
          <option v-for="(m, i) in meses" :key="i + 1" :value="String(i + 1)">{{ m }}</option>
        </select>
      </div>

      <!-- Status -->
      <div class="filtros-dashboard__campo">
        <label for="filtro-status" class="filtros-dashboard__rotulo">Status</label>
        <select
          id="filtro-status"
          class="filtros-dashboard__select"
          :value="status"
          @change="$emit('selecionar-status', $event)"
        >
          <option value="">Todos os status</option>
          <option v-for="s in STATUSES_EVENTO" :key="s" :value="s">{{ ROTULOS_STATUS[s] }}</option>
        </select>
      </div>

      <!-- Natureza -->
      <div class="filtros-dashboard__campo">
        <label for="filtro-natureza" class="filtros-dashboard__rotulo">Natureza</label>
        <select
          id="filtro-natureza"
          class="filtros-dashboard__select"
          :value="naturezaId"
          @change="$emit('selecionar-natureza', $event)"
        >
          <option value="">Todas as naturezas</option>
          <option v-for="n in naturezas" :key="n.id" :value="n.id">{{ n.nome }}</option>
        </select>
      </div>

      <div class="filtros-dashboard__campo">
        <label for="filtro-data-inicio" class="filtros-dashboard__rotulo">Data inicial</label>
        <input
          id="filtro-data-inicio"
          type="date"
          class="filtros-dashboard__select"
          :value="dataInicio"
          :max="dataFim || undefined"
          @input="$emit('atualizar-data-inicio', $event)"
        />
      </div>

      <div class="filtros-dashboard__campo">
        <label for="filtro-data-fim" class="filtros-dashboard__rotulo">Data final</label>
        <input
          id="filtro-data-fim"
          type="date"
          class="filtros-dashboard__select"
          :value="dataFim"
          :min="dataInicio || undefined"
          @input="$emit('atualizar-data-fim', $event)"
        />
      </div>
    </div>
    <p v-if="erroPeriodo" class="filtros-dashboard__erro-periodo" role="status">
      {{ erroPeriodo }}
    </p>

    <!-- Bairros: Compacto com chips + popover -->
    <div class="filtros-dashboard__linha filtros-dashboard__linha--secundaria">
      <div class="filtros-dashboard__bairros">
        <label class="filtros-dashboard__rotulo">Bairros</label>
        <div class="filtros-dashboard__bairros-container">
          <!-- Chips dos bairros selecionados -->
          <div
            v-if="bairrosSelecionados.length > 0"
            class="filtros-dashboard__chips"
            role="list"
            aria-label="Bairros selecionados"
          >
            <span
              v-for="chave in bairrosSelecionados"
              :key="chave"
              class="filtros-dashboard__chip"
              role="listitem"
            >
              <span class="filtros-dashboard__chip-nome">
                {{ props.bairros.find(b => b.chave === chave)?.nome ?? chave }}
              </span>
              <button
                type="button"
                class="filtros-dashboard__chip-remover"
                :aria-label="`Remover ${props.bairros.find(b => b.chave === chave)?.nome ?? chave}`"
                @click="alternarBairroPopover(chave)"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </span>
          </div>

          <!-- Linha com seletor de bairros + botão limpar filtros lado a lado -->
          <div class="filtros-dashboard__bairros-row">
            <!-- Botão popover -->
            <div ref="popoverRef" class="filtros-dashboard__popover-trigger">
              <button
                type="button"
                class="filtros-dashboard__popover-btn"
                :aria-expanded="popoverAberto"
                :aria-controls="popoverAberto ? 'bairros-popover' : undefined"
                aria-haspopup="listbox"
                @click="popoverAberto = !popoverAberto"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                  <polyline points="9 22 9 12 15 12 15 22" />
                </svg>
                <span class="filtros-dashboard__popover-label">
                  {{ bairrosSelecionados.length === 0
                    ? `Todos (${totalBairros})`
                    : `${bairrosSelecionados.length} selecionado${bairrosSelecionados.length !== 1 ? 's' : ''}` }}
                </span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              <!-- Popover com busca e lista -->
              <div
                v-if="popoverAberto"
                id="bairros-popover"
                class="filtros-dashboard__popover"
                role="listbox"
                aria-label="Selecionar bairros"
              >
                <div class="filtros-dashboard__popover-busca">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <input
                    type="search"
                    class="filtros-dashboard__busca-input"
                    placeholder="Buscar bairro..."
                    :value="buscaBairro"
                    aria-label="Buscar bairro"
                    @input="$emit('atualizar-busca', $event)"
                  />
                </div>
                <div class="filtros-dashboard__popover-acoes">
                  <button
                    type="button"
                    class="botao botao--fantasma botao--pequeno"
                    :disabled="bairrosSelecionados.length === 0"
                    @click="limparBairros"
                  >
                    Limpar seleção
                  </button>
                </div>
                <ul class="filtros-dashboard__popover-lista" role="listbox">
                  <li
                    v-for="bairro in props.bairros"
                    :key="bairro.chave"
                    class="filtros-dashboard__popover-item"
                    :class="{ 'filtros-dashboard__popover-item--selecionado': bairro.selecionado }"
                    role="option"
                    :aria-selected="bairro.selecionado"
                    @click="alternarBairroPopover(bairro.chave)"
                  >
                    <span class="filtros-dashboard__popover-item-nome">{{ bairro.nome }}</span>
                    <svg
                      v-if="bairro.selecionado"
                      width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                      class="filtros-dashboard__popover-check"
                      aria-hidden="true"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="filtros-dashboard__booleanos">
        <label class="filtros-dashboard__checkbox" for="filtro-interdicao">
          <input
            id="filtro-interdicao"
            type="checkbox"
            class="filtros-dashboard__checkbox-input"
            :checked="apenasInterdicao"
            @change="$emit('alternar-interdicao')"
          />
          <span class="filtros-dashboard__checkbox-texto">Apenas interdição de via</span>
        </label>
        <label class="filtros-dashboard__checkbox" for="filtro-grande-porte">
          <input
            id="filtro-grande-porte"
            type="checkbox"
            class="filtros-dashboard__checkbox-input"
            :checked="apenasGrandePorte"
            @change="$emit('alternar-grande-porte')"
          />
          <span class="filtros-dashboard__checkbox-texto">Apenas grande porte</span>
        </label>
      </div>

      <button
        type="button"
        class="limpar-filtros limpar-filtros--botao"
        @click="$emit('limpar')"
      >
        Limpar filtros
      </button>
    </div>
  </section>
</template>