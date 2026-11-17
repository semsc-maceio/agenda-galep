<script setup lang="ts">
import { useLogin } from '@/composables/useLogin'

const { email, senha, carregando, erro, podeEnviar, entrar } = useLogin()
</script>

<template>
  <main id="conteudo-principal" tabindex="-1" class="login">
    <form class="login__cartao" @submit.prevent="entrar">
      <h1>Agenda de Eventos · SEMSC</h1>
      <p class="login__dica">
        Acesso restrito à equipe. As contas são criadas pelo administrador — não há cadastro aberto.
      </p>

      <label class="login__campo">
        E-mail
        <input v-model="email" type="email" autocomplete="username" required />
      </label>

      <label class="login__campo">
        Senha
        <input v-model="senha" type="password" autocomplete="current-password" required />
      </label>

      <p v-if="erro.length > 0" class="login__erro" role="alert">{{ erro }}</p>

      <button type="submit" :disabled="!podeEnviar">
        {{ carregando ? 'Entrando…' : 'Entrar' }}
      </button>
    </form>
  </main>
</template>
