<script setup lang="ts">
import StatusBadge from '@/components/tabela/StatusBadge.vue'
import { ROTULOS_COLUNA } from '@/utils/kanban'
import { useCardConflito } from '@/composables/useCardConflito'
import type { CardConflitoProps } from '@/composables/useCardConflito'
import type { ColunaKanban } from '@/types/kanban'

const props = defineProps<CardConflitoProps>()
defineEmits<{
  (e: 'abrir'): void
  (e: 'mover', destino: ColunaKanban): void
  (e: 'arrastar'): void
  (e: 'arrastarFim'): void
}>()

const {
  evento, textoBloco, destinos, temMontagem, temDesmontagem, textoPublico,
} = useCardConflito(props)
</script>

<template>
  <article
    class="card-conflito"
    :class="{ 'card-conflito--movendo': movendo, 'card-conflito--arrastando': arrastando }"
    :draggable="podeEscrever"
    role="button"
    tabindex="0"
    @click="$emit('abrir')"
    @keydown.enter="$emit('abrir')"
    @dragstart="podeEscrever && $emit('arrastar')"
    @dragend="$emit('arrastarFim')"
  >
    <header class="card-conflito__topo">
      <span class="card-conflito__processo">{{ evento.numeroProcesso }}</span>
      <StatusBadge :status="evento.status" />
    </header>

    <h4 class="card-conflito__nome">{{ evento.nomeEvento }}</h4>

    <p class="card-conflito__bloco">
      <span aria-hidden="true">📅</span> {{ textoBloco }}
    </p>
    <p class="card-conflito__linha">{{ evento.horarioTexto }}</p>

    <p v-if="temMontagem" class="card-conflito__linha card-conflito__linha--extra">
      Montagem: {{ evento.montagemTexto }}
    </p>
    <p v-if="temDesmontagem" class="card-conflito__linha card-conflito__linha--extra">
      Desmontagem: {{ evento.desmontagemTexto }}
    </p>

    <p class="card-conflito__linha">{{ evento.responsavel }}</p>
    <p class="card-conflito__linha card-conflito__linha--suave">{{ evento.bairroTexto }}</p>
    <p class="card-conflito__linha card-conflito__linha--suave">{{ textoPublico }}</p>

    <footer class="card-conflito__rodape">
      <span v-if="evento.grandePorte" class="card-conflito__selo">Grande porte</span>
      <details v-if="podeEscrever" class="card-conflito__mover" @click.stop>
        <summary aria-label="Mover para outra coluna">Mover para…</summary>
        <div class="card-conflito__menu">
          <button
            v-for="d in destinos"
            :key="d"
            type="button"
            class="card-conflito__acao"
            @click="$emit('mover', d)"
          >
            {{ ROTULOS_COLUNA[d] }}
          </button>
        </div>
      </details>
    </footer>
  </article>
</template>
