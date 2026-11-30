<script setup lang="ts">
import { computed } from 'vue'
import type { Evento } from '@/types/evento'
import {
  COLUNAS_EXPORTACAO,
  montarLinhasExportacao,
  periodoDosEventos,
} from '@/utils/agenda-exportacao'

/**
 * Área exclusiva de impressão (A4 paisagem). Fica fora do #app via Teleport e
 * só aparece em @media print quando o corpo recebe `imprimindo` — assim o
 * navegador gera o PDF sem menus, filtros ou a paginação da tela.
 */

const props = defineProps<{ readonly eventos: readonly Evento[] }>()

const periodo = computed<string>(() => periodoDosEventos(props.eventos))
const linhas = computed(() => montarLinhasExportacao(props.eventos))
</script>

<template>
  <Teleport to="body">
    <section class="impressao-oficial">
      <table class="impressao-oficial__tabela">
        <thead>
          <tr>
            <th :colspan="COLUNAS_EXPORTACAO.length" class="impressao-oficial__titulo">
              AGENDAMENTO DE EVENTOS
            </th>
          </tr>
          <tr v-if="periodo.length > 0">
            <th :colspan="COLUNAS_EXPORTACAO.length" class="impressao-oficial__periodo">
              {{ periodo }}
            </th>
          </tr>
          <tr>
            <th v-for="rotulo in COLUNAS_EXPORTACAO" :key="rotulo" scope="col">
              {{ rotulo }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="linha in linhas" :key="`${linha.numeroProcesso}-${linha.data}`">
            <td>{{ linha.numeroProcesso }}</td>
            <td>{{ linha.solicitacao }}</td>
            <td>{{ linha.nomeEvento }}</td>
            <td>{{ linha.responsavel }}</td>
            <td>{{ linha.endereco }}</td>
            <td>{{ linha.bairro }}</td>
            <td>{{ linha.montagem }}</td>
            <td class="impressao-oficial__data">{{ linha.data }}</td>
            <td>{{ linha.horario }}</td>
            <td>{{ linha.desmontagem }}</td>
            <td>{{ linha.publico }}</td>
            <td
              class="impressao-oficial__natureza"
              :data-natureza="linha.natureza"
            >
              {{ linha.natureza }}
            </td>
            <td
              class="impressao-oficial__status"
              :data-status="linha.status"
            >
              {{ linha.status }}
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </Teleport>
</template>
