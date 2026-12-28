<script setup lang="ts">
import {
  useTaxasPorTipoBarras,
  type TaxasPorTipoBarrasProps,
} from '@/composables/useTaxasPorTipoBarras'

const props = defineProps<TaxasPorTipoBarrasProps>()

const { metrica, linhas, totalFormatado, definirMetrica } = useTaxasPorTipoBarras(props)
</script>

<template>
  <section class="tributario-card taxas-barras" aria-labelledby="taxas-barras-titulo">
    <header class="tributario-card__cabecalho">
      <div>
        <h3 id="taxas-barras-titulo" class="tributario-card__titulo">{{ titulo }}</h3>
        <p class="tributario-card__subtitulo">Total no filtro: {{ totalFormatado }}</p>
      </div>
      <div class="tributario-toggle" role="group" aria-label="Métrica das barras por tipo de taxa">
        <button
          type="button"
          class="tributario-toggle__botao"
          :class="{ 'tributario-toggle__botao--ativo': metrica === 'valor' }"
          :aria-pressed="metrica === 'valor'"
          @click="definirMetrica('valor')"
        >
          Valor (R$)
        </button>
        <button
          type="button"
          class="tributario-toggle__botao"
          :class="{ 'tributario-toggle__botao--ativo': metrica === 'quantidade' }"
          :aria-pressed="metrica === 'quantidade'"
          @click="definirMetrica('quantidade')"
        >
          Quantidade
        </button>
      </div>
    </header>

    <ul class="taxas-barras__lista" role="list">
      <li v-for="linha in linhas" :key="linha.tipo" class="taxas-barras__item">
        <div class="taxas-barras__info">
          <span class="taxas-barras__nome">{{ linha.rotulo }}</span>
          <span class="taxas-barras__valores">
            <strong>
              {{ metrica === 'valor'
                ? linha.valorFormatado
                : `${linha.quantidadeFormatada} evento${linha.quantidade !== 1 ? 's' : ''}` }}
            </strong>
            <span class="taxas-barras__percentual">{{ linha.percentualFormatado }}</span>
          </span>
        </div>
        <div
          class="taxas-barras__barra"
          role="img"
          :aria-label="`${linha.rotulo}: ${linha.percentualFormatado} do total`"
        >
          <span
            class="taxas-barras__preenchimento"
            :style="{ width: `${linha.largura}%`, backgroundColor: linha.cor }"
          />
        </div>
        <p class="taxas-barras__detalhe">
          <template v-if="metrica === 'valor'">
            {{ linha.quantidadeFormatada }} evento{{ linha.quantidade !== 1 ? 's' : '' }} · {{ linha.valorFormatado }}
          </template>
          <template v-else>
            {{ linha.valorFormatado }} arrecadados
          </template>
        </p>
      </li>
    </ul>
  </section>
</template>
