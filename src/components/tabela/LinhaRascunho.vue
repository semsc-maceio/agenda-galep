<script setup lang="ts">
import { useLinhaRascunho } from '@/composables/useLinhaRascunho'
import type { LinhaRascunhoProps, LinhaRascunhoEmits } from '@/composables/useLinhaRascunho'

const props = defineProps<LinhaRascunhoProps>()
const emit = defineEmits<LinhaRascunhoEmits>()

const {
  colspan, ativo, dados, celulas, statusCelula, classeDaCelula,
  novo, salvar, descartar, aoEditar, aoFocar, aoSair, aoTeclar,
} = useLinhaRascunho(props, emit)
</script>

<template>
  <tr v-if="!ativo" class="tabela__rascunho">
    <td :colspan="colspan">
      <button type="button" class="rascunho" @click="novo">
        <span class="rascunho__mais" aria-hidden="true">+</span>
        <span class="rascunho__texto">
          <strong>Novo evento</strong>
          <small>Linha de rascunho · clique ou pressione Enter para editar na tabela</small>
        </span>
      </button>
    </td>
  </tr>

  <template v-else>
    <tr class="tabela__rascunho tabela__rascunho--ativa" aria-label="Novo evento — linha em edição">
      <td v-for="celula in celulas" :key="celula.chave" :class="classeDaCelula(celula)">
        <template v-if="celula.editor === 'NATUREZA'">
          <select
            :id="celula.id"
            class="rascunho__editor rascunho__editor--select"
            :class="{ 'rascunho__editor--erro': celula.erro.length > 0 }"
            :value="celula.valor"
            :aria-label="celula.rotulo"
            :aria-invalid="celula.erro.length > 0 ? 'true' : undefined"
            :aria-describedby="celula.erro.length > 0 ? celula.idErro : undefined"
            @change="aoEditar(celula.campo, $event)"
            @focus="aoFocar(celula.campo)"
            @blur="aoSair(celula.campo)"
            @keydown="aoTeclar(celula.campo, $event)"
          >
            <option value="">Natureza…</option>
            <option v-for="natureza in dados.naturezas" :key="natureza.id" :value="natureza.id">
              {{ natureza.nome }}
            </option>
          </select>
        </template>

        <template v-else-if="celula.chave === 'nomeEvento'">
          <input
            :id="celula.id"
            class="rascunho__editor"
            :class="{ 'rascunho__editor--erro': celula.erro.length > 0 }"
            type="text"
            :value="celula.valor"
            :placeholder="celula.placeholder"
            :aria-label="celula.rotulo"
            :aria-invalid="celula.erro.length > 0 ? 'true' : undefined"
            :aria-describedby="celula.erro.length > 0 ? celula.idErro : undefined"
            autocomplete="off"
            @input="aoEditar(celula.campo, $event)"
            @focus="aoFocar(celula.campo)"
            @blur="aoSair(celula.campo)"
            @keydown="aoTeclar(celula.campo, $event)"
          />
          <select
            :id="statusCelula.id"
            class="rascunho__editor rascunho__editor--select rascunho__editor--status"
            :class="{ 'rascunho__editor--erro': statusCelula.erro.length > 0 }"
            :value="statusCelula.valor"
            aria-label="Status do evento"
            :aria-invalid="statusCelula.erro.length > 0 ? 'true' : undefined"
            :aria-describedby="statusCelula.erro.length > 0 ? statusCelula.idErro : undefined"
            @change="aoEditar('status', $event)"
            @focus="aoFocar('status')"
            @blur="aoSair('status')"
            @keydown="aoTeclar('status', $event)"
          >
            <option v-for="status in statusCelula.opcoes" :key="status" :value="status">
              {{ statusCelula.rotulos[status] }}
            </option>
          </select>
        </template>

        <template v-else>
          <input
            :id="celula.id"
            class="rascunho__editor"
            :class="{ 'rascunho__editor--erro': celula.erro.length > 0 }"
            :type="celula.tipo"
            :value="celula.valor"
            :placeholder="celula.placeholder"
            :inputmode="celula.editor === 'NUMERO' ? 'numeric' : undefined"
            :aria-label="celula.rotulo"
            :aria-invalid="celula.erro.length > 0 ? 'true' : undefined"
            :aria-describedby="celula.erro.length > 0 ? celula.idErro : undefined"
            autocomplete="off"
            @input="aoEditar(celula.campo, $event)"
            @focus="aoFocar(celula.campo)"
            @blur="aoSair(celula.campo)"
            @keydown="aoTeclar(celula.campo, $event)"
          />
        </template>

        <span v-if="celula.erro.length > 0" :id="celula.idErro" class="rascunho__erro">
          {{ celula.erro }}
        </span>
        <span
          v-if="celula.chave === 'nomeEvento' && statusCelula.erro.length > 0"
          :id="statusCelula.idErro"
          class="rascunho__erro"
        >
          {{ statusCelula.erro }}
        </span>
      </td>
    </tr>

    <tr class="tabela__rascunho-acoes">
      <td :colspan="colspan">
        <div class="rascunho-acoes">
          <p class="rascunho-acoes__previa">
            <span><strong>Tipo de espaço:</strong> {{ dados.tipoEspaco }}</span>
            <span v-if="dados.grandePorte" class="rascunho-acoes__porte">Grande porte</span>
            <span v-if="dados.ocorrencias.length > 0">{{ dados.ocorrencias }}</span>
          </p>
          <p class="rascunho-acoes__resumo">{{ dados.resumo }}</p>
          <p v-if="dados.erroGeral.length > 0" class="rascunho-acoes__erro" role="alert">
            {{ dados.erroGeral }}
          </p>
          <div class="rascunho-acoes__conflito" role="status">
            <span
              v-if="dados.conflitos.length > 0"
              class="rascunho-acoes__badge rascunho-acoes__badge--exato"
              aria-label="Conflito exato de local"
            >
              Conflito exato
            </span>
            <span
              v-else-if="dados.locaisParecidos.length > 0"
              class="rascunho-acoes__badge rascunho-acoes__badge--parecido"
              aria-label="Local parecido"
            >
              Local parecido
            </span>
            <span>{{ dados.mensagemConflito }}</span>
            <ul v-if="dados.conflitos.length > 0" class="rascunho-acoes__lista">
              <li v-for="(conflito, i) in dados.conflitos" :key="i">{{ conflito }}</li>
            </ul>
            <ul
              v-if="dados.locaisParecidos.length > 0"
              class="rascunho-acoes__lista rascunho-acoes__lista--parecido"
            >
              <li v-for="(parecido, i) in dados.locaisParecidos" :key="i">{{ parecido }}</li>
            </ul>
            <span v-if="dados.locaisParecidos.length > 0" class="rascunho-acoes__dica">
              Se for o mesmo lugar, é possível gerenciar os eventos na seção de conflitos.
            </span>
            <span v-if="dados.precisaConfirmar">Confirme novamente para salvar mesmo assim.</span>
          </div>
          <div class="rascunho-acoes__botoes">
            <button type="button" class="botao-confirmar" :disabled="dados.salvando" @click="salvar">
              ✓ {{ dados.salvando ? 'Salvando…' : 'Salvar evento' }}
            </button>
            <button type="button" class="botao-descartar" @click="descartar">Descartar</button>
          </div>
        </div>
      </td>
    </tr>
  </template>
</template>
