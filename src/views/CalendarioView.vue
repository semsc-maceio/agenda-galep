<script setup lang="ts">
import ModalDia from '@/components/calendario/ModalDia.vue'
import SeletorVisualizacoesCalendario from '@/components/calendario/SeletorVisualizacoesCalendario.vue'
import DetalheEvento from '@/components/tabela/DetalheEvento.vue'
import FormularioEvento from '@/components/tabela/FormularioEvento.vue'
import StatusBadge from '@/components/tabela/StatusBadge.vue'
import BotaoMaximizar from '@/components/ui/BotaoMaximizar.vue'
import Modal from '@/components/ui/Modal.vue'
import { useCalendario } from '@/composables/useCalendario'

const {
  ano, mes, meses, diasSemana, anosOpcoes, tituloMes, totalEventosMes, semanas,
  classeGrade, maximizado, alternarMaximizar, legenda,
  estado, mensagemErro,
  mesAnterior, proximoMes, aoSelecionarMes, aoSelecionarAno, irParaHoje,
  classeDia, rotuloDia, classeMarcador, rotuloMarcador, iconeStatus,
  rotuloConflitoDia, abrirConflito,
  diaAberto, dadosDia, estadoDia, mensagemErroDia,
  abrirDia, fecharDia, diaAnterior, diaSeguinte,
  naturezas, visualizacao, selecionarVisualizacao, tiposEspaco, bairros, eAdmin, podeEscrever, dataInicial,
  eventoAtivo, formularioAberto, detalheAberto, mensagemAcao, tituloModal, nivelEdicao,
  destinoMensagem, abrirNovoEvento, abrirDetalheEvento, editarEventoAtivo, fecharEdicao,
  aoSalvarEvento, aoExcluirEvento, limparMensagem, aoCriadoNoDia, irParaMesDaMensagem,
} = useCalendario()
</script>

<template>
  <main id="conteudo-principal" tabindex="-1" class="pagina">
    <p v-if="mensagemAcao.length > 0" class="aviso-acao" role="status">
      <span class="aviso-acao__texto">{{ mensagemAcao }}</span>
      <span class="aviso-acao__controles">
        <button
          v-if="destinoMensagem !== null"
          type="button"
          class="aviso-acao__acao"
          @click="irParaMesDaMensagem"
        >
          Ir para o mês
        </button>
        <button type="button" class="aviso-acao__fechar" aria-label="Fechar aviso" @click="limparMensagem">×</button>
      </span>
    </p>

    <header class="pagina__cabecalho">
      <p class="pagina__trilha">
        Gestão de autorizações
        <span aria-hidden="true">/</span>
        Agenda de eventos
      </p>
      <div class="pagina__titulo-linha">
        <h1 class="pagina__titulo">Visualização: Calendário</h1>

        <nav class="mes" aria-label="Navegação por mês">
          <button type="button" class="mes__seta" aria-label="Mês anterior" @click="mesAnterior">‹</button>
          <div class="mes__seletor">
            <select
              class="mes__campo"
              :value="mes"
              aria-label="Mês"
              @change="aoSelecionarMes($event)"
            >
              <option v-for="(nome, i) in meses" :key="nome" :value="i + 1">{{ nome }}</option>
            </select>
            <select
              class="mes__campo"
              :value="ano"
              aria-label="Ano"
              @change="aoSelecionarAno($event)"
            >
              <option v-for="a in anosOpcoes" :key="a" :value="a">{{ a }}</option>
            </select>
            <svg class="mes__icone" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 2v3M17 2v3M4 8h16M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
            </svg>
          </div>
          <button type="button" class="mes__seta" aria-label="Próximo mês" @click="proximoMes">›</button>
          <button type="button" class="botao-hoje" @click="irParaHoje">Hoje</button>
        </nav>
      </div>
    </header>

    <SeletorVisualizacoesCalendario
      :visualizacao="visualizacao"
      @selecionar="selecionarVisualizacao"
    />

    <section
      class="cartao calendario-card"
      :class="{ 'cartao--maximizado': maximizado }"
      aria-label="Calendário mensal"
    >
      <header class="calendario-card__cabecalho">
        <div>
          <h2 class="calendario-card__titulo">{{ tituloMes }}</h2>
          <p class="calendario-card__contagem">
            {{ totalEventosMes }} {{ totalEventosMes === 1 ? 'evento' : 'eventos' }} no mês
          </p>
        </div>
        <div class="calendario-card__acoes">
          <BotaoMaximizar :maximizado="maximizado" @alternar="alternarMaximizar" />
          <button v-if="podeEscrever" type="button" class="botao-novo" @click="abrirNovoEvento">
            <span aria-hidden="true">+</span> Novo evento
          </button>
        </div>
      </header>

      <p v-if="estado === 'ERRO'" class="calendario__aviso" role="alert">{{ mensagemErro }}</p>

      <div v-else :class="classeGrade" role="grid" :aria-label="`Calendário de ${tituloMes}`">
        <div class="calendario__cabecalho" role="row">
          <span
            v-for="(letra, i) in diasSemana"
            :key="i"
            class="calendario__dia-semana"
            role="columnheader"
          >{{ letra }}</span>
        </div>

        <div v-for="(semana, i) in semanas" :key="i" class="calendario__semana" role="row">
          <button
            v-for="dia in semana"
            :key="dia.data"
            type="button"
            role="gridcell"
            :class="classeDia(dia)"
            :aria-label="rotuloDia(dia)"
            @click="abrirDia(dia.data)"
          >
            <span class="calendario__topo">
              <span class="calendario__numero">{{ dia.dia }}</span>
              <span v-if="dia.resumo.total > 0" class="calendario__total">
                {{ dia.resumo.total }}
              </span>
            </span>

            <span v-if="dia.resumo.total > 0" class="calendario__eventos">
              <span
                v-for="marcador in dia.resumo.marcadores"
                :key="marcador.status"
                :class="classeMarcador(marcador.status)"
                :title="rotuloMarcador(marcador)"
              >
                <span class="calendario__marcador-icone" aria-hidden="true">{{ iconeStatus(marcador.status) }}</span>
                {{ marcador.total }}
              </span>
              <span
                v-if="dia.resumo.statusesExtras > 0"
                class="calendario__marcador calendario__marcador--extra"
                :title="`Mais ${dia.resumo.statusesExtras} status`"
              >+{{ dia.resumo.statusesExtras }}</span>
              <span
                v-if="rotuloConflitoDia(dia.data) !== ''"
                class="calendario__marcador calendario__marcador--conflito"
                :title="`Conflito de ocupação: ${rotuloConflitoDia(dia.data)} — abra o dia para ir ao kanban`"
              >
                <span aria-hidden="true">⚠</span> {{ rotuloConflitoDia(dia.data) }}
              </span>
            </span>

            <span v-if="dia.resumo.continuacao" class="calendario__continua">↪ continua</span>
          </button>
        </div>
      </div>

      <p v-if="estado === 'CARREGANDO'" class="calendario__carregando" role="status">
        Carregando eventos…
      </p>

      <footer class="calendario-card__rodape">
        <p class="calendario__dica">
          {{ podeEscrever
            ? 'Clique em qualquer dia para ver os eventos e criar um novo.'
            : 'Clique em qualquer dia para ver os eventos.' }}
        </p>
        <ul class="calendario__legenda" aria-label="Legenda de status">
          <li v-for="item in legenda" :key="item.status">
            <StatusBadge :status="item.status" />
          </li>
        </ul>
      </footer>
    </section>

    <Modal
      v-if="diaAberto !== null"
      titulo="Visualizando dia"
      largura="1220px"
      @fechar="fecharDia"
    >
      <ModalDia
        :data="diaAberto"
        :dados="dadosDia"
        :estado="estadoDia"
        :mensagem-erro="mensagemErroDia"
        :naturezas="naturezas"
        :tipos-espaco="tiposEspaco"
        @fechar="fecharDia"
        @dia-anterior="diaAnterior"
        @dia-seguinte="diaSeguinte"
        @abrir="abrirDetalheEvento"
        @criado="aoCriadoNoDia"
        @conflito="abrirConflito"
      />
    </Modal>

    <Modal
      v-if="formularioAberto"
      :titulo="tituloModal"
      largura="880px"
      :nivel="nivelEdicao"
      @fechar="fecharEdicao"
    >
      <FormularioEvento
        :evento="eventoAtivo"
        :naturezas="naturezas"
        :bairros="bairros"
        :data-inicial="dataInicial"
        @salvo="aoSalvarEvento"
        @cancelar="fecharEdicao"
      />
    </Modal>

    <Modal
      v-else-if="detalheAberto && eventoAtivo !== null"
      :titulo="tituloModal"
      largura="980px"
      :nivel="nivelEdicao"
      @fechar="fecharEdicao"
    >
      <DetalheEvento
        :evento="eventoAtivo"
        :e-admin="eAdmin"
        @editar="editarEventoAtivo"
        @excluido="aoExcluirEvento"
        @fechar="fecharEdicao"
      />
    </Modal>
  </main>
</template>
