<script setup lang="ts">
import { useImportacaoResultado } from '@/composables/useImportacaoResultado'

const props = defineProps<{
  resultado: { importadas: number; rejeitadas: number } | null
  nomeArquivo: string
}>()

const emit = defineEmits<{
  (e: 'baixar-rejeitadas'): void
  (e: 'nova-importacao'): void
}>()

const { temRejeitadas } = useImportacaoResultado(props)
</script>

<template>
  <section class="resultado">
    <h2>Importação concluída</h2>
    <p v-if="resultado !== null" class="resultado__resumo">
      <strong>{{ resultado.importadas }}</strong> eventos importados
      e <strong>{{ resultado.rejeitadas }}</strong> rejeitados, de
      <strong>{{ resultado.importadas + resultado.rejeitadas }}</strong> linhas válidas.
    </p>
    <p class="resultado__arquivo">Arquivo: {{ nomeArquivo }}</p>

    <footer class="resultado__acoes">
      <button v-if="temRejeitadas" type="button" @click="emit('baixar-rejeitadas')">
        Baixar CSV das rejeitadas
      </button>
      <button type="button" class="resultado__nova" @click="emit('nova-importacao')">
        Importar outro arquivo
      </button>
    </footer>
  </section>
</template>
