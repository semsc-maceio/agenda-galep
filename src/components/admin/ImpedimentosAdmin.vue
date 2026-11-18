<script setup lang="ts">
import { useAdminImpedimentos } from '@/composables/admin/useAdminImpedimentos'

const {
  impedimentos,
  carregando,
  erro,
  mensagem,
  endereco,
  motivo,
  inicio,
  fim,
  editandoId,
  salvando,
  localDerivado,
  novo,
  editar,
  salvar,
  alternarAtivo,
  excluir,
  formatarPeriodo,
} = useAdminImpedimentos()
</script>

<template>
  <section class="admin-secao cartao" aria-labelledby="admin-impedimentos-titulo">
    <div class="admin-secao__cabecalho">
      <div>
        <h2 id="admin-impedimentos-titulo" class="admin-secao__titulo">Impedimentos</h2>
        <p class="admin-secao__dica">
          Bloqueios de eventos em um local por um período (obra, determinação superior…).
          Enquanto ativo, o banco recusa criar, editar ou autorizar um evento cuja ocupação
          toque o período. A carga histórica de CSV não é afetada.
        </p>
      </div>
    </div>

    <form class="admin-form" @submit.prevent="salvar">
      <div class="admin-form__linha admin-form__linha--form">
        <label class="admin-form__campo admin-form__campo--largo">
          <span class="admin-form__rotulo">Endereço do local</span>
          <input
            v-model="endereco"
            class="admin-input"
            type="text"
            placeholder="RUA DESEMBARGADOR JOSÉ BATISTA DE MELO, 120"
            autocomplete="off"
            required
          />
        </label>
      </div>
      <p v-if="localDerivado.length > 0" class="admin-form__dica">
        Local reconhecido como <code>{{ localDerivado }}</code> — o bloqueio vale para qualquer
        evento nesse local, não importa a grafia digitada.
      </p>
      <div class="admin-form__linha">
        <label class="admin-form__campo">
          <span class="admin-form__rotulo">Motivo</span>
          <input
            v-model="motivo"
            class="admin-input"
            type="text"
            placeholder="OBRA"
            autocomplete="off"
            required
          />
        </label>
        <label class="admin-form__campo">
          <span class="admin-form__rotulo">Início</span>
          <input v-model="inicio" class="admin-input" type="datetime-local" required />
        </label>
        <label class="admin-form__campo">
          <span class="admin-form__rotulo">Fim</span>
          <input v-model="fim" class="admin-input" type="datetime-local" required />
        </label>
      </div>
      <div class="admin-form__linha">
        <button type="submit" class="botao botao--primario" :disabled="salvando">
          {{ editandoId === null ? 'Adicionar impedimento' : 'Salvar alterações' }}
        </button>
        <button v-if="editandoId !== null" type="button" class="botao botao--secundario" @click="novo">
          Cancelar edição
        </button>
      </div>
    </form>

    <p v-if="mensagem.length > 0" class="admin-secao__mensagem" role="status">{{ mensagem }}</p>
    <p v-if="erro.length > 0" class="admin-secao__erro" role="alert">{{ erro }}</p>
    <p v-if="carregando" class="admin-secao__vazio" role="status">Carregando impedimentos…</p>
    <p v-else-if="impedimentos.length === 0" class="admin-secao__vazio">
      Nenhum impedimento cadastrado.
    </p>

    <ul v-else class="admin-lista">
      <li
        v-for="impedimento in impedimentos"
        :key="impedimento.id"
        class="admin-lista__item"
        :class="{ 'admin-lista__item--inativo': !impedimento.ativo }"
      >
        <div class="admin-lista__principal">
          <strong class="admin-lista__nome">{{ impedimento.enderecoBase }}</strong>
          <span class="admin-badge" :class="impedimento.ativo ? 'admin-badge--ok' : 'admin-badge--inativa'">
            {{ impedimento.ativo ? 'ativo' : 'inativo' }}
          </span>
        </div>
        <p class="admin-lista__detalhe">
          <strong>{{ impedimento.motivo }}</strong> · {{ formatarPeriodo(impedimento) }}
        </p>
        <p class="admin-lista__vazio">Local: {{ impedimento.localChave }}</p>
        <div class="admin-lista__acoes">
          <button type="button" class="botao botao--secundario" @click="editar(impedimento)">Editar</button>
          <button type="button" class="botao botao--secundario" @click="alternarAtivo(impedimento)">
            {{ impedimento.ativo ? 'Desativar' : 'Reativar' }}
          </button>
          <button
            type="button"
            class="botao botao--perigo-suave"
            :aria-label="`Excluir impedimento de ${impedimento.enderecoBase}`"
            @click="excluir(impedimento)"
          >
            Excluir
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>
