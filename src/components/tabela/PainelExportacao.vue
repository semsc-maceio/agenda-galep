<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FormatoExportacao } from '@/services/auditoria'

/**
 * Painel compacto aberto pelo botão "Exportar". Os atalhos de seleção falam
 * com o composable da tabela; aqui só escolhemos o formato e disparamos a
 * geração — o ExcelJS continua carregando apenas no clique final.
 */

const props = defineProps<{
  readonly quantidade: number
  readonly naoAutorizados: number
  readonly gerando: boolean
  readonly mensagem: string
  readonly mensagemErro: boolean
}>()

const emit = defineEmits<{
  (e: 'selecionar-autorizados'): void
  (e: 'selecionar-fim-semana'): void
  (e: 'manter-autorizados'): void
  (e: 'limpar'): void
  (e: 'fechar'): void
  (e: 'exportar', formato: FormatoExportacao): void
}>()

const formato = ref<FormatoExportacao>('XLSX')

const rotuloAcao = computed<string>(() => {
  if (props.gerando) return 'Gerando…'
  if (formato.value === 'XLSX') return 'Baixar planilha Excel'
  if (formato.value === 'PDF') return 'Imprimir / salvar PDF'
  return 'Copiar resumo'
})
</script>

<template>
  <div class="exportacao">
    <div class="exportacao__topo">
      <p class="exportacao__contagem" role="status">
        <strong>{{ quantidade }}</strong>
        {{ quantidade === 1 ? 'evento selecionado' : 'eventos selecionados' }}
      </p>
      <button
        v-if="quantidade > 0"
        type="button"
        class="limpar-filtros"
        @click="emit('limpar')"
      >
        Limpar seleção
      </button>
    </div>

    <div class="exportacao__atalhos" role="group" aria-label="Seleção rápida">
      <button type="button" class="botao botao--secundario" @click="emit('selecionar-autorizados')">
        Marcar todos os Autorizados do filtro atual
      </button>
      <button type="button" class="botao botao--secundario" @click="emit('selecionar-fim-semana')">
        Marcar Autorizados de Sex a Dom desta semana
      </button>
    </div>

    <div v-if="naoAutorizados > 0" class="exportacao__aviso" role="alert">
      <p>
        <strong>{{ naoAutorizados }}</strong>
        {{ naoAutorizados === 1 ? 'evento selecionado não está' : 'eventos selecionados não estão' }}
        com status <strong>Autorizado</strong>. Confira antes de enviar a outro órgão.
      </p>
      <button type="button" class="botao botao--secundario" @click="emit('manter-autorizados')">
        Manter apenas Autorizados
      </button>
    </div>

    <fieldset class="exportacao__formatos">
      <legend class="exportacao__legenda">Formato de saída</legend>

      <label class="exportacao__formato" :class="{ 'exportacao__formato--ativo': formato === 'XLSX' }">
        <input v-model="formato" type="radio" name="formato-exportacao" value="XLSX" />
        <span>
          <strong>Planilha Excel oficial (.xlsx)</strong>
          <small>Layout da SEMSC com 13 colunas, cabeçalho institucional e destaque da data.</small>
        </span>
      </label>

      <label class="exportacao__formato" :class="{ 'exportacao__formato--ativo': formato === 'PDF' }">
        <input v-model="formato" type="radio" name="formato-exportacao" value="PDF" />
        <span>
          <strong>PDF / Impressão oficial (A4 paisagem)</strong>
          <small>Abre a impressão do navegador sem menus e filtros da tela; escolha “Salvar como PDF”.</small>
        </span>
      </label>

      <label class="exportacao__formato" :class="{ 'exportacao__formato--ativo': formato === 'RESUMO' }">
        <input v-model="formato" type="radio" name="formato-exportacao" value="RESUMO" />
        <span>
          <strong>Copiar resumo formatado</strong>
          <small>Texto curto com processo, evento e data para colar em despacho ou e-mail.</small>
        </span>
      </label>
    </fieldset>

    <p
      v-if="mensagem.length > 0"
      class="exportacao__mensagem"
      :class="{ 'exportacao__mensagem--erro': mensagemErro }"
      :role="mensagemErro ? 'alert' : 'status'"
    >
      {{ mensagem }}
    </p>

    <footer class="exportacao__acoes">
      <button type="button" class="botao botao--secundario" @click="emit('fechar')">Fechar</button>
      <button
        type="button"
        class="botao botao--primario"
        :disabled="gerando || quantidade === 0"
        @click="emit('exportar', formato)"
      >
        {{ rotuloAcao }}
      </button>
    </footer>
  </div>
</template>
