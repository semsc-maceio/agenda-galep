<script setup lang="ts">
import { computed } from 'vue'
import type { DashboardTributario } from '@/types/dashboard'
import { formatarNumero } from '@/utils/formatacao'

const props = defineProps<{
  dados: DashboardTributario
}>()

function formatarPercentual(valor: number): string {
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}

const semTaxa = computed(() => ({
  total: props.dados.semTaxaLancada?.total ?? 0,
  pct: props.dados.semTaxaLancada?.pct ?? 0,
  grandePorteQtd: props.dados.semTaxaLancada?.grandePorteQtd ?? 0,
}))
const indicioSolo = computed(() => ({
  total: props.dados.indicioTaxaNaoCobrada?.total ?? 0,
  interdicaoAtivaQtd: props.dados.indicioTaxaNaoCobrada?.interdicaoAtivaQtd ?? 0,
}))
</script>

<template>
  <section
    class="dashboard__linha dashboard__linha--tributario-fiscalizacao"
    aria-label="Alertas de fiscalização"
  >
    <article class="tributario-card tributario-alerta tributario-alerta--ambar">
      <header class="tributario-alerta__cabecalho">
        <div>
          <h3 class="tributario-alerta__titulo">
            Eventos sem Taxa Lançada (Potencial de Evasão)
          </h3>
          <span class="tributario-alerta__badge tributario-alerta__badge--ambar">
            Atenção cadastral
          </span>
        </div>
        <span class="tributario-alerta__icone tributario-alerta__icone--ambar" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </span>
      </header>
      <p class="tributario-alerta__valor">
        {{ formatarNumero(semTaxa.total) }}
        <span class="tributario-alerta__percentual">({{ formatarPercentual(semTaxa.pct) }})</span>
      </p>
      <p class="tributario-alerta__descricao">
        Eventos autorizados ou de grande porte sem nenhuma taxa de Solo, ISS ou Publicidade lançada.
        Eventos religiosos, capelinha e infantis isentos não são considerados.
      </p>
      <p class="tributario-alerta__rodape">
        <strong>{{ formatarNumero(semTaxa.grandePorteQtd) }}</strong>
        {{ semTaxa.grandePorteQtd === 1 ? 'é de grande porte' : 'são de grande porte' }} sem taxa lançada
      </p>
    </article>

    <article class="tributario-card tributario-alerta tributario-alerta--vermelho">
      <header class="tributario-alerta__cabecalho">
        <div>
          <h3 class="tributario-alerta__titulo">
            Indício de Taxa Não Cobrada (Uso do Solo)
          </h3>
          <span class="tributario-alerta__badge tributario-alerta__badge--vermelho">
            Alto risco / Fiscalização
          </span>
        </div>
        <span class="tributario-alerta__icone tributario-alerta__icone--vermelho" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </span>
      </header>
      <p class="tributario-alerta__valor">{{ formatarNumero(indicioSolo.total) }}</p>
      <p class="tributario-alerta__descricao">
        Eventos irregulares ou com interdição de via sem Taxa de Uso do Solo lançada.
      </p>
      <p class="tributario-alerta__rodape">
        <strong>{{ formatarNumero(indicioSolo.interdicaoAtivaQtd) }}</strong>
        {{ indicioSolo.interdicaoAtivaQtd === 1 ? 'possui' : 'possuem' }} interdição de via ativa
      </p>
    </article>
  </section>
</template>
