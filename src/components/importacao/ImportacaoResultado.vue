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

const { temRejeitadas, avisoBaixado, baixarRejeitadas } = useImportacaoResultado(
  props,
  () => emit('baixar-rejeitadas'),
)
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

    <p v-if="temRejeitadas" class="resultado__lgpd" role="note">
      <strong>Atenção:</strong> o CSV de rejeitadas contém dados pessoais protegidos pela
      LGPD (Lei nº 13.709/2018). Use apenas nos canais institucionais da SEMSC e não o
      compartilhe externamente.
    </p>

    <footer class="resultado__acoes">
      <button v-if="temRejeitadas" type="button" @click="baixarRejeitadas">
        Baixar CSV das rejeitadas
      </button>
      <button type="button" class="resultado__nova" @click="emit('nova-importacao')">
        Importar outro arquivo
      </button>
    </footer>

    <p v-if="avisoBaixado" class="resultado__aviso" role="status">
      Arquivo gerado. Guarde-o em local seguro e descarte a cópia após a conferência.
    </p>
  </section>
</template>
