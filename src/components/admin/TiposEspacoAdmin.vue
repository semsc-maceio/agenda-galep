<script setup lang="ts">
import { useAdminTiposEspaco } from '@/composables/admin/useAdminTiposEspaco'

const {
  tipos,
  carregando,
  erro,
  mensagem,
  salvandoId,
  novoPrefixo,
  nomesEditados,
  prefixosOutros,
  carregandoRelatorio,
  erroRelatorio,
  carregarRelatorio,
  salvar,
  adicionarPalavraChave,
  removerPalavraChave,
  renomear,
} = useAdminTiposEspaco()
</script>

<template>
  <div class="admin-pilha">
    <section class="admin-secao cartao" aria-labelledby="admin-tipos-titulo">
      <div class="admin-secao__cabecalho">
        <div>
          <h2 id="admin-tipos-titulo" class="admin-secao__titulo">Tipos de espaço</h2>
          <p class="admin-secao__dica">
            Palavras-chave reconhecidas no início do endereço. Ao salvar, os eventos
            existentes são reclassificados pelo banco (seção 6.3) — sem nova publicação.
          </p>
        </div>
      </div>

      <p v-if="mensagem.length > 0" class="admin-secao__mensagem" role="status">{{ mensagem }}</p>
      <p v-if="erro.length > 0" class="admin-secao__erro" role="alert">{{ erro }}</p>
      <p v-if="carregando" class="admin-secao__vazio" role="status">Carregando catálogo…</p>

      <ul v-else class="admin-lista">
        <li v-for="tipo in tipos" :key="tipo.id" class="admin-lista__item">
          <div class="admin-lista__principal admin-form__linha admin-form__linha--compacta">
            <input
              :value="nomesEditados[tipo.id] ?? tipo.nome"
              class="admin-input admin-input--pequeno admin-input--nome"
              type="text"
              autocomplete="off"
              :aria-label="`Nome do tipo de espaço ${tipo.nome}`"
              @input="renomear(tipo, $event)"
            />
            <button
              v-if="(nomesEditados[tipo.id] ?? tipo.nome) !== tipo.nome"
              type="button"
              class="botao botao--secundario"
              :disabled="salvandoId === tipo.id"
              @click="salvar(tipo, tipo.palavrasChave)"
            >
              Salvar nome
            </button>
          </div>
          <div class="admin-chips">
            <span v-for="palavra in tipo.palavrasChave" :key="palavra" class="admin-chip">
              {{ palavra }}
              <button
                type="button"
                class="admin-chip__remover"
                :aria-label="`Remover palavra-chave ${palavra}`"
                @click="removerPalavraChave(tipo, palavra)"
              >
                ×
              </button>
            </span>
            <form class="admin-form__linha admin-form__linha--compacta" @submit.prevent="adicionarPalavraChave(tipo)">
              <input
                v-model="novoPrefixo[tipo.id]"
                class="admin-input admin-input--pequeno"
                type="text"
                placeholder="Nova palavra (ex.: PCA)"
                autocomplete="off"
                :disabled="salvandoId === tipo.id"
              />
              <button type="submit" class="botao botao--secundario" :disabled="salvandoId === tipo.id">
                {{ salvandoId === tipo.id ? 'Salvando…' : 'Adicionar' }}
              </button>
            </form>
          </div>
        </li>
      </ul>
    </section>

    <section class="admin-secao cartao" aria-labelledby="admin-outros-titulo">
      <div class="admin-secao__cabecalho">
        <div>
          <h2 id="admin-outros-titulo" class="admin-secao__titulo">Prefixos classificados como OUTROS</h2>
          <p class="admin-secao__dica">
            Começos de endereço mais frequentes sem tipo de espaço reconhecido — candidatos
            a entrar no catálogo acima.
          </p>
        </div>
        <button type="button" class="botao botao--secundario" :disabled="carregandoRelatorio" @click="carregarRelatorio()">
          Atualizar
        </button>
      </div>
      <p v-if="erroRelatorio.length > 0" class="admin-secao__erro" role="alert">{{ erroRelatorio }}</p>
      <p v-else-if="carregandoRelatorio" class="admin-secao__vazio" role="status">Carregando relatório…</p>
      <p v-else-if="prefixosOutros.length === 0" class="admin-secao__vazio">
        Nenhum endereço classificado como OUTROS. O catálogo está cobrindo tudo.
      </p>
      <div v-else class="admin-tabela-wrap">
        <table class="tabela admin-tabela">
          <thead>
            <tr>
              <th class="tabela__celula" scope="col">Prefixo</th>
              <th class="tabela__celula" scope="col">Eventos</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="linha in prefixosOutros" :key="linha.prefixo">
              <td class="tabela__celula">{{ linha.prefixo }}</td>
              <td class="tabela__celula">{{ linha.quantidade }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
