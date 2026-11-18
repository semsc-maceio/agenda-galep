<script setup lang="ts">
import { useAdminUsuarios } from '@/composables/admin/useAdminUsuarios'

const {
  usuarios,
  carregando,
  erro,
  mensagem,
  salvandoId,
  ehProprio,
  alternarPapel,
} = useAdminUsuarios()
</script>

<template>
  <section class="admin-secao cartao" aria-labelledby="admin-usuarios-titulo">
    <div class="admin-secao__cabecalho">
      <div>
        <h2 id="admin-usuarios-titulo" class="admin-secao__titulo">Usuários e perfis</h2>
        <p class="admin-secao__dica">
          Quem acessa a agenda e com qual papel. <code>ADMIN</code> importa o CSV e gerencia os
          catálogos; <code>EQUIPE</code> usa as visões e edita eventos. Contas são criadas e
          removidas no Supabase Dashboard (Authentication → Users); aqui você só alterna o papel.
          O seu próprio papel não pode ser alterado por esta tela.
        </p>
      </div>
    </div>

    <p v-if="mensagem.length > 0" class="admin-secao__mensagem" role="status">{{ mensagem }}</p>
    <p v-if="erro.length > 0" class="admin-secao__erro" role="alert">{{ erro }}</p>
    <p v-if="carregando" class="admin-secao__vazio" role="status">Carregando usuários…</p>

    <div v-else class="admin-tabela-wrap">
      <table class="tabela admin-tabela">
        <thead>
          <tr>
            <th class="tabela__celula" scope="col">E-mail</th>
            <th class="tabela__celula" scope="col">Papel</th>
            <th class="tabela__celula" scope="col"><span class="admin-sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="usuario in usuarios" :key="usuario.id">
            <td class="tabela__celula">{{ usuario.email }}</td>
            <td class="tabela__celula">
              <span class="admin-badge" :class="usuario.papel === 'ADMIN' ? 'admin-badge--ok' : ''">
                {{ usuario.papel }}
              </span>
            </td>
            <td class="tabela__celula">
              <button
                v-if="!ehProprio(usuario)"
                type="button"
                class="botao botao--secundario"
                :disabled="salvandoId === usuario.id"
                @click="alternarPapel(usuario)"
              >
                {{ usuario.papel === 'ADMIN' ? 'Tornar equipe' : 'Tornar admin' }}
              </button>
              <span v-else class="admin-lista__vazio">você</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
