<script setup lang="ts">
import { computed } from 'vue'
import ImportacaoArquivo from '@/components/importacao/ImportacaoArquivo.vue'
import ImportacaoPrevia from '@/components/importacao/ImportacaoPrevia.vue'
import ImportacaoResultado from '@/components/importacao/ImportacaoResultado.vue'
import { useImportacao } from '@/composables/useImportacao'
import type { ImportacaoPreviaProps } from '@/composables/useImportacaoPrevia'

const importacao = useImportacao()

const previaProps = computed<ImportacaoPreviaProps>(() => ({
  carregando: importacao.carregando.value,
  totalLinhas: importacao.linhasBrutas.value.length,
  validacao: importacao.validacao.value,
  cabecalho: importacao.cabecalho.value,
  mapeamento: importacao.mapeamento.value,
  naturezas: importacao.naturezas.value,
  bairros: importacao.bairros.value,
  decisoesNatureza: importacao.decisoesNatureza.value,
  decisoesBairro: importacao.decisoesBairro.value,
  podeGravar: importacao.podeIrParaPrevia.value,
}))
</script>

<template>
  <main id="conteudo-principal" tabindex="-1" class="importacao">
    <h1>Importação de CSV</h1>

    <ImportacaoArquivo
      v-if="importacao.etapa.value === 'ARQUIVO'"
      :carregando="importacao.carregando.value"
      :erro="importacao.erro.value"
      @carregar="importacao.carregarArquivo"
    />

    <ImportacaoPrevia
      v-else-if="importacao.etapa.value === 'PREVIA'"
      v-bind="previaProps"
      @mapear-coluna="importacao.mapearColuna"
      @decidir-natureza="importacao.decidirNatureza"
      @decidir-bairro="importacao.decidirBairro"
      @confirmar="importacao.confirmarGravacao"
      @voltar="importacao.reiniciar"
    />

    <section v-else-if="importacao.etapa.value === 'GRAVANDO'" class="gravando">
      <h2>Gravando…</h2>
      <p>
        {{ importacao.progresso.value.gravadas }} de {{ importacao.progresso.value.total }} eventos
      </p>
      <progress
        :value="importacao.progresso.value.gravadas"
        :max="Math.max(importacao.progresso.value.total, 1)"
      ></progress>
      <p v-if="importacao.erro.value.length > 0" class="importacao__erro" role="alert">
        {{ importacao.erro.value }}
      </p>
    </section>

    <ImportacaoResultado
      v-else
      :resultado="importacao.resultado.value"
      :nome-arquivo="importacao.nomeArquivo.value"
      @baixar-rejeitadas="importacao.gerarCsvRejeitadas"
      @nova-importacao="importacao.reiniciar"
    />
  </main>
</template>
