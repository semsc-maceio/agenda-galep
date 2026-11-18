<script setup lang="ts">
import { useAdminNaturezas } from '@/composables/admin/useAdminNaturezas'

const {
  naturezas,
  carregando,
  erro,
  mensagem,
  novoNome,
  salvando,
  editandoId,
  editandoNome,
  criar,
  iniciarRenomear,
  cancelarRenomear,
  salvarRenomear,
  alternarSituacao,
} = useAdminNaturezas()
</script>

<template>
  <section class="admin-secao cartao" aria-labelledby="admin-naturezas-titulo">
    <div class="admin-secao__cabecalho">
      <div>
        <h2 id="admin-naturezas-titulo" class="admin-secao__titulo">Naturezas</h2>
        <p class="admin-secao__dica">
          Catálogo controlado das classificações de evento. Inative em vez de excluir —
          eventos já gravados mantêm a natureza vinculada.
        </p>
      </div>
    </div>

    <form class="admin-form" @submit.prevent="criar">
      <div class="admin-form__linha">
        <label class="admin-form__campo admin-form__campo--largo">
          <span class="admin-form__rotulo">Nova natureza</span>
          <input
            v-model="novoNome"
            class="admin-input"
            type="text"
            placeholder="FESTA"
            autocomplete="off"
            required
          />
        </label>
        <button type="submit" class="botao botao--primario" :disabled="salvando">Adicionar</button>
      </div>
    </form>

    <p v-if="mensagem.length > 0" class="admin-secao__mensagem" role="status">{{ mensagem }}</p>
    <p v-if="erro.length > 0" class="admin-secao__erro" role="alert">{{ erro }}</p>
    <p v-if="carregando" class="admin-secao__vazio" role="status">Carregando naturezas…</p>

    <ul v-else class="admin-lista">
      <li v-for="natureza in naturezas" :key="natureza.id" class="admin-lista__item admin-lista__item--linha">
        <template v-if="editandoId === natureza.id">
          <input
            v-model="editandoNome"
            class="admin-input admin-input--pequeno"
            type="text"
            autocomplete="off"
            autofocus
            @keyup.enter="salvarRenomear(natureza.id)"
            @keyup.escape="cancelarRenomear"
          />
          <button type="button" class="botao botao--secundario" @click="salvarRenomear(natureza.id)">Salvar</button>
          <button type="button" class="botao botao--perigo-suave" @click="cancelarRenomear">Cancelar</button>
        </template>
        <template v-else>
          <span class="admin-lista__nome">{{ natureza.nome }}</span>
          <span
            class="admin-badge"
            :class="natureza.situacao === 'ATIVA' ? 'admin-badge--ok' : 'admin-badge--inativa'"
          >
            {{ natureza.situacao === 'ATIVA' ? 'ativa' : 'inativa' }}
          </span>
          <span class="admin-lista__acoes">
            <button type="button" class="botao botao--secundario" @click="iniciarRenomear(natureza)">Renomear</button>
            <button type="button" class="botao botao--secundario" @click="alternarSituacao(natureza)">
              {{ natureza.situacao === 'ATIVA' ? 'Inativar' : 'Reativar' }}
            </button>
          </span>
        </template>
      </li>
    </ul>
  </section>
</template>
