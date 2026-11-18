<script setup lang="ts">
import { useAdminImportacao } from '@/composables/admin/useAdminImportacao'

const { importacoes, carregando, erro, irParaImportacao, formatarDataHora, quemImportou } = useAdminImportacao()
</script>

<template>
  <section class="admin-secao cartao" aria-labelledby="admin-importacao-titulo">
    <div class="admin-secao__cabecalho">
      <div>
        <h2 id="admin-importacao-titulo" class="admin-secao__titulo">Importação de CSV</h2>
        <p class="admin-secao__dica">
          Traga a base existente para o sistema. A tela de importação valida o arquivo,
          mostra a prévia e só grava após a sua confirmação (RF-0.4).
        </p>
      </div>
      <button type="button" class="botao botao--primario" @click="irParaImportacao">
        Ir para a importação
      </button>
    </div>

    <h3 class="admin-secao__subtitulo">Importações recentes</h3>
    <p v-if="carregando" class="admin-secao__vazio" role="status">Carregando histórico…</p>
    <p v-else-if="erro.length > 0" class="admin-secao__erro" role="alert">{{ erro }}</p>
    <p v-else-if="importacoes.length === 0" class="admin-secao__vazio">Nenhuma importação registrada ainda.</p>
    <div v-else class="admin-tabela-wrap">
      <table class="tabela admin-tabela">
        <thead>
          <tr>
            <th class="tabela__celula" scope="col">Arquivo</th>
            <th class="tabela__celula" scope="col">Quando</th>
            <th class="tabela__celula" scope="col">Quem</th>
            <th class="tabela__celula" scope="col">Lidas</th>
            <th class="tabela__celula" scope="col">Importadas</th>
            <th class="tabela__celula" scope="col">Rejeitadas</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="importacao in importacoes" :key="importacao.id">
            <td class="tabela__celula">{{ importacao.nomeArquivo }}</td>
            <td class="tabela__celula">{{ formatarDataHora(importacao.importadoEm) }}</td>
            <td class="tabela__celula">{{ quemImportou(importacao.importadoPor) }}</td>
            <td class="tabela__celula">{{ importacao.linhasLidas }}</td>
            <td class="tabela__celula">{{ importacao.linhasImportadas }}</td>
            <td class="tabela__celula">{{ importacao.linhasRejeitadas }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
