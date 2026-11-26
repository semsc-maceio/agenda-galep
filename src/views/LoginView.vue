<script setup lang="ts">
import { useLogin } from '@/composables/useLogin'

const {
  email, senha, carregando, erro, podeEnviar, entrar,
  mostrarAviso, abrirAviso, fecharAviso,
} = useLogin()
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

      <p class="login__aviso-privacidade">
        Sistema de uso restrito a servidores autorizados da SEMSC. As ações são
        rastreáveis para auditoria, conforme a LGPD (Lei nº 13.709/2018).
        <button type="button" class="login__link" @click="abrirAviso">
          Termos de Uso e Aviso de Privacidade
        </button>
      </p>
    </form>

    <div
      v-if="mostrarAviso"
      class="login__modal-fundo"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-aviso-privacidade"
    >
      <div class="login__modal">
        <h2 id="titulo-aviso-privacidade">Termos de Uso e Aviso de Privacidade</h2>

        <h3>Uso restrito</h3>
        <p>
          A Agenda de Eventos é destinada exclusivamente a servidores e colaboradores
          autorizados da Secretaria Municipal de Segurança Cidadã (SEMSC). O acesso é
          pessoal e intransferível; credenciais não devem ser compartilhadas.
        </p>

        <h3>Rastreabilidade e auditoria</h3>
        <p>
          Em conformidade com o Art. 46 da LGPD, o sistema registra operações e acessos
          aos dados (incluindo a abertura de detalhes de eventos) para fins de segurança
          da informação e auditoria interna.
        </p>

        <h3>Dados pessoais tratados</h3>
        <p>
          São tratados dados necessários à gestão de eventos, como nome do responsável,
          contatos institucionais e informações do processo. O tratamento ocorre para a
          execução de políticas públicas de segurança e para o cumprimento de obrigações
          legais, observando a minimização e a finalidade.
        </p>

        <h3>Direitos do titular</h3>
        <p>
          O titular pode solicitar confirmação de tratamento, acesso, correção ou
          eliminação de dados, nos termos da LGPD, pelo canal institucional de
          privacidade da SEMSC.
        </p>

        <h3>Contato do Encarregado (DPO)</h3>
        <p>
          Encarregado de Proteção de Dados da SEMSC —
          <a href="mailto:privacidade@semsc.maceio.al.gov.br">
            privacidade@semsc.maceio.al.gov.br
          </a>
        </p>

        <button type="button" class="botao botao--primario" @click="fecharAviso">
          Entendi
        </button>
      </div>
    </div>
  </main>
</template>
