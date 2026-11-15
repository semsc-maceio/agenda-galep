<script setup lang="ts">
import { useImportacaoArquivo } from '@/composables/useImportacaoArquivo'
import type { ImportacaoArquivoEmits } from './tipos'

defineProps<{ carregando: boolean; erro: string }>()
const emit = defineEmits<ImportacaoArquivoEmits>()

const { arrastando, aoEntrarComArquivo, aoSairComArquivo, aoSoltar, aoSelecionar } =
  useImportacaoArquivo(emit)
</script>

<template>
  <section class="arquivo">
    <div
      class="arquivo__zona"
      :class="{ 'arquivo__zona--ativa': arrastando }"
      @dragover.prevent="aoEntrarComArquivo"
      @dragleave.prevent="aoSairComArquivo"
      @drop.prevent="aoSoltar"
    >
      <p>Arraste o arquivo .csv aqui</p>
      <p class="arquivo__dica">ou</p>
      <label class="arquivo__botao">
        Selecionar arquivo
        <input type="file" accept=".csv,text/csv" @change="aoSelecionar" />
      </label>
      <p class="arquivo__dica">Até 25 MB e 50 mil linhas por arquivo (UTF-8 ou Windows-1252).</p>
    </div>

    <p v-if="carregando" class="arquivo__status" role="status">Lendo arquivo…</p>
    <p v-if="erro.length > 0" class="arquivo__erro" role="alert">{{ erro }}</p>
  </section>
</template>
