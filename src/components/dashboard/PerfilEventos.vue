<script setup lang="ts">
import { computed } from 'vue'
import type { KpisExecutivos } from '@/types/dashboard'

const props = defineProps<{
  kpis: KpisExecutivos
}>()

interface QualidadeItem {
  readonly chave: string
  readonly rotulo: string
  readonly quantidade: number
  readonly percentual: number
  readonly percentualFormatado: string
}

const qualidade = computed<readonly QualidadeItem[]>(() => {
  const dados = props.kpis.qualidadeDados
  const total = dados.informada + dados.estimada + dados.semInformacao
  const itens = [
    { chave: 'informada', rotulo: 'Informada', quantidade: dados.informada },
    { chave: 'estimada', rotulo: 'Estimada', quantidade: dados.estimada },
    { chave: 'sem-informacao', rotulo: 'Sem informação', quantidade: dados.semInformacao },
  ]
  return itens.map((item) => {
    const percentual = total > 0 ? (item.quantidade / total) * 100 : 0
    return {
      ...item,
      percentual,
      percentualFormatado: formatarPercentual(percentual),
    }
  })
})

function formatarNumero(valor: number): string {
  return valor.toLocaleString('pt-BR')
}

function formatarPercentual(valor: number): string {
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}
</script>

<template>
  <section class="perfil-eventos" aria-labelledby="perfil-eventos-titulo">
    <header class="perfil-eventos__cabecalho">
      <h2 id="perfil-eventos-titulo" class="perfil-eventos__titulo">Perfil dos eventos</h2>
      <p class="perfil-eventos__subtitulo">
        Porte, concentração no fim de semana e qualidade dos registros
      </p>
    </header>

    <dl class="perfil-eventos__grade">
      <div class="perfil-eventos__item">
        <dt class="perfil-eventos__rotulo">Grande porte (500+ pessoas)</dt>
        <dd class="perfil-eventos__valor">{{ formatarNumero(kpis.grandePorte) }}</dd>
        <dd class="perfil-eventos__detalhe">
          {{ formatarPercentual(kpis.grandePortePercentual) }} dos registros com público informado
        </dd>
      </div>

      <div class="perfil-eventos__item">
        <dt class="perfil-eventos__rotulo">Em sábado ou domingo</dt>
        <dd class="perfil-eventos__valor">{{ formatarPercentual(kpis.percentualFimDeSemana) }}</dd>
        <dd class="perfil-eventos__detalhe">
          {{ formatarNumero(kpis.fimDeSemana) }} evento{{ kpis.fimDeSemana !== 1 ? 's' : '' }} no fim de semana
        </dd>
      </div>

      <div class="perfil-eventos__item perfil-eventos__item--qualidade">
        <dt class="perfil-eventos__rotulo">Qualidade dos dados</dt>
        <dd class="perfil-eventos__badges">
          <span
            v-for="item in qualidade"
            :key="item.chave"
            class="perfil-eventos__badge"
            :class="`perfil-eventos__badge--${item.chave}`"
            :title="`${formatarNumero(item.quantidade)} eventos`"
          >
            {{ item.rotulo }} {{ item.percentualFormatado }}
          </span>
        </dd>
        <dd class="perfil-eventos__detalhe">
          Sem status informado: {{ formatarNumero(kpis.semStatusInformado) }}
        </dd>
      </div>
    </dl>
  </section>
</template>
