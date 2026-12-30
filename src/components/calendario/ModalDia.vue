<script setup lang="ts">
import EventoTabela from '@/components/tabela/EventoTabela.vue'
import { COLUNAS_EVENTO } from '@/components/tabela/colunasEvento'
import { useModalDia } from '@/composables/useModalDia'
import type { ModalDiaProps, ModalDiaEmits } from '@/composables/useModalDia'

const props = defineProps<ModalDiaProps>()
const emit = defineEmits<ModalDiaEmits>()

const {
  busca, ordem, filtros, pagina,
  estado, mensagemErro, linhasPagina, termos, totalPaginas, textoMostrando,
  textoData, totalDia, temFiltro, statuses, rotulosStatus,
  podeEscrever,
  rascunhoAtivo, rascunhoVisao, rascunhoSalvando,
  abrirRascunho, salvarRascunho, descartarRascunho,
  aoEditarCelulaRascunho, aoFocarCelulaRascunho, aoSairCelulaRascunho, aoTeclarCelulaRascunho,
  aoDigitarBusca, aoMudarStatus, aoMudarNatureza, aoMudarTipoEspaco, aoAlternarPorte,
  limparFiltros, cicloOrdenacao, mudarPagina,
  fechar, diaAnterior, diaSeguinte, abrir,
} = useModalDia(props, emit)
</script>

<template>
  <div class="modal-dia">
    <header class="modal-dia__barra">
      <button type="button" class="modal-dia__seta" aria-label="Dia anterior" @click="diaAnterior">
        ‹
      </button>
      <div class="modal-dia__identificacao">
        <strong class="modal-dia__data">{{ textoData }}</strong>
        <small class="modal-dia__contagem">
          {{ totalDia }} {{ totalDia === 1 ? 'evento' : 'eventos' }} neste dia
        </small>
      </div>
      <button type="button" class="modal-dia__seta" aria-label="Próximo dia" @click="diaSeguinte">
        ›
      </button>
      <div v-if="podeEscrever && rascunhoAtivo" class="barra-filtros__rascunho" role="group" aria-label="Rascunho de novo evento">
        <button
          type="button"
          class="botao-novo botao-novo--confirmar"
          :disabled="rascunhoSalvando"
          @click="salvarRascunho"
        >
          <span aria-hidden="true">✓</span> {{ rascunhoSalvando ? 'Salvando…' : 'Salvar' }}
        </button>
        <button type="button" class="botao-descartar" @click="descartarRascunho">
          Descartar
        </button>
      </div>
      <button v-else-if="podeEscrever" type="button" class="botao-novo modal-dia__novo" @click="abrirRascunho">
        <span aria-hidden="true">+</span> Novo evento
      </button>
    </header>

    <div class="modal-dia__filtros">
      <label class="busca modal-dia__busca">
        <svg class="busca__icone" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-3.5-3.5" />
        </svg>
        <input
          :value="busca"
          type="search"
          class="busca__campo"
          placeholder="Buscar neste dia…"
          aria-label="Busca nos eventos do dia"
          @input="aoDigitarBusca"
        />
      </label>

      <select
        class="filtro"
        :value="filtros.naturezaIds[0] ?? ''"
        aria-label="Natureza"
        @change="aoMudarNatureza($event)"
      >
        <option value="">Natureza</option>
        <option v-for="n in naturezas" :key="n.id" :value="n.id">{{ n.nome }}</option>
      </select>

      <select
        class="filtro"
        :value="filtros.tipoEspacoIds[0] ?? ''"
        aria-label="Tipo de espaço"
        @change="aoMudarTipoEspaco($event)"
      >
        <option value="">Tipo de espaço</option>
        <option v-for="t in tiposEspaco" :key="t.id" :value="t.id">{{ t.nome }}</option>
      </select>

      <select
        class="filtro"
        :value="filtros.status[0] ?? ''"
        aria-label="Status"
        @change="aoMudarStatus($event)"
      >
        <option value="">Status</option>
        <option v-for="s in statuses" :key="s" :value="s">{{ rotulosStatus[s] }}</option>
      </select>

      <label class="filtro-porte">
        <input
          type="checkbox"
          :checked="filtros.grandePorte === true"
          @change="aoAlternarPorte($event)"
        />
        Grande porte
      </label>

      <button v-if="temFiltro" type="button" class="limpar-filtros" @click="limparFiltros">
        Limpar filtros
      </button>
    </div>

    <EventoTabela
      :colunas="COLUNAS_EVENTO"
      :linhas="linhasPagina"
      :ordenacao="ordem"
      :termos="termos"
      :estado="estado"
      :texto-mostrando="textoMostrando"
      :pagina="pagina"
      :total-paginas="totalPaginas"
      :mensagem-erro="mensagemErro"
      :permite-novo="podeEscrever"
      :rascunho="podeEscrever ? rascunhoVisao : null"
      @ordenar="cicloOrdenacao"
      @mudar-pagina="mudarPagina"
      @abrir="abrir"
      @novo="abrirRascunho"
      @conflito="$emit('conflito', $event)"
      @rascunho-editar="aoEditarCelulaRascunho"
      @rascunho-focar="aoFocarCelulaRascunho"
      @rascunho-sair="aoSairCelulaRascunho"
      @rascunho-teclar="aoTeclarCelulaRascunho"
      @rascunho-salvar="salvarRascunho"
      @rascunho-descartar="descartarRascunho"
    />

    <footer class="modal-dia__rodape">
      <button type="button" class="botao botao--secundario" @click="fechar">Fechar</button>
    </footer>
  </div>
</template>
