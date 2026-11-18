<script setup lang="ts">
import { useAdminExcecoes } from '@/composables/admin/useAdminExcecoes'

const {
  excecoes,
  carregando,
  erro,
  mensagem,
  origem,
  destino,
  salvando,
  criar,
  excluir,
} = useAdminExcecoes()
</script>

<template>
  <section class="admin-secao cartao" aria-labelledby="admin-excecoes-titulo">
    <div class="admin-secao__cabecalho">
      <div>
        <h2 id="admin-excecoes-titulo" class="admin-secao__titulo">Exceções de local</h2>
        <p class="admin-secao__dica">
          Grafias de endereço que a normalização não consegue unir (ex.: <code>R DR JOAO</code> →
          <code>RUA DOUTOR JOAO</code>). Use somente quando a regra automática falhar; chaves sem
          acentos, em caixa alta.
        </p>
      </div>
    </div>

    <form class="admin-form" @submit.prevent="criar">
      <div class="admin-form__linha">
        <label class="admin-form__campo">
          <span class="admin-form__rotulo">Grafia a corrigir</span>
          <input
            v-model="origem"
            class="admin-input"
            type="text"
            placeholder="R DR JOAO"
            autocomplete="off"
            required
          />
        </label>
        <span class="admin-form__seta" aria-hidden="true">→</span>
        <label class="admin-form__campo">
          <span class="admin-form__rotulo">Grafia correta</span>
          <input
            v-model="destino"
            class="admin-input"
            type="text"
            placeholder="RUA DOUTOR JOAO"
            autocomplete="off"
            required
          />
        </label>
        <button type="submit" class="botao botao--primario" :disabled="salvando">Adicionar</button>
      </div>
    </form>

    <p v-if="mensagem.length > 0" class="admin-secao__mensagem" role="status">{{ mensagem }}</p>
    <p v-if="erro.length > 0" class="admin-secao__erro" role="alert">{{ erro }}</p>
    <p v-if="carregando" class="admin-secao__vazio" role="status">Carregando exceções…</p>
    <p v-else-if="excecoes.length === 0" class="admin-secao__vazio">
      Nenhuma exceção cadastrada. A normalização padrão está dando conta.
    </p>

    <div v-else class="admin-tabela-wrap">
      <table class="tabela admin-tabela">
        <thead>
          <tr>
            <th class="tabela__celula" scope="col">Grafia</th>
            <th class="tabela__celula" scope="col">→</th>
            <th class="tabela__celula" scope="col">Vira</th>
            <th class="tabela__celula" scope="col"><span class="admin-sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="excecao in excecoes" :key="excecao.id">
            <td class="tabela__celula">{{ excecao.chaveOrigem }}</td>
            <td class="tabela__celula" aria-hidden="true">→</td>
            <td class="tabela__celula">{{ excecao.chaveDestino }}</td>
            <td class="tabela__celula">
              <button
                type="button"
                class="botao botao--perigo-suave"
                :aria-label="`Excluir exceção ${excecao.chaveOrigem}`"
                @click="excluir(excecao)"
              >
                Excluir
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
