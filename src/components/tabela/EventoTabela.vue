<script setup lang="ts">
import LinhaRascunho from '@/components/tabela/LinhaRascunho.vue'
import StatusBadge from '@/components/tabela/StatusBadge.vue'
import TextoDestacado from '@/components/ui/TextoDestacado.vue'
import { useEventoTabela } from '@/composables/useEventoTabela'
import type { EventoTabelaProps, EventoTabelaEmits } from '@/composables/useEventoTabela'

const props = defineProps<EventoTabelaProps>()
const emit = defineEmits<EventoTabelaEmits>()

const {
  listaPaginas, rascunhoAtual, rascunhoAtivo, mostrarTabela, ariaSort, classeColuna, rotuloAbrir,
  aoClicarColuna, aoTeclarColuna, aoClicarPagina, aoClicarLinha, aoClicarProcesso, aoNovo,
  aoEditarRascunho, aoFocarRascunho, aoSairRascunho, aoTeclarRascunho,
  aoSalvarRascunho, aoDescartarRascunho,
  mensagemVazia,
} = useEventoTabela(props, emit)
</script>

<template>
  <div class="tabela-evento">
    <div
      v-if="mostrarTabela"
      class="tabela-evento__scroll"
      tabindex="0"
      role="region"
      aria-label="Tabela de eventos — use as setas para rolar horizontalmente"
    >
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
              :tabindex="coluna.ordenavel ? 0 : undefined"
              @click="aoClicarColuna(coluna)"
              @keydown="aoTeclarColuna($event, coluna)"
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
          <tr
            v-for="linha in linhas"
            :key="linha.item.id"
            v-memo="[linha.item.id, linha.indicadores, termos]"
            class="tabela__linha"
            @click="aoClicarLinha(linha.item)"
          >
            <td
              v-for="coluna in colunas"
              :key="coluna.chave"
              :class="classeColuna(coluna)"
            >
              <template v-if="coluna.chave === 'numeroProcesso'">
                <span class="tabela__processo-celula">
                  <button
                    type="button"
                    class="tabela__processo"
                    :aria-label="rotuloAbrir(linha.item)"
                    @click="aoClicarProcesso($event, linha.item)"
                  >
                    <TextoDestacado :texto="coluna.formatar(linha)" :termos="termos" />
                  </button>
                  <button
                    v-if="rascunhoAtivo"
                    type="button"
                    class="tabela__expandir"
                    :aria-label="rotuloAbrir(linha.item)"
                    title="Abrir detalhe"
                    @click="aoClicarProcesso($event, linha.item)"
                  >
                    ↗
                  </button>
                </span>
              </template>
              <template v-else-if="coluna.chave === 'nomeEvento'">
                <span class="tabela__nome">
                  <TextoDestacado :texto="coluna.formatar(linha)" :termos="termos" />
                </span>
                <StatusBadge :status="linha.item.status" />
                <span
                  v-for="indicador in linha.indicadores"
                  :key="indicador.tipo"
                  class="tabela__nota"
                  :class="{ 'tabela__nota--conflito': indicador.tipo === 'CONFLITO' }"
                  :role="indicador.tipo === 'CONFLITO' ? 'button' : undefined"
                  :tabindex="indicador.tipo === 'CONFLITO' ? 0 : undefined"
                  :aria-label="indicador.tipo === 'CONFLITO' ? `Abrir o conflito ${indicador.texto} no kanban` : undefined"
                  @click.stop="indicador.tipo === 'CONFLITO' && $emit('conflito', linha.item.id)"
                  @keydown.enter.stop="indicador.tipo === 'CONFLITO' && $emit('conflito', linha.item.id)"
                  @keydown.space.prevent.stop="indicador.tipo === 'CONFLITO' && $emit('conflito', linha.item.id)"
                >{{ indicador.texto }} <span v-if="indicador.tipo === 'CONFLITO'" aria-hidden="true">⚠</span></span>
              </template>
              <TextoDestacado
                v-else
                :texto="coluna.formatar(linha)"
                :termos="termos"
              />
            </td>
          </tr>
          <LinhaRascunho
            v-if="permiteNovo || rascunhoAtual !== null"
            :colunas="colunas"
            :rascunho="rascunhoAtual"
            @novo="aoNovo"
            @editar="aoEditarRascunho"
            @focar="aoFocarRascunho"
            @sair="aoSairRascunho"
            @teclar="aoTeclarRascunho"
            @salvar="aoSalvarRascunho"
            @descartar="aoDescartarRascunho"
          />
        </tbody>
      </table>
    </div>

    <p v-else class="tabela-evento__estado" role="status">
      {{ mensagemVazia(estado) }}
    </p>

    <footer
      v-if="mostrarTabela && totalPaginas > 0"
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
