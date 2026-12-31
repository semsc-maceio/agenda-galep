<script setup lang="ts">
import CartaoResumo from '@/components/dashboard/CartaoResumo.vue'
import CartaoKPI from '@/components/dashboard/CartaoKPI.vue'
import FiltrosDashboard from '@/components/dashboard/FiltrosDashboard.vue'
import MapaCoropletico, { type MapaCoropleticoInstance } from '@/components/dashboard/MapaCoropletico.vue'
import BairroDetalhePanel from '@/components/dashboard/BairroDetalhePanel.vue'
import TipoEspacoBarras from '@/components/dashboard/TipoEspacoBarras.vue'
import TopLocais from '@/components/dashboard/TopLocais.vue'
import SeletorModoDashboard from '@/components/dashboard/SeletorModoDashboard.vue'
import TaxasPorTipoBarras from '@/components/dashboard/TaxasPorTipoBarras.vue'
import TopContribuintesTributarios from '@/components/dashboard/TopContribuintesTributarios.vue'
import TabelaContribuinte from '@/components/dashboard/TabelaContribuinte.vue'
import MapaTributario from '@/components/dashboard/MapaTributario.vue'
import GraficoMeses from '@/components/dashboard/GraficoMeses.vue'
import GraficoDiaSemana from '@/components/dashboard/GraficoDiaSemana.vue'
import BarrasNatureza from '@/components/dashboard/BarrasNatureza.vue'
import TopSolicitantes from '@/components/dashboard/TopSolicitantes.vue'
import PerfilEventos from '@/components/dashboard/PerfilEventos.vue'
import BotaoMaximizar from '@/components/ui/BotaoMaximizar.vue'
import { computed, nextTick, ref, watch } from 'vue'
import { useDashboard } from '@/composables/useDashboard'
import type { BairroMapa } from '@/types/dashboard'

function formatarNumero(valor: number): string {
  return valor.toLocaleString('pt-BR')
}

const {
  ano, mes, dataInicio, dataFim, status, naturezaId, buscaBairro, bairrosSelecionados,
  apenasInterdicao, apenasGrandePorte,
  anos, meses, naturezas, bairrosComSelecao,
  estado, mensagemErro,
  cartao7Dias, cartaoNoMes,
  contagensMapa, nomesMapa, maximoMapa, faixasMapa,
  rotuloPeriodoMapa, rotuloNoMes, periodo7Dias, semBairro,
  maximizado, alternarMaximizar,
  selecionarAno, selecionarMes, atualizarDataInicio, atualizarDataFim,
  selecionarStatus, selecionarNatureza,
  buscarBairro, alternarBairro, limparFiltros, recarregar, irParaTabela,
  alternarInterdicao, alternarGrandePorte,
  // Marco 15
  kpis, tiposEspaco, topLocais,
  porMes, porDiaSemana, porNatureza, topSolicitantes,
  bairroSelecionado,
  selecionarBairroMapa, filtrarPorBairro, irParaTabelaComBairro, irParaCalendarioComBairro,
  dados,
  // Marco 19
  interdicoesPorBairro, locaisInterditados,
  // Inteligência Tributária
  modo, selecionarModo,
  tributarioDados, tributarioEstado, tributarioMensagemErro, tributarioKpis,
  tributarioPorTipo, tributarioContribuintes, tributarioBairros, tributarioSemBairro,
  tributarioContribuinteSelecionado, filtrosDashboard,
  selecionarContribuinteTributario, fecharTabelaContribuinte,
  recarregarTributario,
  eAdmin,
} = useDashboard()

// Computed para transformar bairrosDados em Record para o mapa
const bairrosDadosMapa = computed(() => {
  const mapa: Record<string, {
    publicoTotal: number
    grandePorte: number
    pendentes: number
    autorizados: number
    topLocal: string | null
  }> = {}
  if (dados.value?.mapa.porBairro) {
    for (const b of dados.value.mapa.porBairro) {
      mapa[b.chave] = {
        publicoTotal: b.publicoTotal,
        grandePorte: b.grandePorte,
        pendentes: b.pendentes,
        autorizados: b.autorizados,
        topLocal: b.topLocal,
      }
    }
  }
  return mapa
})

const mapaCoropletico = ref<MapaCoropleticoInstance | null>(null)

// Sempre que maximiza/restaura o mapa o Leaflet precisa recalcular o tamanho.
watch(
  maximizado,
  async () => {
    await nextTick()
    mapaCoropletico.value?.garantirMapa()
    mapaCoropletico.value?.redimensionar()
  },
)

// Ranking exibido no painel lateral quando nenhum bairro está selecionado.
const rankingBairros = computed(() => dados.value?.mapa.porBairro ?? [])

function formatarPercentual(valor: number): string {
  return `${valor.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

function formatarDias(valor: number): string {
  return valor.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

// KPI cards dados
interface KpiCard {
  titulo: string
  valor: string
  subtitulo: string
  destaque: string
  corDestaque: 'sucesso' | 'alerta' | 'perigo' | 'neutro'
  icone: string
  clicavel: boolean
  acao?: (() => void) | undefined
  progresso?: number | undefined
  progressoRotulo?: string | undefined
  compacto?: boolean | undefined
}

const kpiCardsSituacao = computed<KpiCard[]>(() => {
  const k = kpis.value
  const corTaxa: KpiCard['corDestaque'] =
    k.totalEventos === 0
      ? 'neutro'
      : k.taxaAutorizacao >= 70
        ? 'sucesso'
        : k.taxaAutorizacao >= 50
          ? 'alerta'
          : 'perigo'
  const destaqueTaxa =
    k.totalEventos === 0
      ? 'Sem eventos no filtro atual'
      : k.taxaAutorizacao >= 70
        ? 'Boa taxa de autorização'
        : k.taxaAutorizacao >= 50
          ? 'Taxa moderada de autorização'
          : 'Atenção: baixa taxa de autorização'

  return [
    {
      titulo: 'Total de Eventos',
      valor: formatarNumero(k.totalEventos),
      subtitulo: `Autorizados (${formatarNumero(k.autorizados)})`,
      destaque: `Sem status informado (${formatarNumero(k.semStatusInformado)})`,
      corDestaque: 'neutro',
      icone: iconeEventos,
      clicavel: true,
      acao: () => irParaTabela('PENDENTE'),
    },
    {
      titulo: 'Taxa de Autorização',
      valor: k.totalEventos > 0 ? formatarPercentual(k.taxaAutorizacao) : '—',
      subtitulo: `${formatarNumero(k.autorizados)} de ${formatarNumero(k.totalEventos)} eventos autorizados`,
      destaque: destaqueTaxa,
      corDestaque: corTaxa,
      icone: iconeTaxa,
      clicavel: false,
      progresso: k.taxaAutorizacao,
      progressoRotulo: `Taxa de autorização: ${formatarPercentual(k.taxaAutorizacao)}`,
    },
    {
      titulo: 'Público Estimado',
      valor: formatarNumero(k.publicoTotal),
      subtitulo:
        k.publicoInformado > 0
          ? `Público estimado mediano: ${formatarNumero(k.publicoMediano)}`
          : 'Sem público informado no filtro',
      destaque: `Registros com público informado: ${formatarNumero(k.publicoInformado)}`,
      corDestaque: 'neutro',
      icone: iconePublico,
      clicavel: false,
    },
    {
      titulo: 'Antecedência do Pedido',
      valor:
        k.pedidosComAntecedencia > 0
          ? `${formatarDias(k.antecedenciaMediaDias)} dias`
          : '—',
      subtitulo:
        k.pedidosComAntecedencia > 0
          ? `Antecedência mediana: ${formatarDias(k.antecedenciaMedianaDias)} dias`
          : 'Sem pedidos com datas completas',
      destaque:
        k.pedidosComAntecedencia > 0
          ? `Menos de 7 dias: ${formatarPercentual(k.percentualPedidosMenos7Dias)} (${formatarNumero(k.pedidosMenos7Dias)})`
          : 'Sem dados de antecedência no filtro',
      corDestaque:
        k.pedidosComAntecedencia > 0 && k.percentualPedidosMenos7Dias > 0 ? 'alerta' : 'sucesso',
      icone: iconeCalendario,
      clicavel: false,
    },
  ]
})

const kpiCardsAtencao = computed<KpiCard[]>(() => {
  const k = kpis.value
  const percentualDoTotal = (valor: number): string =>
    k.totalEventos > 0 ? formatarPercentual(valor) : '—'

  return [
    {
      titulo: 'Pendentes (Total)',
      valor: formatarNumero(k.pendentesTotal),
      subtitulo: `Pendentes urgentes (próximos 7 dias): ${formatarNumero(k.pendentesUrgentes7Dias)}`,
      destaque:
        k.pendentesUrgentes7Dias > 0
          ? 'Ação prioritária nos próximos 7 dias'
          : 'Nenhum gargalo nos próximos 7 dias',
      corDestaque: k.pendentesUrgentes7Dias > 0 ? 'perigo' : 'sucesso',
      icone: iconeAlerta,
      clicavel: true,
      acao: () => irParaTabela('PENDENTE'),
      compacto: true,
    },
    {
      titulo: 'Pendentes Vencidos',
      valor: formatarNumero(k.pendentesVencidos),
      subtitulo: 'Data do evento anterior à data atual',
      destaque:
        k.pendentesVencidos > 0
          ? 'Requer regularização imediata'
          : 'Nenhum pendente vencido',
      corDestaque: k.pendentesVencidos > 0 ? 'perigo' : 'sucesso',
      icone: iconeVencidos,
      clicavel: k.pendentesVencidos > 0,
      acao: k.pendentesVencidos > 0 ? () => irParaTabela('PENDENTE') : undefined,
      compacto: true,
    },
    {
      titulo: 'Irregulares',
      valor: formatarNumero(k.irregulares),
      subtitulo: `${percentualDoTotal(k.percentualIrregulares)} do total filtrado`,
      destaque: k.irregulares > 0 ? 'Eventos em situação irregular' : 'Nenhum evento irregular',
      corDestaque: k.irregulares > 0 ? 'perigo' : 'sucesso',
      icone: iconeAlerta,
      clicavel: true,
      acao: () => irParaTabela('IRREGULAR'),
      compacto: true,
    },
    {
      titulo: 'Indeferidos',
      valor: formatarNumero(k.indeferidos),
      subtitulo: `${percentualDoTotal(k.percentualIndeferidos)} do total filtrado`,
      destaque: k.indeferidos > 0 ? 'Processos com status Indeferido' : 'Nenhum processo indeferido',
      corDestaque: k.indeferidos > 0 ? 'perigo' : 'sucesso',
      icone: iconeIndeferido,
      clicavel: true,
      acao: () => irParaTabela('INDEFERIDO'),
      compacto: true,
    },
  ]
})



function aoSelecionarBairroMapa(bairro: BairroMapa): void {
  selecionarBairroMapa(bairro)
}

function aoFecharBairroDetalhe(): void {
  selecionarBairroMapa(null)
}

function aoFiltrarPorBairro(): void {
  if (bairroSelecionado.value) {
    filtrarPorBairro(bairroSelecionado.value.chave)
  }
}

function aoIrTabelaBairro(): void {
  if (bairroSelecionado.value) {
    irParaTabelaComBairro(bairroSelecionado.value.chave)
  }
}

function aoIrCalendarioBairro(): void {
  if (bairroSelecionado.value) {
    irParaCalendarioComBairro(bairroSelecionado.value.chave)
  }
}

// Ícones SVG inline
const iconeEventos = `
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
  <line x1="16" y1="2" x2="16" y2="6" />
  <line x1="8" y1="2" x2="8" y2="6" />
  <line x1="3" y1="10" x2="21" y2="10" />
</svg>
`

const iconePublico = `
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
  <circle cx="9" cy="7" r="4" />
  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
</svg>
`

const iconeAlerta = `
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
  <line x1="12" y1="9" x2="12" y2="13" />
  <line x1="12" y1="17" x2="12.01" y2="17" />
</svg>
`

const iconeCalendario = `
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
  <line x1="16" y1="2" x2="16" y2="6" />
  <line x1="8" y1="2" x2="8" y2="6" />
  <line x1="3" y1="10" x2="21" y2="10" />
</svg>
`

const iconeTaxa = `
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <line x1="19" y1="5" x2="5" y2="19" />
  <circle cx="6.5" cy="6.5" r="2.5" />
  <circle cx="17.5" cy="17.5" r="2.5" />
</svg>
`

const iconeVencidos = `
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <circle cx="12" cy="12" r="10" />
  <polyline points="12 6 12 12 16 14" />
</svg>
`

const iconeIndeferido = `
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <circle cx="12" cy="12" r="10" />
  <line x1="15" y1="9" x2="9" y2="15" />
  <line x1="9" y1="9" x2="15" y2="15" />
</svg>
`

const iconeMapa = `
<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
  <line x1="8" y1="2" x2="8" y2="18" />
  <line x1="16" y1="6" x2="16" y2="22" />
</svg>
`
</script>

<template>
  <main id="conteudo-principal" tabindex="-1" class="pagina">
    <header class="pagina__cabecalho">
      <p class="pagina__trilha">
        Gestão de autorizações
        <span class="pagina__trilha-separador" aria-hidden="true">/</span>
        <span>Dashboard de inteligência operacional</span>
      </p>
      <h1 class="pagina__titulo">Dashboard</h1>
    </header>

    <!-- Filtros compactos (Marco 15 + 19 + 23) -->
    <FiltrosDashboard
      :anos="anos"
      :ano="ano"
      :meses="meses"
      :mes="mes"
      :data-inicio="dataInicio"
      :data-fim="dataFim"
      :status="status"
      :natureza-id="naturezaId"
      :naturezas="naturezas"
      :bairros="bairrosComSelecao"
      :busca-bairro="buscaBairro"
      :apenas-interdicao="apenasInterdicao"
      :apenas-grande-porte="apenasGrandePorte"
      @selecionar-ano="selecionarAno"
      @selecionar-mes="selecionarMes"
      @atualizar-data-inicio="atualizarDataInicio"
      @atualizar-data-fim="atualizarDataFim"
      @selecionar-status="selecionarStatus"
      @selecionar-natureza="selecionarNatureza"
      @atualizar-busca="buscarBairro"
      @alternar-bairro="alternarBairro"
      @limpar="limparFiltros"
      @alternar-interdicao="alternarInterdicao"
      @alternar-grande-porte="alternarGrandePorte"
    />

    <SeletorModoDashboard
      :modo="modo"
      @selecionar-modo="selecionarModo"
    />

    <div v-if="modo === 'eventos'" class="dashboard">
      <!-- Linha 1: KPIs de Situação dos Processos -->
      <section class="dashboard__linha dashboard__linha--kpis" aria-label="Situação dos processos">
        <CartaoKPI
          v-for="(card, index) in kpiCardsSituacao"
          :key="index"
          :titulo="card.titulo"
          :valor="card.valor"
          :subtitulo="card.subtitulo"
          :destaque="card.destaque"
          :cor-destaque="card.corDestaque"
          :icone="card.icone"
          :clicavel="card.clicavel"
          :progresso="card.progresso"
          :progresso-rotulo="card.progressoRotulo"
          :aria-label="`${card.titulo}: ${card.valor}`"
          @click="card.acao ?? (() => {})"
        />
      </section>

      <!-- Linha 2: Pontos de Atenção -->
      <section class="dashboard__linha dashboard__linha--atencao" aria-label="Pontos de atenção">
        <CartaoKPI
          v-for="(card, index) in kpiCardsAtencao"
          :key="index"
          :titulo="card.titulo"
          :valor="card.valor"
          :subtitulo="card.subtitulo"
          :destaque="card.destaque"
          :cor-destaque="card.corDestaque"
          :icone="card.icone"
          :clicavel="card.clicavel"
          :compacto="card.compacto"
          :aria-label="`${card.titulo}: ${card.valor}`"
          @click="card.acao ?? (() => {})"
        />
      </section>

      <!-- Linha 3: Perfil dos Eventos -->
      <PerfilEventos :kpis="kpis" />

      <!-- Linha 4: Cartões Operacionais (Próximos 7 dias + Eventos no mês) -->
      <section class="dashboard__linha dashboard__linha--operacional" aria-label="Resumo operacional">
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

      <!-- Linha 5: Mapa + Painel de Detalhe do Bairro -->
      <section
        class="dashboard__mapa-card cartao"
        :class="{ 'cartao--maximizado': maximizado }"
        aria-labelledby="mapa-titulo"
      >
        <header class="dashboard__secao-cabecalho dashboard__secao-cabecalho--mapa">
          <h2 id="mapa-titulo" class="dashboard__secao-titulo">
            <!-- eslint-disable-next-line vue/no-v-html -->
            <span aria-hidden="true" v-html="iconeMapa" />
            Eventos por bairro — {{ rotuloPeriodoMapa }}
          </h2>
          <BotaoMaximizar :maximizado="maximizado" @alternar="alternarMaximizar" />
        </header>

        <div class="dashboard__mapa-container">
          <div class="dashboard__mapa-wrapper">
            <MapaCoropletico
              ref="mapaCoropletico"
              :contagens="contagensMapa"
              :nomes="nomesMapa"
              :selecionados="bairrosSelecionados"
              :sem-bairro="semBairro"
              :faixas="faixasMapa"
              :maximo="maximoMapa"
              :bairros-dados="bairrosDadosMapa"
              :bairro-ativo="bairroSelecionado?.chave ?? null"
              :apenas-interdicao="apenasInterdicao"
              :interdicoes-por-bairro="interdicoesPorBairro"
              :locais-interditados="locaisInterditados"
              @selecionar-bairro="aoSelecionarBairroMapa"
            />
          </div>

          <!-- Painel lateral de detalhe do bairro (Marco 15) -->
          <BairroDetalhePanel
            :bairro="bairroSelecionado"
            :ranking="rankingBairros"
            :ocultar="maximizado"
            @filtrar="aoFiltrarPorBairro"
            @ir-tabela="aoIrTabelaBairro"
            @ir-calendario="aoIrCalendarioBairro"
            @selecionar="aoSelecionarBairroMapa"
            @fechar="aoFecharBairroDetalhe"
          />
        </div>
      </section>

      <!-- Linha 6: Inteligência Urbana (Tipo de Espaço + Top 5 Locais) -->
      <section class="dashboard__linha dashboard__linha--inteligencia" aria-label="Inteligência urbana">
        <TipoEspacoBarras
          :items="tiposEspaco"
          titulo="Demanda por Tipo de Espaço"
        />
        <TopLocais
          :items="topLocais"
          titulo="Top 5 Locais Mais Solicitados"
        />
      </section>

      <!-- Linha 7: Quebras do Relatório Anual de Eventos -->
      <section class="dashboard__linha dashboard__linha--graficos" aria-label="Análises do relatório anual">
        <GraficoMeses
          :meses="porMes"
          titulo="Sazonalidade — Eventos por Mês"
          subtitulo="Janeiro a dezembro no período filtrado"
        />
        <GraficoDiaSemana
          :dias="porDiaSemana"
          :total-eventos="kpis.totalEventos"
          titulo="Distribuição por Dia da Semana"
          subtitulo="Segunda a domingo · fim de semana destacado"
        />
        <BarrasNatureza
          :itens="porNatureza"
          :total-eventos="kpis.totalEventos"
          titulo="Eventos por Natureza"
        />
        <TopSolicitantes
          :itens="topSolicitantes"
          :total-eventos="kpis.totalEventos"
          titulo="Top 10 Solicitantes / Responsáveis"
        />
      </section>
    </div>
    <template v-else-if="modo === 'tributario'">
      <div
        v-if="tributarioEstado === 'CARREGANDO' && !tributarioDados"
        class="dashboard__carregando"
        aria-live="polite"
      >
        Carregando dashboard tributário…
      </div>

      <div v-else-if="tributarioEstado === 'ERRO'" class="dashboard__erro" role="alert">
        <p>{{ tributarioMensagemErro }}</p>
        <button type="button" class="botao botao--primario" @click="recarregarTributario">
          Tentar novamente
        </button>
      </div>

      <template v-else-if="tributarioDados">
        <div
          v-if="tributarioDados.totalEventos > 0 && tributarioDados.eventosTributados > 0"
          class="dashboard dashboard--tributario"
        >
          <section class="dashboard__linha dashboard__linha--kpis" aria-label="Indicadores tributários">
            <CartaoKPI
              v-for="(card, index) in tributarioKpis"
              :key="index"
              :titulo="card.titulo"
              :valor="card.valor"
              :subtitulo="card.subtitulo"
              :destaque="card.destaque"
              :cor-destaque="card.corDestaque"
              :icone="card.icone"
              :clicavel="false"
              :aria-label="card.subtitulo"
              :class="{ 'cartao-kpi--compacto': card.compacto }"
            />
          </section>

          <section class="dashboard__linha dashboard__linha--tributario" aria-label="Composição tributária">
            <TaxasPorTipoBarras
              :itens="tributarioPorTipo"
              titulo="Composição por Tipo de Taxa"
            />
            <TopContribuintesTributarios
              :itens="tributarioContribuintes"
              titulo="Maiores Contribuintes"
              :responsavel-selecionado="tributarioContribuinteSelecionado"
              @selecionar="selecionarContribuinteTributario"
            />
          </section>

          <TabelaContribuinte
            v-if="tributarioContribuinteSelecionado !== null"
            :responsavel="tributarioContribuinteSelecionado"
            :filtros="filtrosDashboard"
            :e-admin="eAdmin"
            @fechar="fecharTabelaContribuinte"
            @atualizado="recarregarTributario"
          />

          <MapaTributario
            :titulo-periodo="rotuloPeriodoMapa"
            :bairros="tributarioBairros"
            :selecionados="bairrosSelecionados"
            :sem-bairro="tributarioSemBairro"
            :apenas-interdicao="apenasInterdicao"
            :interdicoes-por-bairro="interdicoesPorBairro"
            :locais-interditados="locaisInterditados"
            @alternar-bairro="alternarBairro"
          />
        </div>

        <div v-else-if="tributarioDados.totalEventos > 0" class="dashboard__vazio">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
          <h3>Nenhum evento tributado neste recorte</h3>
          <p>
            {{ formatarNumero(tributarioDados.totalEventos) }}
            evento{{ tributarioDados.totalEventos !== 1 ? 's' : '' }}
            atende{{ tributarioDados.totalEventos !== 1 ? 'm' : '' }} aos filtros, mas nenhum possui taxa
            cadastrada no SIAT.
            <template v-if="apenasInterdicao">
              O filtro “Apenas interdição de via” seleciona eventos de interdição, que ainda não têm
              taxas lançadas.
            </template>
          </p>
          <div class="dashboard__vazio-acoes">
            <button
              v-if="apenasInterdicao"
              type="button"
              class="botao botao--primario"
              @click="alternarInterdicao"
            >
              Remover filtro de interdição
            </button>
            <button type="button" class="link" @click="limparFiltros">Limpar filtros</button>
          </div>
        </div>

        <div v-else class="dashboard__vazio">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
          <h3>Nenhum evento no filtro atual</h3>
          <p>
            Ajuste os filtros acima ou
            <button type="button" class="link" @click="limparFiltros">limpe todos</button>
            para ver o panorama tributário.
          </p>
        </div>
      </template>
    </template>

    <!-- Estado vazio / erro -->
    <div
      v-if="modo === 'eventos' && estado === 'CARREGANDO' && !dados"
      class="dashboard__carregando"
      aria-live="polite"
    >
      Carregando dashboard…
    </div>

    <div v-else-if="modo === 'eventos' && estado === 'ERRO'" class="dashboard__erro" role="alert">
      <p>{{ mensagemErro }}</p>
      <button type="button" class="botao botao--primario" @click="recarregar">Tentar novamente</button>
    </div>

    <div
      v-else-if="modo === 'eventos' && estado === 'PRONTO' && dados && (!kpis || kpis.totalEventos === 0)"
      class="dashboard__vazio"
    >
      <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
      <h3>Nenhum evento no filtro atual</h3>
      <p>Ajuste os filtros acima ou <button type="button" class="link" @click="limparFiltros">limpe todos</button> para ver o panorama completo.</p>
    </div>
  </main>
</template>