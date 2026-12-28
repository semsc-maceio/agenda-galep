<script setup lang="ts">
import EventoTabela from '@/components/tabela/EventoTabela.vue'
import DetalheEvento from '@/components/tabela/DetalheEvento.vue'
import Modal from '@/components/ui/Modal.vue'
import {
  useTabelaContribuinte,
  type TabelaContribuinteEmits,
  type TabelaContribuinteProps,
} from '@/composables/useTabelaContribuinte'

const props = defineProps<TabelaContribuinteProps>()
const emit = defineEmits<TabelaContribuinteEmits>()

const {
  titulo,
  linhas,
  colunas,
  ordenacao,
  termos,
  estado,
  textoMostrando,
  pagina,
  totalPaginas,
  mensagemErro,
  eventoDetalhe,
  cicloOrdenacao,
  mudarPagina,
  abrirDetalhe,
  fecharDetalhe,
  editarDetalhe,
  aoExcluir,
  fechar,
} = useTabelaContribuinte(props, emit)
</script>

<template>
  <section class="tributario-card contribuinte-tabela" aria-labelledby="contribuinte-tabela-titulo">
    <header class="tributario-card__cabecalho">
      <div>
        <h3 id="contribuinte-tabela-titulo" class="tributario-card__titulo">{{ titulo }}</h3>
        <p class="tributario-card__subtitulo">
          Eventos do contribuinte no recorte atual do dashboard · clique em uma linha para abrir o detalhe
        </p>
      </div>
      <button type="button" class="botao botao--secundario" @click="fechar">
        Fechar tabela
      </button>
    </header>

    <EventoTabela
      :colunas="colunas"
      :linhas="linhas"
      :ordenacao="ordenacao"
      :termos="termos"
      :estado="estado"
      :texto-mostrando="textoMostrando"
      :pagina="pagina"
      :total-paginas="totalPaginas"
      :mensagem-erro="mensagemErro"
      :permite-novo="false"
      :rascunho="null"
      @ordenar="cicloOrdenacao"
      @mudar-pagina="mudarPagina"
      @abrir="abrirDetalhe"
    />
  </section>

  <Modal
    v-if="eventoDetalhe !== null"
    titulo="Detalhe do evento"
    largura="720px"
    @fechar="fecharDetalhe"
  >
    <DetalheEvento
      :evento="eventoDetalhe"
      :e-admin="eAdmin"
      @editar="editarDetalhe"
      @excluido="aoExcluir"
      @fechar="fecharDetalhe"
    />
  </Modal>
</template>
