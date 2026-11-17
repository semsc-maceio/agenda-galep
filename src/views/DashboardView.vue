<script setup lang="ts">
import CartaoResumo from '@/components/dashboard/CartaoResumo.vue'
import FiltrosDashboard from '@/components/dashboard/FiltrosDashboard.vue'
import MapaCoropletico from '@/components/dashboard/MapaCoropletico.vue'
import BotaoMaximizar from '@/components/ui/BotaoMaximizar.vue'
import { useDashboard } from '@/composables/useDashboard'

const {
  ano, mes, status, naturezaId, buscaBairro, bairrosSelecionados,
  anos, meses, naturezas, bairrosComSelecao,
  estado, mensagemErro,
  cartao7Dias, cartaoNoMes, contagensMapa, nomesMapa, maximoMapa, faixasMapa,
  rotuloPeriodoMapa,
  rotuloNoMes, periodo7Dias, semBairro,
  eAdmin, catalogoSemPoligono,
  maximizado, alternarMaximizar,
  selecionarAno, selecionarMes, selecionarStatus, selecionarNatureza,
  buscarBairro, alternarBairro, limparFiltros, recarregar, irParaTabela,
} = useDashboard()
</script>

<template>
  <main id="conteudo-principal" tabindex="-1" class="pagina">
    <header class="pagina__cabecalho">
      <p class="pagina__trilha">
        Gestão de autorizações
        <span aria-hidden="true">/</span>
        Agenda de eventos
      </p>
      <div class="pagina__titulo-linha">
        <h1 class="pagina__titulo">Visualização: Dashboard</h1>
        <div class="pagina__acoes">
          <button type="button" class="botao-recarregar" @click="recarregar">
            Recarregar
          </button>
        </div>
      </div>
    </header>

    <FiltrosDashboard
      :anos="anos"
      :ano="ano"
      :meses="meses"
      :mes="mes"
      :status="status"
      :natureza-id="naturezaId"
      :naturezas="naturezas"
      :bairros="bairrosComSelecao"
      :busca-bairro="buscaBairro"
      @selecionar-ano="selecionarAno"
      @selecionar-mes="selecionarMes"
      @selecionar-status="selecionarStatus"
      @selecionar-natureza="selecionarNatureza"
      @atualizar-busca="buscarBairro"
      @alternar-bairro="alternarBairro"
      @limpar="limparFiltros"
    />

    <p v-if="estado === 'ERRO'" class="dashboard__erro" role="alert">
      {{ mensagemErro }}
    </p>

    <template v-else>
      <section class="dashboard__cartoes" aria-label="Cartões de resumo">
        <CartaoResumo
          titulo="Próximos 7 dias"
          :periodo="periodo7Dias"
          :cartao="cartao7Dias"
          @selecionar="irParaTabela"
        />
        <CartaoResumo
          titulo="Eventos no mês"
          :periodo="rotuloNoMes"
          :cartao="cartaoNoMes"
          @selecionar="irParaTabela"
        />
      </section>

      <section
        class="dashboard__mapa cartao"
        :class="{ 'cartao--maximizado': maximizado }"
        aria-label="Mapa de eventos por bairro"
      >
        <header class="dashboard__mapa-cabecalho">
          <div>
            <h2 class="dashboard__mapa-titulo">Mapa por bairro</h2>
            <p class="dashboard__mapa-periodo">{{ rotuloPeriodoMapa }}</p>
          </div>
          <BotaoMaximizar :maximizado="maximizado" @alternar="alternarMaximizar" />
        </header>
        <MapaCoropletico
          :contagens="contagensMapa"
          :nomes="nomesMapa"
          :selecionados="bairrosSelecionados"
          :sem-bairro="semBairro"
          :faixas="faixasMapa"
          :maximo="maximoMapa"
        />
      </section>
    </template>

    <section
      v-if="eAdmin && catalogoSemPoligono.length > 0"
      class="dashboard__admin cartao"
      aria-label="Relatório de conferência de bairros"
    >
      <h2 class="dashboard__admin-titulo">Conferência de bairros (administrador)</h2>
      <p class="dashboard__admin-texto">
        Bairros no catálogo sem polígono no mapa (RF-3.6). Os eventos desses
        bairros não são desenhados no mapa:
      </p>
      <ul class="dashboard__admin-lista">
        <li v-for="nome in catalogoSemPoligono" :key="nome">{{ nome }}</li>
      </ul>
    </section>
  </main>
</template>
