<script setup lang="ts">
import MapaCoropletico from '@/components/dashboard/MapaCoropletico.vue'
import BotaoMaximizar from '@/components/ui/BotaoMaximizar.vue'
import {
  useMapaTributario,
  type MapaTributarioEmits,
  type MapaTributarioProps,
} from '@/composables/useMapaTributario'

const props = defineProps<MapaTributarioProps>()
const emit = defineEmits<MapaTributarioEmits>()

const {
  metrica,
  contagens,
  nomes,
  maximo,
  faixas,
  tooltipMetrica,
  legendaTitulo,
  legendaNota,
  ranking,
  rankingTitulo,
  rankingVazio,
  bairrosDadosVazio,
  maximizado,
  definirMapa,
  alternarMaximizar,
  definirMetrica,
  alternarBairro,
  aoSelecionarBairroMapa,
} = useMapaTributario(props, emit)
</script>

<template>
  <section
    class="dashboard__mapa-card cartao tributario-mapa"
    :class="{ 'cartao--maximizado': maximizado }"
    aria-labelledby="mapa-tributario-titulo"
  >
    <header class="dashboard__secao-cabecalho tributario-mapa__cabecalho">
      <h2 id="mapa-tributario-titulo" class="dashboard__secao-titulo">
        Mapa Tributário — {{ tituloPeriodo }}
      </h2>
      <div class="tributario-mapa__acoes">
        <div class="tributario-toggle" role="group" aria-label="Métrica do mapa tributário">
          <button
            type="button"
            class="tributario-toggle__botao"
            :class="{ 'tributario-toggle__botao--ativo': metrica === 'valor' }"
            :aria-pressed="metrica === 'valor'"
            @click="definirMetrica('valor')"
          >
            Arrecadação (R$)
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
        <BotaoMaximizar :maximizado="maximizado" @alternar="alternarMaximizar" />
      </div>
    </header>

    <div class="dashboard__mapa-container">
      <div class="dashboard__mapa-wrapper">
        <MapaCoropletico
          :ref="definirMapa"
          :contagens="contagens"
          :nomes="nomes"
          :selecionados="selecionados"
          :sem-bairro="semBairro"
          :faixas="faixas"
          :maximo="maximo"
          :bairros-dados="bairrosDadosVazio"
          :bairro-ativo="null"
          :apenas-interdicao="apenasInterdicao"
          :interdicoes-por-bairro="interdicoesPorBairro"
          :locais-interditados="locaisInterditados"
          :tooltip-metrica="tooltipMetrica"
          :legenda-titulo="legendaTitulo"
          :legenda-nota="legendaNota"
          :legenda-vertical="true"
          @selecionar-bairro="aoSelecionarBairroMapa"
        />
      </div>

      <aside class="ranking-tributario" aria-label="Top bairros arrecadadores">
        <header class="ranking-tributario__cabecalho">
          <h3 class="ranking-tributario__titulo">{{ rankingTitulo }}</h3>
          <p class="ranking-tributario__dica">Município inteiro · clique para filtrar</p>
        </header>

        <ol v-if="ranking.length > 0" class="ranking-tributario__lista" role="list">
          <li v-for="(item, index) in ranking" :key="item.chave">
            <button
              type="button"
              class="ranking-tributario__item"
              :class="{ 'ranking-tributario__item--selecionado': item.selecionado }"
              :aria-pressed="item.selecionado"
              :aria-label="`${item.selecionado ? 'Remover filtro de' : 'Filtrar por'} ${item.nome}: ${metrica === 'valor' ? `${item.valorFormatado} (${item.percentualFormatado} do total)` : item.quantidadeFormatada}`"
              @click="alternarBairro(item.chave)"
            >
              <span class="ranking-tributario__posicao">{{ index + 1 }}</span>
              <span class="ranking-tributario__info">
                <span class="ranking-tributario__nome">{{ item.nome }}</span>
                <span class="ranking-tributario__detalhe">
                  <template v-if="metrica === 'valor'">
                    {{ item.quantidadeFormatada }} evento{{ item.quantidade !== 1 ? 's' : '' }} tributado{{ item.quantidade !== 1 ? 's' : '' }}
                  </template>
                  <template v-else>
                    {{ item.valorFormatado }} arrecadados
                  </template>
                </span>
              </span>
              <span class="ranking-tributario__valor">
                <template v-if="metrica === 'valor'">
                  {{ item.valorFormatado }} · {{ item.percentualFormatado }}
                </template>
                <template v-else>
                  {{ item.quantidadeFormatada }}
                </template>
              </span>
              <span class="ranking-tributario__barra" aria-hidden="true">
                <span
                  class="ranking-tributario__preenchimento"
                  :style="{ width: `${item.largura}%` }"
                />
              </span>
            </button>
          </li>
        </ol>
        <p v-else class="ranking-tributario__vazio">{{ rankingVazio }}</p>
      </aside>
    </div>
  </section>
</template>
