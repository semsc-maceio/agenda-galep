<script setup lang="ts">
import { computed } from 'vue'
import type { DashboardTributario, MedianaPorTipo } from '@/types/dashboard'
import { formatarMoeda, formatarNumero } from '@/utils/formatacao'

const props = defineProps<{
  dados: DashboardTributario
}>()

function formatarPercentual(valor: number): string {
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}

function formatarMediana(valor: number | null): string {
  return valor === null ? '—' : formatarMoeda(valor)
}

const mediana = computed<MedianaPorTipo>(() => {
  const m = props.dados.medianaPorTipo
  return {
    SOLO: m?.SOLO ?? null,
    ISS: m?.ISS ?? null,
    PUBLICIDADE: m?.PUBLICIDADE ?? null,
    CAPELINHA: m?.CAPELINHA ?? null,
    COMERCIO_AMBULANTE: m?.COMERCIO_AMBULANTE ?? null,
  }
})

const contagemPorTipo = computed(() => {
  const porTipo = props.dados.porTipo ?? []
  const qtd = (tipo: 'SOLO' | 'ISS' | 'PUBLICIDADE'): number =>
    porTipo.find((item) => item.tipo === tipo)?.quantidade ?? 0
  return {
    solo: qtd('SOLO'),
    iss: qtd('ISS'),
    publicidade: qtd('PUBLICIDADE'),
  }
})

const semReceitaPorPessoa = computed(
  () => props.dados.receitaPorPessoa == null || (props.dados.publicoEstimadoTotal ?? 0) <= 0,
)

const destaquesNatureza = computed(() =>
  [...(props.dados.receitaPorPessoaPorNatureza ?? [])]
    .filter((item) => item.receitaPorPessoa !== null)
    .sort((a, b) => (b.receitaPorPessoa ?? 0) - (a.receitaPorPessoa ?? 0))
    .slice(0, 2),
)

const semArrecadacao = computed(() => (props.dados.arrecadacaoTotal ?? 0) <= 0)
</script>

<template>
  <section
    class="dashboard__linha dashboard__linha--tributario-executivos"
    aria-label="Indicadores tributários executivos"
  >
    <!-- Arrecadação lançada -->
    <article class="tributario-card tributario-executivo">
      <header class="tributario-executivo__cabecalho">
        <h3 class="tributario-executivo__titulo">Arrecadação Lançada</h3>
        <span class="tributario-executivo__icone" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="12" y1="1" x2="12" y2="23" />
            <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
          </svg>
        </span>
      </header>
      <p class="tributario-executivo__valor">{{ formatarMoeda(dados.arrecadacaoTotal) }}</p>
      <p class="tributario-executivo__linha">
        Solo {{ formatarNumero(contagemPorTipo.solo) }} |
        ISS {{ formatarNumero(contagemPorTipo.iss) }} |
        Publicidade {{ formatarNumero(contagemPorTipo.publicidade) }}
      </p>
      <p class="tributario-executivo__nota">
        {{ formatarNumero(dados.taxasLancadas) }} taxas lançadas ·
        {{ formatarNumero(dados.eventosComMultiplasTaxas) }} eventos com múltiplas taxas
      </p>
    </article>

    <!-- Arrecadação média e mediana -->
    <article class="tributario-card tributario-executivo">
      <header class="tributario-executivo__cabecalho">
        <h3 class="tributario-executivo__titulo">Arrecadação Média / Mediana</h3>
        <span class="tributario-executivo__icone" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="20" x2="18" y2="10" />
            <line x1="12" y1="20" x2="12" y2="4" />
            <line x1="6" y1="20" x2="6" y2="14" />
          </svg>
        </span>
      </header>
      <p class="tributario-executivo__valor">{{ formatarMoeda(dados.arrecadacaoMedia) }}</p>
      <p class="tributario-executivo__subtitulo">
        Mediana: <strong>{{ formatarMoeda(dados.arrecadacaoMediana) }}</strong>
      </p>
      <p class="tributario-executivo__linha tributario-executivo__linha--compacta">
        Solo {{ formatarMediana(mediana.SOLO) }} ·
        ISS {{ formatarMediana(mediana.ISS) }} ·
        Pub {{ formatarMediana(mediana.PUBLICIDADE) }}
      </p>
    </article>

    <!-- Receita por pessoa -->
    <article class="tributario-card tributario-executivo">
      <header class="tributario-executivo__cabecalho">
        <h3 class="tributario-executivo__titulo">Receita por Pessoa Estimada</h3>
        <span class="tributario-executivo__icone" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        </span>
      </header>
      <p class="tributario-executivo__valor">
        <template v-if="!semReceitaPorPessoa">
          {{ formatarMoeda(dados.receitaPorPessoa ?? 0) }} <small>/ pessoa</small>
        </template>
        <template v-else>—</template>
      </p>
      <p class="tributario-executivo__nota">
        <template v-if="dados.publicoEstimadoTotal > 0">
          Público estimado considerado: {{ formatarNumero(dados.publicoEstimadoTotal) }}
        </template>
        <template v-else>Sem público estimado no filtro</template>
      </p>
      <dl v-if="destaquesNatureza.length > 0" class="tributario-executivo__destaques">
        <div v-for="item in destaquesNatureza" :key="item.nome">
          <dt>{{ item.nome }}</dt>
          <dd>{{ formatarMoeda(item.receitaPorPessoa ?? 0) }}/pessoa</dd>
        </div>
      </dl>
      <p v-else class="tributario-executivo__nota">Sem destaques por natureza no filtro.</p>
    </article>

    <!-- Concentração -->
    <article class="tributario-card tributario-executivo">
      <header class="tributario-executivo__cabecalho">
        <h3 class="tributario-executivo__titulo">Índice de Concentração</h3>
        <span
          class="tributario-executivo__icone tributario-executivo__icone--alerta"
          aria-hidden="true"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </span>
      </header>
      <p class="tributario-executivo__valor tributario-executivo__valor--alerta">
        {{ semArrecadacao ? '—' : formatarPercentual(dados.concentracaoTop1BairroPct) }}
        <small v-if="!semArrecadacao">no bairro líder</small>
      </p>
      <p class="tributario-executivo__subtitulo">
        {{ semArrecadacao ? 'Sem arrecadação no filtro' : dados.concentracaoTop1BairroNome }}
      </p>
      <ul class="tributario-executivo__concentracao" role="list">
        <li>
          Top 5 Bairros:
          <strong>{{ formatarPercentual(dados.concentracaoTop5BairrosPct) }}</strong>
          ({{ formatarMoeda(dados.concentracaoTop5BairrosValor) }})
        </li>
        <li>
          Top 10 Contribuintes:
          <strong>{{ formatarPercentual(dados.concentracaoTop10ContribuintesPct) }}</strong>
          ({{ formatarMoeda(dados.concentracaoTop10ContribuintesValor) }})
        </li>
      </ul>
      <p v-if="dados.concentracaoTop10IncluiNaoInformado" class="tributario-executivo__nota">
        Top 10 inclui responsáveis “Não informado”.
      </p>
    </article>
  </section>
</template>
