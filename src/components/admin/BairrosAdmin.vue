<script setup lang="ts">
import { useAdminBairros } from '@/composables/admin/useAdminBairros'

const {
  bairros,
  carregando,
  erro,
  mensagem,
  novoNome,
  novosApelidos,
  salvando,
  apelidoEmEdicao,
  bairroEmEdicao,
  criar,
  iniciarApelido,
  cancelarApelido,
  adicionarApelido,
  removerApelido,
} = useAdminBairros()
</script>

<template>
  <section class="admin-secao cartao" aria-labelledby="admin-bairros-titulo">
    <div class="admin-secao__cabecalho">
      <div>
        <h2 id="admin-bairros-titulo" class="admin-secao__titulo">Bairros</h2>
        <p class="admin-secao__dica">
          Catálogo usado na importação, nos filtros e no mapa. O nome não muda depois de
          criado (alimenta a chave e o vínculo com o GeoJSON); apelidos são grafias
          alternativas reconhecidas na importação e na edição de eventos.
        </p>
      </div>
    </div>

    <form class="admin-form" @submit.prevent="criar">
      <div class="admin-form__linha">
        <label class="admin-form__campo">
          <span class="admin-form__rotulo">Novo bairro</span>
          <input
            v-model="novoNome"
            class="admin-input"
            type="text"
            placeholder="FAROL"
            autocomplete="off"
            required
          />
        </label>
        <label class="admin-form__campo admin-form__campo--largo">
          <span class="admin-form__rotulo">Apelidos (separados por vírgula)</span>
          <input
            v-model="novosApelidos"
            class="admin-input"
            type="text"
            placeholder="FARO, FAROL DE MACEIO"
            autocomplete="off"
          />
        </label>
        <button type="submit" class="botao botao--primario" :disabled="salvando">
          Adicionar
        </button>
      </div>
    </form>

    <p v-if="mensagem.length > 0" class="admin-secao__mensagem" role="status">{{ mensagem }}</p>
    <p v-if="erro.length > 0" class="admin-secao__erro" role="alert">{{ erro }}</p>
    <p v-if="carregando" class="admin-secao__vazio" role="status">Carregando bairros…</p>

    <ul v-else class="admin-lista">
      <li v-for="bairro in bairros" :key="bairro.id" class="admin-lista__item">
        <div class="admin-lista__principal">
          <strong class="admin-lista__nome">{{ bairro.nome }}</strong>
          <span v-if="bairro.poligonoVinculado" class="admin-badge admin-badge--ok">no mapa</span>
          <span v-else class="admin-badge">sem polígono</span>
        </div>
        <div class="admin-chips">
          <span v-for="apelido in bairro.apelidos" :key="apelido" class="admin-chip">
            {{ apelido }}
            <button
              type="button"
              class="admin-chip__remover"
              :aria-label="`Remover apelido ${apelido}`"
              @click="removerApelido(bairro, apelido)"
            >
              ×
            </button>
          </span>
          <span v-if="bairro.apelidos.length === 0" class="admin-lista__vazio">sem apelidos</span>
          <button
            v-if="bairroEmEdicao !== bairro.id"
            type="button"
            class="admin-chip admin-chip--adicionar"
            @click="iniciarApelido(bairro.id)"
          >
            + apelido
          </button>
        </div>
        <form v-if="bairroEmEdicao === bairro.id" class="admin-form__linha admin-form__linha--compacta" @submit.prevent="adicionarApelido(bairro)">
          <input
            v-model="apelidoEmEdicao"
            class="admin-input admin-input--pequeno"
            type="text"
            placeholder="Novo apelido"
            autocomplete="off"
            autofocus
          />
          <button type="submit" class="botao botao--secundario">Adicionar</button>
          <button type="button" class="botao botao--perigo-suave" @click="cancelarApelido">
            Cancelar
          </button>
        </form>
      </li>
    </ul>
  </section>
</template>
