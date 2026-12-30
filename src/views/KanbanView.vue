<script setup lang="ts">
import DetalheEvento from '@/components/tabela/DetalheEvento.vue'
import FormularioEvento from '@/components/tabela/FormularioEvento.vue'
import Modal from '@/components/ui/Modal.vue'
import RaiaConflito from '@/components/kanban/RaiaConflito.vue'
import { useKanban } from '@/composables/useKanban'
import { MESES_PT } from '@/utils/formatacao'

const {
  ano, mes, estado, mensagemErro, anos,
  filtros, busca, temFiltro, naturezas, tiposEspaco, bairros, bairrosOpcoes,
  raias, contadores, totalRaias,
  aoSelecionarMes, aoSelecionarAno, aoDigitarBusca, aoMudarBairro,
  aoMudarNatureza, aoMudarTipoEspaco, aoAlternarPorte, aoMudarSituacao,
  limparFiltros, mesAnterior, proximoMes, irParaHoje, recarregar,
  movendoId, arrastandoId, erroMovimento,
  pedirMover, aoArrastar, aoTerminarArrasto, aoSoltar,
  confirmacao, textoConfirmacao,
  pedidoObservacao, textoObservacao,
  lote, textoLote,
  confirmarMover, cancelarMover, salvarObservacao, cancelarObservacao,
  confirmarLote, cancelarLote,
  eAdmin, podeEscrever, eventoAtivo, formularioAberto, detalheAberto, mensagemAcao, tituloModal,
  grupoFoco, limparFoco,
  abrirDetalhe, editarEventoAtivo, fecharEdicao,
  aoSalvarEvento, aoExcluirEvento, limparMensagem,
} = useKanban()
</script>

<template>
  <main id="conteudo-principal" tabindex="-1" class="pagina pagina-kanban">
    <p v-if="mensagemAcao.length > 0" class="aviso-acao" role="status">
      <span class="aviso-acao__texto">{{ mensagemAcao }}</span>
      <button type="button" class="aviso-acao__fechar" aria-label="Fechar aviso" @click="limparMensagem">×</button>
    </p>

    <header class="pagina__cabecalho">
      <p class="pagina__trilha">
        Gestão de autorizações
        <span aria-hidden="true">/</span>
        Conflitos
      </p>
      <div class="pagina__titulo-linha">
        <h1 class="pagina__titulo">Kanban de conflitos</h1>
        <div class="pagina__acoes">
          <div class="mes">
            <button type="button" class="mes__seta" aria-label="Mês anterior" @click="mesAnterior">‹</button>
            <div class="mes__seletor">
              <select class="mes__campo" :value="mes" aria-label="Mês" @change="aoSelecionarMes">
                <option v-for="(nome, indice) in MESES_PT" :key="indice" :value="indice + 1">
                  {{ nome }}
                </option>
              </select>
              <select class="mes__campo" :value="ano" aria-label="Ano" @change="aoSelecionarAno">
                <option v-for="opcao in anos" :key="opcao" :value="opcao">{{ opcao }}</option>
              </select>
            </div>
            <button type="button" class="mes__seta" aria-label="Próximo mês" @click="proximoMes">›</button>
            <button type="button" class="botao-hoje" @click="irParaHoje">Hoje</button>
          </div>
          <button type="button" class="botao-hoje" @click="recarregar">Recarregar</button>
        </div>
      </div>
    </header>

    <section class="barra-filtros cartao">
      <div class="barra-filtros__principal">
        <div class="busca">
          <svg class="busca__icone" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            class="busca__campo"
            type="search"
            :value="busca"
            placeholder="Buscar por nº do processo, nome, responsável ou local…"
            aria-label="Buscar nos conflitos"
            @input="aoDigitarBusca"
          />
        </div>
      </div>

      <div class="barra-filtros__campos">
        <select class="filtro" :value="filtros.situacao" aria-label="Situação" @change="aoMudarSituacao">
          <option value="EM_CONFLITO">Em conflito</option>
          <option value="RESOLVIDOS">Resolvidos</option>
          <option value="TODOS">Todos</option>
        </select>
        <select class="filtro" :value="filtros.bairro" aria-label="Bairro" @change="aoMudarBairro">
          <option value="">Bairro: todos</option>
          <option v-for="nome in bairrosOpcoes" :key="nome" :value="nome">{{ nome }}</option>
        </select>
        <select class="filtro" :value="filtros.naturezaId" aria-label="Natureza" @change="aoMudarNatureza">
          <option value="">Natureza: todas</option>
          <option v-for="n in naturezas" :key="n.id" :value="n.id">{{ n.nome }}</option>
        </select>
        <select class="filtro" :value="filtros.tipoEspacoId" aria-label="Tipo de espaço" @change="aoMudarTipoEspaco">
          <option value="">Tipo de espaço: todos</option>
          <option v-for="t in tiposEspaco" :key="t.id" :value="t.id">{{ t.nome }}</option>
        </select>
        <label class="filtro-porte">
          <input
            type="checkbox"
            :checked="filtros.grandePorte === true"
            @change="aoAlternarPorte"
          />
          Grande porte
        </label>
        <button v-if="temFiltro || busca.length > 0" type="button" class="limpar-filtros" @click="limparFiltros">
          Limpar filtros
        </button>
      </div>

      <p class="kanban__contadores" role="status">
        <span class="kanban__contador kanban__contador--critico">
          Crítico: {{ contadores.critico }}
        </span>
        <span class="kanban__contador kanban__contador--atencao">
          Atenção: {{ contadores.atencao }}
        </span>
        <span class="kanban__contador kanban__contador--cotacao">
          Cotação múltipla: {{ contadores.cotacao }}
        </span>
        <span class="kanban__contador kanban__contador--resolvidos">
          Resolvidos: {{ contadores.resolvidos }}
        </span>
      </p>
    </section>

    <p v-if="grupoFoco !== null" class="kanban-foco" role="status">
      Exibindo somente o grupo escolhido em outra tela.
      <button type="button" class="aviso-acao__acao" @click="limparFoco">Mostrar todos os conflitos</button>
      <button type="button" class="aviso-acao__fechar" aria-label="Limpar foco" @click="limparFoco">×</button>
    </p>

    <p v-if="erroMovimento.length > 0" class="kanban-erro" role="alert">
      {{ erroMovimento }}
      <button type="button" class="aviso-acao__fechar" aria-label="Fechar erro" @click="erroMovimento = ''">×</button>
    </p>

    <p v-if="estado === 'CARREGANDO'" class="kanban__estado">
      Detectando conflitos…
    </p>
    <p v-else-if="estado === 'ERRO'" class="kanban__estado kanban__estado--erro">
      {{ mensagemErro }}
    </p>
    <p v-else-if="totalRaias === 0" class="kanban__estado">
      Nenhum conflito neste período com os filtros atuais.
    </p>

    <section v-else class="kanban">
      <RaiaConflito
        v-for="visao in raias"
        :key="visao.raia.id"
        :visao="visao"
        :movendo-id="movendoId"
        :arrastando-id="arrastandoId"
        :pode-escrever="podeEscrever"
        @abrir="abrirDetalhe"
        @mover="pedirMover"
        @soltar="aoSoltar"
        @arrastar="aoArrastar"
        @arrastar-fim="aoTerminarArrasto"
      />
    </section>

    <Modal
      v-if="confirmacao !== null"
      titulo="Confirmar movimento"
      largura="520px"
      @fechar="cancelarMover"
    >
      <p class="kanban__dialogo-texto">{{ textoConfirmacao }}</p>
      <div class="kanban__dialogo-acoes">
        <button type="button" class="botao-novo" @click="confirmarMover">Confirmar</button>
        <button type="button" class="botao-descartar" @click="cancelarMover">Cancelar</button>
      </div>
    </Modal>

    <Modal
      v-else-if="pedidoObservacao !== null"
      titulo="Observação da decisão"
      largura="520px"
      @fechar="cancelarObservacao"
    >
      <label class="kanban__dialogo-campo">
        Observação (opcional, vai para o histórico em caixa alta)
        <textarea
          v-model="textoObservacao"
          class="kanban__dialogo-textarea"
          rows="3"
        />
      </label>
      <div class="kanban__dialogo-acoes">
        <button type="button" class="botao-novo" @click="salvarObservacao">Salvar</button>
        <button type="button" class="botao-descartar" @click="cancelarObservacao">Cancelar</button>
      </div>
    </Modal>

    <Modal
      v-else-if="lote !== null"
      titulo="Indeferir os demais pendentes"
      largura="560px"
      @fechar="cancelarLote"
    >
      <p class="kanban__dialogo-texto">{{ textoLote }}</p>
      <div class="kanban__dialogo-acoes">
        <button type="button" class="botao-novo" @click="confirmarLote">Indeferir em lote</button>
        <button type="button" class="botao-descartar" @click="cancelarLote">Cancelar</button>
      </div>
    </Modal>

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
