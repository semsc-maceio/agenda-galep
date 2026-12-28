<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FormatoExportacao } from '@/services/auditoria'
import type { PeriodoEventos } from '@/services/eventos'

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
  (e: 'exportar', formato: FormatoExportacao, periodo?: PeriodoEventos): void
}>()

const formato = ref<FormatoExportacao>('XLSX')
const dataInicio = ref<string>('')
const dataFim = ref<string>('')
const modoPeriodo = computed<boolean>(
  () => dataInicio.value.length > 0 || dataFim.value.length > 0,
)
const periodoValido = computed<boolean>(
  () => dataInicio.value.length > 0 && dataFim.value.length > 0 && dataInicio.value <= dataFim.value,
)

const rotuloAcao = computed<string>(() => {
  if (props.gerando) return 'Gerando…'
  if (formato.value === 'XLSX') return 'Baixar planilha Excel'
  if (formato.value === 'PDF') return 'Imprimir / salvar PDF'
  return 'Copiar resumo'
})

function limparPeriodo(): void {
  dataInicio.value = ''
  dataFim.value = ''
}

function exportar(): void {
  if (modoPeriodo.value) {
    if (!periodoValido.value) return
    emit('exportar', formato.value, { inicio: dataInicio.value, fim: dataFim.value })
    return
  }
  emit('exportar', formato.value)
}
</script>

<template>
  <div class="exportacao">
    <div class="exportacao__topo">
      <p class="exportacao__contagem" role="status">
        <template v-if="!modoPeriodo">
          <strong>{{ quantidade }}</strong>
          {{ quantidade === 1 ? 'evento selecionado' : 'eventos selecionados' }}
        </template>
        <span v-else-if="periodoValido">O período inclui todos os processos e status, sem considerar a seleção da tabela.</span>
        <span v-else>Preencha as duas datas para exportar pelo período.</span>
      </p>
      <button
        v-if="!modoPeriodo && quantidade > 0"
        type="button"
        class="limpar-filtros"
        @click="emit('limpar')"
      >
        Limpar seleção
      </button>
      <button
        v-else-if="modoPeriodo"
        type="button"
        class="limpar-filtros"
        @click="limparPeriodo"
      >
        Limpar datas
      </button>
    </div>

    <div class="exportacao__periodo">
      <p class="exportacao__periodo-ajuda">Opcional: informe as datas para exportar todos os processos do período.</p>
      <label>
        <span>Início do período</span>
        <input v-model="dataInicio" type="date" :max="dataFim || undefined" />
      </label>
      <label>
        <span>Fim do período</span>
        <input v-model="dataFim" type="date" :min="dataInicio || undefined" />
      </label>
      <p v-if="dataInicio.length > 0 && dataFim.length > 0 && dataInicio > dataFim" role="alert">
        A data inicial deve ser anterior ou igual à data final.
      </p>
    </div>

    <div v-if="!modoPeriodo" class="exportacao__atalhos" role="group" aria-label="Seleção rápida">
      <button type="button" class="botao botao--secundario" @click="emit('selecionar-autorizados')">
        Marcar todos os Autorizados do filtro atual
      </button>
      <button type="button" class="botao botao--secundario" @click="emit('selecionar-fim-semana')">
        Marcar Autorizados de Sex a Dom desta semana
      </button>
    </div>

    <div v-if="!modoPeriodo && naoAutorizados > 0" class="exportacao__aviso" role="alert">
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
        :disabled="gerando || (modoPeriodo ? !periodoValido : quantidade === 0)"
        @click="exportar"
      >
        {{ rotuloAcao }}
      </button>
    </footer>
  </div>
</template>
