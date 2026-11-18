<script setup lang="ts">
import { useAdminAbreviacoes } from '@/composables/admin/useAdminAbreviacoes'

const {
  abreviacoes,
  carregando,
  erro,
  mensagem,
  abreviacao,
  expandido,
  salvando,
  criar,
  excluir,
} = useAdminAbreviacoes()
</script>

<template>
  <section class="admin-secao cartao" aria-labelledby="admin-abreviacoes-titulo">
    <div class="admin-secao__cabecalho">
      <div>
        <h2 id="admin-abreviacoes-titulo" class="admin-secao__titulo">Abreviações de logradouro</h2>
        <p class="admin-secao__dica">
          Expansão das abreviações usadas na derivação do Local (seção 6.3):
          <code>AV</code> → <code>AVENIDA</code>, <code>R</code> → <code>RUA</code>. Sem ponto final —
          <code>AV.</code> também é reconhecida.
        </p>
      </div>
    </div>

    <form class="admin-form" @submit.prevent="criar">
      <div class="admin-form__linha">
        <label class="admin-form__campo">
          <span class="admin-form__rotulo">Abreviação</span>
          <input
            v-model="abreviacao"
            class="admin-input"
            type="text"
            placeholder="PCA"
            autocomplete="off"
            required
          />
        </label>
        <span class="admin-form__seta" aria-hidden="true">→</span>
        <label class="admin-form__campo">
          <span class="admin-form__rotulo">Forma expandida</span>
          <input
            v-model="expandido"
            class="admin-input"
            type="text"
            placeholder="PRACA"
            autocomplete="off"
            required
          />
        </label>
        <button type="submit" class="botao botao--primario" :disabled="salvando">Adicionar</button>
      </div>
    </form>

    <p v-if="mensagem.length > 0" class="admin-secao__mensagem" role="status">{{ mensagem }}</p>
    <p v-if="erro.length > 0" class="admin-secao__erro" role="alert">{{ erro }}</p>
    <p v-if="carregando" class="admin-secao__vazio" role="status">Carregando abreviações…</p>
    <p v-else-if="abreviacoes.length === 0" class="admin-secao__vazio">
      Nenhuma abreviação cadastrada.
    </p>

    <div v-else class="admin-tabela-wrap">
      <table class="tabela admin-tabela">
        <thead>
          <tr>
            <th class="tabela__celula" scope="col">Abreviação</th>
            <th class="tabela__celula" scope="col">Expandida</th>
            <th class="tabela__celula" scope="col"><span class="admin-sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in abreviacoes" :key="item.abreviacao">
            <td class="tabela__celula">{{ item.abreviacao }}</td>
            <td class="tabela__celula">{{ item.expandido }}</td>
            <td class="tabela__celula">
              <button
                type="button"
                class="botao botao--perigo-suave"
                :aria-label="`Excluir abreviação ${item.abreviacao}`"
                @click="excluir(item)"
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
