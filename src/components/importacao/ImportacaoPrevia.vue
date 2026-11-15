<script setup lang="ts">
import { useImportacaoPrevia } from '@/composables/useImportacaoPrevia'
import type { ImportacaoPreviaProps, ImportacaoPreviaEmits } from '@/composables/useImportacaoPrevia'

const props = defineProps<ImportacaoPreviaProps>()
const emit = defineEmits<ImportacaoPreviaEmits>()

const {
  totalValidas, totalErros, errosLimitados, colunasSemCampo,
  naturezasDesconhecidas, bairrosDesconhecidos, CAMPOS_MAPEAMENTO,
  aoMapearColuna, aoDecidirNatureza, aoDecidirBairro,
} = useImportacaoPrevia(props, emit)
</script>

<template>
  <section class="previa">
    <header class="previa__resumo">
      <span>Linhas lidas: <strong>{{ totalLinhas }}</strong></span>
      <span>Válidas: <strong>{{ totalValidas }}</strong></span>
      <span>Com erro: <strong>{{ totalErros }}</strong></span>
    </header>

    <!-- Mapeamento manual das colunas não reconhecidas (RF-0.2) -->
    <div v-if="colunasSemCampo.length > 0" class="previa__mapeamento">
      <h3>Colunas não reconhecidas — associe cada uma a um campo</h3>
      <div v-for="indice in colunasSemCampo" :key="indice" class="previa__mapeamento-linha">
        <span>“{{ cabecalho[indice] }}”</span>
        <select
          :value="(mapeamento[indice] ?? 'IGNORAR')"
          :aria-label="`Mapear coluna ${cabecalho[indice] ?? ''}`"
          @change="aoMapearColuna(indice, $event)"
        >
          <option v-for="opcao in CAMPOS_MAPEAMENTO" :key="opcao.valor" :value="opcao.valor">
            {{ opcao.rotulo }}
          </option>
        </select>
      </div>
    </div>

    <!-- Valores desconhecidos de Natureza e Bairro (RF-0.4) -->
    <div v-if="naturezasDesconhecidas.length > 0" class="previa__desconhecidos">
      <h3>Naturezas desconhecidas</h3>
      <div v-for="valor in naturezasDesconhecidas" :key="valor" class="previa__desconhecido">
        <span>“{{ valor }}”</span>
        <select aria-label="Associar natureza" @change="aoDecidirNatureza(valor, $event)">
          <option value="" disabled selected>Escolher…</option>
          <option value="NOVA">Criar nova natureza com este nome</option>
          <option v-for="natureza in naturezas" :key="natureza.id" :value="natureza.id">
            Usar existente: {{ natureza.nome }}
          </option>
        </select>
      </div>
    </div>

    <div v-if="bairrosDesconhecidos.length > 0" class="previa__desconhecidos">
      <h3>Bairros desconhecidos</h3>
      <div v-for="valor in bairrosDesconhecidos" :key="valor" class="previa__desconhecido">
        <span>“{{ valor }}”</span>
        <select aria-label="Associar bairro" @change="aoDecidirBairro(valor, $event)">
          <option value="" disabled selected>Escolher…</option>
          <option value="DESCONHECER">Manter como bairro desconhecido</option>
          <option v-for="bairro in bairros" :key="bairro.id" :value="bairro.id">
            Usar: {{ bairro.nome }} (salva como apelido)
          </option>
        </select>
      </div>
    </div>

    <!-- Tabela de erros por linha (RF-0.4) -->
    <div v-if="totalErros > 0" class="previa__erros">
      <h3>Erros (primeiros {{ errosLimitados.length }} de {{ totalErros }})</h3>
      <table>
        <thead>
          <tr><th>Linha</th><th>Coluna</th><th>Valor</th><th>Motivo</th></tr>
        </thead>
        <tbody>
          <tr v-for="(erroItem, i) in errosLimitados" :key="i">
            <td>{{ erroItem.linha }}</td>
            <td>{{ erroItem.coluna }}</td>
            <td>{{ erroItem.valor || '—' }}</td>
            <td>{{ erroItem.motivo }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <footer class="previa__acoes">
      <button type="button" :disabled="carregando" @click="emit('voltar')">Voltar</button>
      <button
        type="button"
        class="previa__confirmar"
        :disabled="!podeGravar || carregando || totalValidas === 0"
        @click="emit('confirmar')"
      >
        {{ carregando ? 'Validando…' : `Importar ${totalValidas} linhas válidas` }}
      </button>
    </footer>
  </section>
</template>
