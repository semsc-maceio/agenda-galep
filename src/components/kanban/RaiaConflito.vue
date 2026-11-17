<script setup lang="ts">
import CardConflito from '@/components/kanban/CardConflito.vue'
import { useRaiaConflito } from '@/composables/useRaiaConflito'
import type { RaiaConflitoProps } from '@/composables/useRaiaConflito'
import type { EventoConflitanteResumo } from '@/types/conflito'
import type { ColunaKanban } from '@/types/kanban'

const props = defineProps<RaiaConflitoProps>()
defineEmits<{
  (e: 'abrir', evento: EventoConflitanteResumo): void
  (e: 'mover', raiaId: string, eventoId: string, destino: ColunaKanban): void
  (e: 'soltar', raiaId: string, eventoId: string, destino: ColunaKanban): void
  (e: 'arrastar', eventoId: string): void
  (e: 'arrastarFim'): void
}>()

const { colunas, rotuloTipo, rotuloLocal } = useRaiaConflito(props)
</script>

<template>
  <section
    class="raia"
    :class="[
      `raia--${visao.raia.grupo.tipo.toLowerCase().replace('_', '-')}`,
      { 'raia--resolvida': visao.raia.resolvida },
    ]"
  >
    <header class="raia__cabecalho">
      <div class="raia__identificacao">
        <strong class="raia__local">{{ rotuloLocal }}</strong>
        <small class="raia__sub">
          {{ visao.raia.grupo.bairroTexto }} · {{ visao.textoJanela }}
        </small>
      </div>
      <div class="raia__marcas">
        <span v-if="visao.raia.resolvida" class="raia__resolvida">Resolvida</span>
        <span class="raia__tipo">{{ rotuloTipo }}</span>
      </div>
    </header>

    <div class="raia__colunas">
      <div
        v-for="coluna in colunas"
        :key="coluna.chave"
        class="raia__coluna"
        @dragover.prevent
        @drop="$emit('soltar', visao.raia.id, arrastandoId ?? '', coluna.chave)"
      >
        <h4 class="raia__coluna-titulo">
          {{ coluna.rotulo }}
          <span class="raia__coluna-contagem">{{ coluna.cards.length }}</span>
        </h4>
        <CardConflito
          v-for="card in coluna.cards"
          :key="card.evento.id"
          :card="card"
          :coluna="coluna.chave"
          :movendo="movendoId === card.evento.id"
          :arrastando="arrastandoId === card.evento.id"
          @abrir="$emit('abrir', card.evento)"
          @mover="(d: ColunaKanban) => $emit('mover', visao.raia.id, card.evento.id, d)"
          @arrastar="$emit('arrastar', card.evento.id)"
          @arrastar-fim="$emit('arrastarFim')"
        />
        <p v-if="coluna.cards.length === 0" class="raia__coluna-vazia">—</p>
      </div>
    </div>
  </section>
</template>
