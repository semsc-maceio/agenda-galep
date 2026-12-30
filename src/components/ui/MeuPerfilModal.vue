<script setup lang="ts">
import Modal from '@/components/ui/Modal.vue'
import { useMeuPerfil } from '@/composables/useMeuPerfil'
import type { MeuPerfilModalEmits } from '@/composables/useMeuPerfil'

const emit = defineEmits<MeuPerfilModalEmits>()

const { nomeCompleto, cpf, salvando, erro, mensagem, podeEscrever, salvar, fechar } = useMeuPerfil(emit)
</script>

<template>
  <Modal titulo="Meus dados" largura="460px" @fechar="fechar">
    <form class="perfil-form" @submit.prevent="salvar">
      <p class="admin-secao__dica">
        Nome completo e CPF usados como assinante da declaração exportada no detalhe do
        evento. O CPF é exibido formatado e guardado apenas com os dígitos.
      </p>

      <p v-if="!podeEscrever" class="admin-secao__dica" role="status">
        Perfil de leitura não pode alterar os dados pessoais.
      </p>
      <p v-if="erro.length > 0" class="admin-secao__erro" role="alert">{{ erro }}</p>
      <p v-if="mensagem.length > 0" class="admin-secao__mensagem" role="status">{{ mensagem }}</p>

      <label class="admin-form__campo">
        <span class="admin-form__rotulo">Nome completo</span>
        <input
          v-model="nomeCompleto"
          class="admin-input"
          type="text"
          autocomplete="name"
          :disabled="!podeEscrever"
          required
        />
      </label>
      <label class="admin-form__campo">
        <span class="admin-form__rotulo">CPF</span>
        <input
          v-model="cpf"
          class="admin-input"
          type="text"
          inputmode="numeric"
          placeholder="000.000.000-00"
          autocomplete="off"
          :disabled="!podeEscrever"
          required
        />
      </label>

      <div class="perfil-form__acoes">
        <button type="button" class="botao botao--secundario" @click="fechar">Fechar</button>
        <button v-if="podeEscrever" type="submit" class="botao botao--primario" :disabled="salvando">
          {{ salvando ? 'Salvando…' : 'Salvar dados' }}
        </button>
      </div>
    </form>
  </Modal>
</template>
