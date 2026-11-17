<script setup lang="ts">
import StatusBadge from '@/components/tabela/StatusBadge.vue'
import { useDetalheEvento } from '@/composables/useDetalheEvento'
import type { DetalheEventoProps, DetalheEventoEmits } from '@/composables/useDetalheEvento'

const props = defineProps<DetalheEventoProps>()
const emit = defineEmits<DetalheEventoEmits>()

const {
  secoes, ocorrencias, historico, historicoCarregando,
  conflito, rotuloConflito, classeConflito, abrirConflito,
  confirmandoExclusao, excluindo, erro,
  pedirExclusao, cancelarExclusao, confirmarExclusao, editar, fechar,
} = useDetalheEvento(props, emit)
</script>

<template>
  <div class="detalhe">
    <header class="detalhe__cabecalho">
      <div>
        <h3 class="detalhe__nome">{{ evento.nomeEvento }}</h3>
        <p class="detalhe__processo">{{ evento.numeroProcesso }}</p>
      </div>
      <div class="detalhe__selos">
        <StatusBadge :status="evento.status" />
        <button
          v-if="conflito !== null"
          type="button"
          :class="classeConflito"
          title="Abrir no kanban de conflitos, filtrado neste grupo"
          @click="abrirConflito"
        >
          <span aria-hidden="true">⚠</span> Conflito: {{ rotuloConflito }}
        </button>
      </div>
    </header>

    <section v-for="secao in secoes" :key="secao.titulo" class="detalhe__secao">
      <h4 class="detalhe__titulo">{{ secao.titulo }}</h4>
      <dl class="detalhe__lista">
        <div v-for="item in secao.itens" :key="item.rotulo" class="detalhe__item">
          <dt>{{ item.rotulo }}</dt>
          <dd>{{ item.valor }}</dd>
        </div>
      </dl>
    </section>

    <section v-if="ocorrencias.length > 0" class="detalhe__secao">
      <h4 class="detalhe__titulo">Blocos de datas</h4>
      <ul class="detalhe__blocos">
        <li v-for="(texto, i) in ocorrencias" :key="i">{{ texto }}</li>
      </ul>
    </section>

    <section class="detalhe__secao">
      <h4 class="detalhe__titulo">Histórico de status</h4>
      <p v-if="historicoCarregando && historico.length === 0" class="detalhe__historico-vazio">
        Carregando histórico…
      </p>
      <p v-else-if="historico.length === 0" class="detalhe__historico-vazio">
        Nenhuma mudança de status registrada.
      </p>
      <ul v-else class="detalhe__historico">
        <li v-for="(registro, i) in historico" :key="i" class="detalhe__historico-item">
          <span class="detalhe__historico-quando">{{ registro.quando }}</span>
          <span class="detalhe__historico-mudanca">{{ registro.mudanca }}</span>
          <span class="detalhe__historico-por">por {{ registro.por }}</span>
          <span v-if="registro.observacao !== null" class="detalhe__historico-observacao">
            “{{ registro.observacao }}”
          </span>
        </li>
      </ul>
    </section>

    <p v-if="erro.length > 0" class="detalhe__erro" role="alert">{{ erro }}</p>

    <div v-if="confirmandoExclusao" class="detalhe__confirmacao" role="alertdialog" aria-label="Confirmar exclusão">
      <p>
        Excluir <strong>{{ evento.numeroProcesso }}</strong>? O evento sai das visões, mas o
        registro permanece no banco para auditoria.
      </p>
      <div class="detalhe__confirmacao-acoes">
        <button type="button" class="botao botao--secundario" @click="cancelarExclusao">
          Cancelar
        </button>
        <button
          type="button"
          class="botao botao--perigo"
          :disabled="excluindo"
          @click="confirmarExclusao"
        >
          {{ excluindo ? 'Excluindo…' : 'Confirmar exclusão' }}
        </button>
      </div>
    </div>

    <footer class="detalhe__acoes">
      <button type="button" class="botao botao--secundario" @click="fechar">Fechar</button>
      <div class="detalhe__acoes-principais">
        <button
          v-if="eAdmin"
          type="button"
          class="botao botao--perigo-suave"
          @click="pedirExclusao"
        >
          Excluir
        </button>
        <button type="button" class="botao botao--primario" @click="editar">Editar evento</button>
      </div>
    </footer>
  </div>
</template>
