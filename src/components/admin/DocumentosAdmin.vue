<script setup lang="ts">
import { useAdminDocumentos } from '@/composables/admin/useAdminDocumentos'

const {
  diretores,
  carregando,
  erro,
  mensagem,
  salvando,
  salvar,
} = useAdminDocumentos()
</script>

<template>
  <section class="admin-secao cartao" aria-labelledby="admin-documentos-titulo">
    <div class="admin-secao__cabecalho">
      <div>
        <h2 id="admin-documentos-titulo" class="admin-secao__titulo">Documentos do processo</h2>
        <p class="admin-secao__dica">
          Os quatro blocos de assinatura usados no alvará de autorização (nome, cargo e
          matrícula). O alvará e a declaração são exportados no detalhe do evento; a
          declaração é assinada pelo usuário logado com o nome completo e o CPF do perfil
          (editáveis em Meu perfil e na aba Usuários).
        </p>
      </div>
    </div>

    <p v-if="mensagem.length > 0" class="admin-secao__mensagem" role="status">{{ mensagem }}</p>
    <p v-if="erro.length > 0" class="admin-secao__erro" role="alert">{{ erro }}</p>
    <p v-if="carregando" class="admin-secao__vazio" role="status">Carregando diretores…</p>

    <form v-else class="admin-form" @submit.prevent="salvar">
      <ul class="admin-lista">
        <li v-for="diretor in diretores" :key="diretor.ordem" class="admin-lista__item">
          <h3 class="admin-secao__subtitulo">Assinatura {{ diretor.ordem }}</h3>
          <div class="admin-form__linha">
            <label class="admin-form__campo admin-form__campo--largo">
              <span class="admin-form__rotulo">Nome completo</span>
              <input
                v-model="diretor.nome"
                class="admin-input"
                type="text"
                autocomplete="off"
                required
              />
            </label>
            <label class="admin-form__campo">
              <span class="admin-form__rotulo">Matrícula</span>
              <input
                v-model="diretor.matricula"
                class="admin-input admin-input--pequeno"
                type="text"
                placeholder="983004-9"
                autocomplete="off"
                required
              />
            </label>
          </div>
          <label class="admin-form__campo">
            <span class="admin-form__rotulo">Cargo</span>
            <input
              v-model="diretor.cargo"
              class="admin-input"
              type="text"
              autocomplete="off"
              required
            />
          </label>
        </li>
      </ul>
      <div class="admin-form__linha">
        <button type="submit" class="botao botao--primario" :disabled="salvando">
          {{ salvando ? 'Salvando…' : 'Salvar diretores' }}
        </button>
      </div>
    </form>
  </section>
</template>
