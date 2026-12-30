<script setup lang="ts">
import EventoTabela from '@/components/tabela/EventoTabela.vue'
import DetalheEvento from '@/components/tabela/DetalheEvento.vue'
import FormularioEvento from '@/components/tabela/FormularioEvento.vue'
import PainelExportacao from '@/components/tabela/PainelExportacao.vue'
import ExportacaoImpressao from '@/components/tabela/ExportacaoImpressao.vue'
import Modal from '@/components/ui/Modal.vue'
import BotaoMaximizar from '@/components/ui/BotaoMaximizar.vue'
import { COLUNAS_EVENTO } from '@/components/tabela/colunasEvento'
import { useTabelaMensal } from '@/composables/useTabelaMensal'
import { MESES_PT } from '@/utils/formatacao'

const {
  ano, mes, pagina, escopo, busca, ordem, filtros,
  estado, mensagemErro, temFiltro,
  inicioPeriodoFiltro, fimPeriodoFiltro,
  periodoFiltroAtivo, periodoFiltroIncompleto, periodoFiltroInvalido, erroPeriodoFiltro,
  linhasPagina, termos, totalPaginas, textoResultados, totalRegistros, rotuloPeriodo,
  statuses, rotulosStatus, anos, naturezas, tiposEspaco,
  maximizado, alternarMaximizar,
  aoDigitarBusca, aoSelecionarMes, aoSelecionarAno, aoMudarStatus,
  aoMudarNatureza, aoMudarTipoEspaco, aoAlternarPorte, aoAlternarInterdicao,
  limparFiltros, definirEscopo, cicloOrdenacao, mudarPagina,
  mesAnterior, proximoMes,
  eAdmin, podeEscrever, bairros, eventoAtivo, formularioAberto, detalheAberto, mensagemAcao, tituloModal,
  abrirNovoEvento, abrirDetalheEvento, editarEventoAtivo, fecharEdicao,
  aoSalvarEvento, aoExcluirEvento, limparMensagem,
  rascunhoAtivo, rascunhoVisao, destinoMensagem, salvarRascunho, descartarRascunho,
  filtroRascunhoAtivo, filtroRascunhoSuspenso, filtroRascunhoTexto, alternarFiltroRascunho,
  aoEditarCelulaRascunho, aoFocarCelulaRascunho, aoSairCelulaRascunho, aoTeclarCelulaRascunho,
  abrirConflito,
  irParaMesDaMensagem,
  idsSelecionados, selecionadosCount, naoAutorizadosSelecionados,
  alternarSelecao, alternarSelecaoPagina, limparSelecao,
  selecionarAutorizadosDoFiltro, selecionarAutorizadosFimDeSemana, manterApenasAutorizados,
  painelExportacaoAberto, exportando, mensagemExportacao, mensagemExportacaoErro,
  imprimindo, eventosImpressao, periodoImpressao,
  abrirPainelExportacao, fecharPainelExportacao, exportarAgenda,
} = useTabelaMensal()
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
        <h1 class="pagina__titulo">Visualização: Tabela</h1>

        <nav class="mes" aria-label="Navegação por mês">
          <button type="button" class="mes__seta" aria-label="Mês anterior" @click="mesAnterior">‹</button>
          <div class="mes__seletor">
            <select
              class="mes__campo"
              :value="mes"
              aria-label="Mês"
              @change="aoSelecionarMes($event)"
            >
              <option v-for="(nome, i) in MESES_PT" :key="nome" :value="i + 1">{{ nome }}</option>
            </select>
            <select
              class="mes__campo"
              :value="ano"
              aria-label="Ano"
              @change="aoSelecionarAno($event)"
            >
              <option v-for="a in anos" :key="a" :value="a">{{ a }}</option>
            </select>
            <svg class="mes__icone" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 2v3M17 2v3M4 8h16M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
            </svg>
          </div>
          <button type="button" class="mes__seta" aria-label="Próximo mês" @click="proximoMes">›</button>
        </nav>
      </div>
    </header>

    <section class="barra-filtros cartao" aria-label="Busca e filtros">
      <div class="barra-filtros__principal">
        <label class="busca">
          <svg class="busca__icone" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-3.5-3.5" />
          </svg>
          <input
            id="busca-eventos"
            v-model="busca"
            type="search"
            class="busca__campo"
            placeholder="Buscar por nome, processo, dia, bairro…"
            aria-label="Busca global"
            @input="aoDigitarBusca"
          />
          <kbd class="busca__atalho">Ctrl K</kbd>
        </label>

        <div class="escopo" role="group" aria-label="Escopo da busca">
          <button
            type="button"
            class="escopo__botao"
            :class="{ 'escopo__botao--ativo': escopo === 'MES' }"
            @click="definirEscopo('MES')"
          >
            Neste mês
          </button>
          <button
            type="button"
            class="escopo__botao"
            :class="{ 'escopo__botao--ativo': escopo === 'TODOS' }"
            @click="definirEscopo('TODOS')"
          >
            Todos
          </button>
        </div>

        <div v-if="podeEscrever && rascunhoAtivo" class="barra-filtros__rascunho" role="group" aria-label="Rascunho de novo evento">
          <button
            type="button"
            class="botao-novo botao-novo--confirmar"
            :disabled="rascunhoVisao?.salvando === true"
            @click="salvarRascunho"
          >
            <span aria-hidden="true">✓</span> {{ rascunhoVisao?.salvando === true ? 'Salvando…' : 'Salvar' }}
          </button>
          <button type="button" class="botao-descartar" @click="descartarRascunho">
            Descartar
          </button>
        </div>
        <button
          v-else-if="podeEscrever"
          type="button"
          class="botao-novo"
          @click="abrirNovoEvento"
        >
          <span aria-hidden="true">+</span> Novo evento
        </button>
      </div>

      <div class="barra-filtros__campos">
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

        <label class="filtro-data">
          <span>Início</span>
          <input
            v-model="inicioPeriodoFiltro"
            class="filtro filtro-data__campo"
            type="date"
            :max="fimPeriodoFiltro || undefined"
            aria-label="Início do período"
          />
        </label>

        <label class="filtro-data">
          <span>Fim</span>
          <input
            v-model="fimPeriodoFiltro"
            class="filtro filtro-data__campo"
            type="date"
            :min="inicioPeriodoFiltro || undefined"
            aria-label="Fim do período"
          />
        </label>

        <p v-if="periodoFiltroIncompleto" class="filtro-periodo__aviso" role="status">
          Informe as duas datas para filtrar o período.
        </p>
        <p v-else-if="periodoFiltroInvalido" class="filtro-periodo__aviso" role="alert">
          A data inicial deve ser anterior ou igual à data final.
        </p>

        <label class="filtro-porte">
          <input
            type="checkbox"
            :checked="filtros.grandePorte === true"
            @change="aoAlternarPorte($event)"
          />
          Grande porte
        </label>

        <label class="filtro-porte">
          <input
            type="checkbox"
            :checked="filtros.interdicaoVia === true"
            @change="aoAlternarInterdicao($event)"
          />
          Interdição de via
        </label>

        <button
          v-if="temFiltro"
          type="button"
          class="limpar-filtros limpar-filtros--botao"
          @click="limparFiltros"
        >
          Limpar filtros
        </button>
      </div>
    </section>

    <section
      class="cartao tabela-card"
      :class="{ 'cartao--maximizado': maximizado }"
      aria-label="Tabela de eventos"
    >
      <header class="tabela-card__cabecalho">
        <div>
          <h2 class="tabela-card__titulo">Eventos cadastrados</h2>
          <p class="tabela-card__contagem">
            {{ totalRegistros }} {{ totalRegistros === 1 ? 'registro' : 'registros' }} {{ rotuloPeriodo }}
          </p>
        </div>
        <div class="tabela-card__acoes">
          <p class="tabela-card__dica">
            <svg class="tabela-card__pino" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 4h6l-1 6 3 3v2H7v-2l3-3-1-6zM12 15v5" />
            </svg>
            Cabeçalho e processo fixos · Arraste para ver mais colunas
            <span aria-hidden="true">→</span>
          </p>
          <button
            v-if="podeEscrever"
            type="button"
            class="botao-exportar"
            :class="{ 'botao-exportar--ativo': selecionadosCount > 0 }"
            @click="abrirPainelExportacao"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3v12M7 10l5 5 5-5M5 20h14" />
            </svg>
            Exportar<span v-if="selecionadosCount > 0"> ({{ selecionadosCount }})</span>
          </button>
          <BotaoMaximizar :maximizado="maximizado" @alternar="alternarMaximizar" />
        </div>
      </header>

      <p
        v-if="filtroRascunhoAtivo"
        class="tabela-card__filtro-rascunho"
        :class="{ 'tabela-card__filtro-rascunho--pausado': filtroRascunhoSuspenso }"
        role="status"
      >
        <span class="tabela-card__filtro-rascunho-texto">
          <strong>Tabela filtrada pelo rascunho:</strong>
          <span>{{ filtroRascunhoTexto }}</span>
        </span>
        <button type="button" class="limpar-filtros" @click="alternarFiltroRascunho">
          {{ filtroRascunhoSuspenso ? 'Filtrar de novo' : 'Mostrar tudo' }}
        </button>
      </p>

      <EventoTabela
        :colunas="COLUNAS_EVENTO"
        :linhas="linhasPagina"
        :ordenacao="ordem"
        :termos="termos"
        :estado="estado"
        :texto-mostrando="textoResultados"
        :pagina="pagina"
        :total-paginas="totalPaginas"
        :mensagem-erro="periodoFiltroAtivo ? erroPeriodoFiltro : mensagemErro"
        :permite-novo="podeEscrever"
        :rascunho="podeEscrever ? rascunhoVisao : null"
        :selecionavel="podeEscrever"
        :selecionados="idsSelecionados"
        @ordenar="cicloOrdenacao"
        @mudar-pagina="mudarPagina"
        @abrir="abrirDetalheEvento"
        @novo="abrirNovoEvento"
        @conflito="abrirConflito"
        @rascunho-editar="aoEditarCelulaRascunho"
        @rascunho-focar="aoFocarCelulaRascunho"
        @rascunho-sair="aoSairCelulaRascunho"
        @rascunho-teclar="aoTeclarCelulaRascunho"
        @rascunho-salvar="salvarRascunho"
        @rascunho-descartar="descartarRascunho"
        @selecionar="alternarSelecao"
        @selecionar-pagina="alternarSelecaoPagina"
      />
    </section>

    <Modal
      v-if="podeEscrever && painelExportacaoAberto"
      titulo="Exportar agenda"
      largura="640px"
      @fechar="fecharPainelExportacao"
    >
      <PainelExportacao
        :quantidade="selecionadosCount"
        :nao-autorizados="naoAutorizadosSelecionados"
        :gerando="exportando"
        :mensagem="mensagemExportacao"
        :mensagem-erro="mensagemExportacaoErro"
        @selecionar-autorizados="selecionarAutorizadosDoFiltro"
        @selecionar-fim-semana="selecionarAutorizadosFimDeSemana"
        @manter-autorizados="manterApenasAutorizados"
        @limpar="limparSelecao"
        @fechar="fecharPainelExportacao"
        @exportar="exportarAgenda"
      />
    </Modal>

    <ExportacaoImpressao
      v-if="imprimindo"
      :eventos="eventosImpressao"
      :periodo="periodoImpressao"
    />

    <Modal
      v-if="formularioAberto"
      :titulo="tituloModal"
      largura="880px"
      @fechar="fecharEdicao"
    >
      <FormularioEvento
        :evento="eventoAtivo"
        :naturezas="naturezas"
        :bairros="bairros"
        @salvo="aoSalvarEvento"
        @cancelar="fecharEdicao"
      />
    </Modal>

    <Modal
      v-else-if="detalheAberto && eventoAtivo !== null"
      :titulo="tituloModal"
      largura="980px"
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
