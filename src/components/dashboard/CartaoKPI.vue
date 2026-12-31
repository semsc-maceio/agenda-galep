<script setup lang="ts">
export interface MetricaKpi {
  readonly rotulo: string
  readonly valor: string
}

defineProps<{
  titulo: string
  valor: string | number
  subtitulo?: string | undefined
  destaque?: string | undefined
  corDestaque?: 'sucesso' | 'alerta' | 'perigo' | 'neutro' | undefined
  icone?: string | undefined
  clicavel?: boolean | undefined
  compacto?: boolean | undefined
  ariaLabel?: string | undefined
  /** Percentual (0–100) para barra de progresso fina; omitido não exibe barra. */
  progresso?: number | undefined
  progressoRotulo?: string | undefined
  /** Métricas extras em linha (ex.: média e mediana lado a lado). */
  metricas?: readonly MetricaKpi[] | undefined
}>()

defineEmits<{
  (e: 'click'): void
}>()

const classesDestaque = {
  sucesso: 'cartao-kpi__destaque--sucesso',
  alerta: 'cartao-kpi__destaque--alerta',
  perigo: 'cartao-kpi__destaque--perigo',
  neutro: 'cartao-kpi__destaque--neutro',
}

function limitarPercentual(valor: number): number {
  return Math.min(100, Math.max(0, valor))
}
</script>

<template>
  <article
    class="cartao-kpi"
    :class="{ 'cartao-kpi--clicavel': clicavel, 'cartao-kpi--compacto': compacto }"
    :aria-label="ariaLabel"
    :tabindex="clicavel ? 0 : undefined"
    @click="clicavel && $emit('click')"
    @keydown.enter="clicavel && $emit('click')"
    @keydown.space.prevent="clicavel && $emit('click')"
  >
    <header class="cartao-kpi__cabecalho">
      <h3 class="cartao-kpi__titulo">{{ titulo }}</h3>
      <!-- eslint-disable-next-line vue/no-v-html -->
      <span v-if="icone" class="cartao-kpi__icone" aria-hidden="true" v-html="icone" />
    </header>
    <div class="cartao-kpi__valor">{{ valor }}</div>
    <div
      v-if="progresso !== undefined"
      class="cartao-kpi__progresso"
      role="img"
      :aria-label="progressoRotulo ?? `Progresso: ${limitarPercentual(progresso).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`"
    >
      <span
        class="cartao-kpi__progresso-preenchimento"
        :style="{ width: `${limitarPercentual(progresso)}%` }"
      />
    </div>
    <dl v-if="metricas && metricas.length > 0" class="cartao-kpi__metricas">
      <div v-for="metrica in metricas" :key="metrica.rotulo" class="cartao-kpi__metrica">
        <dt>{{ metrica.rotulo }}</dt>
        <dd>{{ metrica.valor }}</dd>
      </div>
    </dl>
    <p v-if="subtitulo" class="cartao-kpi__subtitulo">{{ subtitulo }}</p>
    <p v-if="destaque" :class="['cartao-kpi__destaque', classesDestaque[corDestaque ?? 'neutro']]">
      {{ destaque }}
    </p>
  </article>
</template>