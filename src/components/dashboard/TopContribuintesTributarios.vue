<script setup lang="ts">
import {
  useTopContribuintesTributarios,
  type TopContribuintesTributariosEmits,
  type TopContribuintesTributariosProps,
} from '@/composables/useTopContribuintesTributarios'

const props = defineProps<TopContribuintesTributariosProps>()
const emit = defineEmits<TopContribuintesTributariosEmits>()

const { linhas, selecionar } = useTopContribuintesTributarios(props, emit)
</script>

<template>
  <section class="tributario-card contribuintes" aria-labelledby="contribuintes-titulo">
    <header class="tributario-card__cabecalho">
      <div>
        <h3 id="contribuintes-titulo" class="tributario-card__titulo">{{ titulo }}</h3>
        <p class="tributario-card__subtitulo">
          Requerentes com maior valor consolidado no filtro · clique no nome para ver os eventos
        </p>
      </div>
    </header>

    <div class="contribuintes__tabela-wrap">
      <table class="contribuintes__tabela">
        <thead>
          <tr>
            <th class="contribuintes__coluna-posicao" scope="col">#</th>
            <th scope="col">Requerente</th>
            <th scope="col">Taxas</th>
            <th class="contribuintes__coluna-valor" scope="col">Valor total</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(linha, index) in linhas"
            :key="`${linha.responsavel}-${index}`"
            :class="{ 'contribuintes__linha--selecionada': linha.selecionado }"
          >
            <td class="contribuintes__coluna-posicao">{{ index + 1 }}</td>
            <td>
              <button
                type="button"
                class="contribuintes__responsavel-botao"
                :class="{ 'contribuintes__responsavel-botao--selecionado': linha.selecionado }"
                :aria-pressed="linha.selecionado"
                :title="`Ver os eventos de ${linha.responsavel}`"
                @click="selecionar(linha.responsavel)"
              >
                <span class="contribuintes__responsavel">{{ linha.responsavel }}</span>
                <span class="contribuintes__eventos">
                  {{ linha.eventosFormatado }} evento{{ linha.eventos !== 1 ? 's' : '' }}
                </span>
              </button>
            </td>
            <td>
              <span class="contribuintes__chips">
                <span
                  v-for="chip in linha.taxas"
                  :key="chip.tipo"
                  class="contribuintes__chip"
                  :class="`contribuintes__chip--${chip.tipo.toLowerCase()}`"
                >
                  {{ chip.rotulo }}
                </span>
                <span v-if="linha.taxas.length === 0" class="contribuintes__sem-taxa">—</span>
              </span>
            </td>
            <td class="contribuintes__coluna-valor">
              <span v-if="linha.valorFormatado !== null" class="contribuintes__valor">
                {{ linha.valorFormatado }}
              </span>
              <span v-else class="contribuintes__processando">Em processamento</span>
            </td>
          </tr>
          <tr v-if="linhas.length === 0">
            <td class="contribuintes__vazio" colspan="4">Sem contribuintes para o filtro atual</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
