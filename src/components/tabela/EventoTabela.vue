<script setup lang="ts">
import StatusBadge from '@/components/tabela/StatusBadge.vue'
import TextoDestacado from '@/components/ui/TextoDestacado.vue'
import { useEventoTabela } from '@/composables/useEventoTabela'
import type { EventoTabelaProps, EventoTabelaEmits } from '@/composables/useEventoTabela'

const props = defineProps<EventoTabelaProps>()
const emit = defineEmits<EventoTabelaEmits>()

const {
  listaPaginas, ariaSort, classeColuna,
  aoClicarColuna, aoClicarPagina, mensagemVazia,
} = useEventoTabela(props, emit)
</script>

<template>
  <div class="tabela-evento">
    <div v-if="estado === 'PRONTO'" class="tabela-evento__scroll">
      <table class="tabela">
        <thead>
          <tr>
            <th
              v-for="coluna in colunas"
              :key="coluna.chave"
              scope="col"
              :class="classeColuna(coluna)"
              :aria-sort="ariaSort(coluna)"
              :style="{ minWidth: `${coluna.larguraMinima}px` }"
              @click="aoClicarColuna(coluna)"
            >
              <span class="tabela__rotulo">{{ coluna.rotulo }}</span>
              <span
                v-if="coluna.ordenavel"
                class="tabela__seta"
                aria-hidden="true"
              >{{ ordenacao.chave === coluna.chave && ordenacao.direcao === 'CRESCENTE' ? '↑' : ordenacao.chave === coluna.chave && ordenacao.direcao === 'DECRESCENTE' ? '↓' : '⇅' }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="linha in linhas" :key="linha.item.id">
            <td
              v-for="coluna in colunas"
              :key="coluna.chave"
              :class="classeColuna(coluna)"
            >
              <template v-if="coluna.chave === 'nomeEvento'">
                <span class="tabela__nome">
                  <TextoDestacado :texto="coluna.formatar(linha)" :termos="termos" />
                </span>
                <StatusBadge :status="linha.item.status" />
                <span
                  v-for="indicador in linha.indicadores"
                  :key="indicador.tipo"
                  class="tabela__nota"
                >{{ indicador.texto }}</span>
              </template>
              <TextoDestacado
                v-else
                :texto="coluna.formatar(linha)"
                :termos="termos"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p v-else class="tabela-evento__estado" role="status">
      {{ mensagemVazia(estado) }}
    </p>

    <footer
      v-if="estado === 'PRONTO' && totalPaginas > 0"
      class="tabela-evento__rodape"
    >
      <span class="tabela-evento__mostrando">{{ textoMostrando }}</span>
      <nav class="tabela-evento__paginas" aria-label="Paginação">
        <button
          type="button"
          :disabled="pagina <= 1"
          aria-label="Primeira página"
          @click="aoClicarPagina(1)"
        >
          «
        </button>
        <button
          type="button"
          :disabled="pagina <= 1"
          aria-label="Página anterior"
          @click="aoClicarPagina(pagina - 1)"
        >
          ‹
        </button>
        <template v-for="(p, i) in listaPaginas" :key="i">
          <span v-if="p < 0" class="tabela-evento__reticencias">…</span>
          <button
            v-else
            type="button"
            :class="{ 'tabela-evento__pagina-atual': p === pagina }"
            :aria-current="p === pagina ? 'page' : undefined"
            :aria-label="`Página ${p}`"
            @click="aoClicarPagina(p)"
          >
            {{ p }}
          </button>
        </template>
        <button
          type="button"
          :disabled="pagina >= totalPaginas"
          aria-label="Próxima página"
          @click="aoClicarPagina(pagina + 1)"
        >
          ›
        </button>
        <button
          type="button"
          :disabled="pagina >= totalPaginas"
          aria-label="Última página"
          @click="aoClicarPagina(totalPaginas)"
        >
          »
        </button>
      </nav>
    </footer>
  </div>
</template>
