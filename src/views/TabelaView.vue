<script setup lang="ts">
import EventoTabela from '@/components/tabela/EventoTabela.vue'
import { COLUNAS_EVENTO } from '@/components/tabela/colunasEvento'
import { useTabelaMensal } from '@/composables/useTabelaMensal'
import { MESES_PT } from '@/utils/formatacao'

const {
  ano, mes, pagina, escopo, busca, ordem, filtros,
  estado, mensagemErro, avisoTodos, temFiltro,
  linhasPagina, termos, totalPaginas, textoResultados,
  statuses, rotulosStatus, anos, naturezas, tiposEspaco,
  aoDigitarBusca, aoSelecionarMes, aoSelecionarAno,
  alternarStatus, aoMudarNatureza, aoMudarTipoEspaco, aoMudarPorte,
  limparFiltros, definirEscopo, cicloOrdenacao, mudarPagina,
  mesAnterior, proximoMes,
} = useTabelaMensal()
</script>

<template>
  <main class="tabela-view">
    <header class="tabela-view__cabecalho">
      <h1>Tabela de eventos</h1>

      <nav class="tabela-view__navegacao" aria-label="Navegação por mês">
        <button type="button" aria-label="Mês anterior" @click="mesAnterior">‹</button>
        <select
          :value="mes"
          aria-label="Mês"
          @change="aoSelecionarMes($event)"
        >
          <option v-for="(nome, i) in MESES_PT" :key="nome" :value="i + 1">{{ nome }}</option>
        </select>
        <select
          :value="ano"
          aria-label="Ano"
          @change="aoSelecionarAno($event)"
        >
          <option v-for="a in anos" :key="a" :value="a">{{ a }}</option>
        </select>
        <button type="button" aria-label="Próximo mês" @click="proximoMes">›</button>
      </nav>

      <div class="tabela-view__escopo" role="group" aria-label="Escopo da busca">
        <button
          type="button"
          :class="{ 'tabela-view__escopo--ativo': escopo === 'MES' }"
          @click="definirEscopo('MES')"
        >
          Neste mês
        </button>
        <button
          type="button"
          :class="{ 'tabela-view__escopo--ativo': escopo === 'TODOS' }"
          @click="definirEscopo('TODOS')"
        >
          Todos
        </button>
      </div>

      <input
        v-model="busca"
        type="search"
        class="tabela-view__busca"
        placeholder="Buscar em todos os campos…"
        aria-label="Busca global"
        @input="aoDigitarBusca"
      />
    </header>

    <p v-if="avisoTodos.length > 0" class="tabela-view__aviso" role="status">{{ avisoTodos }}</p>

    <section class="tabela-view__filtros" aria-label="Filtros">
      <fieldset class="tabela-view__filtro">
        <legend>Status</legend>
        <label v-for="s in statuses" :key="s" class="tabela-view__filtro-opcao">
          <input
            type="checkbox"
            :checked="filtros.status.includes(s)"
            @change="alternarStatus(s)"
          />
          {{ rotulosStatus[s] }}
        </label>
      </fieldset>

      <label class="tabela-view__filtro">
        Natureza
        <select :value="filtros.naturezaIds[0] ?? ''" @change="aoMudarNatureza($event)">
          <option value="">Todas</option>
          <option v-for="n in naturezas" :key="n.id" :value="n.id">{{ n.nome }}</option>
        </select>
      </label>

      <label class="tabela-view__filtro">
        Tipo de espaço
        <select :value="filtros.tipoEspacoIds[0] ?? ''" @change="aoMudarTipoEspaco($event)">
          <option value="">Todos</option>
          <option v-for="t in tiposEspaco" :key="t.id" :value="t.id">{{ t.nome }}</option>
        </select>
      </label>

      <label class="tabela-view__filtro">
        Grande porte
        <select :value="filtros.grandePorte === null ? '' : filtros.grandePorte ? 'SIM' : 'NAO'" @change="aoMudarPorte($event)">
          <option value="">Indiferente</option>
          <option value="SIM">Sim</option>
          <option value="NAO">Não</option>
        </select>
      </label>

      <button
        v-if="temFiltro"
        type="button"
        class="tabela-view__limpar"
        @click="limparFiltros"
      >
        Limpar filtros
      </button>
    </section>

    <EventoTabela
      :colunas="COLUNAS_EVENTO"
      :linhas="linhasPagina"
      :ordenacao="ordem"
      :termos="termos"
      :estado="estado"
      :texto-mostrando="textoResultados"
      :pagina="pagina"
      :total-paginas="totalPaginas"
      :mensagem-erro="mensagemErro"
      @ordenar="cicloOrdenacao"
      @mudar-pagina="mudarPagina"
    />
  </main>
</template>
