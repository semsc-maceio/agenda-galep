<script setup lang="ts">
import { computed } from 'vue'
import { useLinhaRascunho } from '@/composables/useLinhaRascunho'
import type { LinhaRascunhoProps, LinhaRascunhoEmits } from '@/composables/useLinhaRascunho'
import { formatarDataBR, formatarHora } from '@/utils/formatacao'
import { deInstante } from '@/utils/datas'

const props = defineProps<LinhaRascunhoProps>()
const emit = defineEmits<LinhaRascunhoEmits>()

const {
  colspan, ativo, dados, celulas, statusCelula, classeDaCelula,
  novo, salvar, descartar, aoEditar, aoFocar, aoSair, aoTeclar,
} = useLinhaRascunho(props, emit)

// Unwrap para uso no template (Vue auto-unwrap computed refs em templates)
const visao = computed(() => dados.value)

const temConflito = computed(() => visao.value.conflitosDetalhados.length > 0)
const temParecido = computed(() => visao.value.locaisParecidosDetalhados.length > 0)
const temErroGeral = computed(() => visao.value.erroGeral.length > 0)
const temImpedimento = computed(() => visao.value.erroImpedimento.length > 0)
const temImpedimentosPrevistos = computed(() => visao.value.impedimentosPrevistos.length > 0)
const temImpedimentoOuPrevisto = computed(() => temImpedimento.value || temImpedimentosPrevistos.value)
const camposObrigatoriosPendentes = computed(() => {
  const erros = visao.value.erros
  return Object.keys(erros).length > 0
})

</script>

<template>
  <tr v-if="!ativo" class="tabela__rascunho">
    <td :colspan="colspan">
      <button type="button" class="rascunho" @click="novo">
        <span class="rascunho__mais" aria-hidden="true">+</span>
        <span class="rascunho__texto">
          <strong>Novo evento</strong>
          <small>Linha de rascunho · clique ou pressione Enter para editar na tabela</small>
        </span>
      </button>
    </td>
  </tr>

  <template v-else>
    <!-- Linha de edição (fundo listrado = identificador visual de rascunho) -->
    <tr class="tabela__rascunho tabela__rascunho--ativa" aria-label="Novo evento — linha em edição">
      <td
        v-if="selecionavel"
        class="tabela__celula tabela__celula--selecao tabela__rascunho-selecao"
        aria-hidden="true"
      />
      <td v-for="celula in celulas" :key="celula.chave" :class="classeDaCelula(celula)">
        <template v-if="celula.editor === 'NATUREZA'">
          <select
            :id="celula.id"
            class="rascunho__editor rascunho__editor--select"
            :class="{ 'rascunho__editor--erro': celula.erro.length > 0 }"
            :value="celula.valor"
            :aria-label="celula.rotulo"
            :aria-invalid="celula.erro.length > 0 ? 'true' : undefined"
            :aria-describedby="celula.erro.length > 0 ? celula.idErro : undefined"
            @change="aoEditar(celula.campo, $event)"
            @focus="aoFocar(celula.campo)"
            @blur="aoSair(celula.campo)"
            @keydown="aoTeclar(celula.campo, $event)"
          >
            <option value="">Natureza…</option>
            <option v-for="natureza in dados.naturezas" :key="natureza.id" :value="natureza.id">
              {{ natureza.nome }}
            </option>
          </select>
        </template>

        <template v-else-if="celula.campo === 'interdicaoVia'">
          <label class="rascunho__editor rascunho__editor--checkbox" title="Interdição de via">
            <input
              :id="celula.id"
              type="checkbox"
              class="rascunho__checkbox"
              :checked="celula.valor === 'true'"
              :aria-label="celula.rotulo"
              @change="aoEditar(celula.campo, $event)"
              @focus="aoFocar(celula.campo)"
              @blur="aoSair(celula.campo)"
              @keydown="aoTeclar(celula.campo, $event)"
            />
          </label>
        </template>

        <template v-else-if="celula.chave === 'nomeEvento'">
          <input
            :id="celula.id"
            class="rascunho__editor"
            :class="{ 'rascunho__editor--erro': celula.erro.length > 0 }"
            type="text"
            :value="celula.valor"
            :placeholder="celula.placeholder"
            :aria-label="celula.rotulo"
            :aria-invalid="celula.erro.length > 0 ? 'true' : undefined"
            :aria-describedby="celula.erro.length > 0 ? celula.idErro : undefined"
            autocomplete="off"
            @input="aoEditar(celula.campo, $event)"
            @focus="aoFocar(celula.campo)"
            @blur="aoSair(celula.campo)"
            @keydown="aoTeclar(celula.campo, $event)"
          />
          <select
            :id="statusCelula.id"
            class="rascunho__editor rascunho__editor--select rascunho__editor--status"
            :class="{ 'rascunho__editor--erro': statusCelula.erro.length > 0 }"
            :value="statusCelula.valor"
            aria-label="Status do evento"
            :aria-invalid="statusCelula.erro.length > 0 ? 'true' : undefined"
            :aria-describedby="statusCelula.erro.length > 0 ? statusCelula.idErro : undefined"
            @change="aoEditar('status', $event)"
            @focus="aoFocar('status')"
            @blur="aoSair('status')"
            @keydown="aoTeclar('status', $event)"
          >
            <option v-for="status in statusCelula.opcoes" :key="status" :value="status">
              {{ statusCelula.rotulos[status] }}
            </option>
          </select>
        </template>

        <template v-else>
          <input
            :id="celula.id"
            class="rascunho__editor"
            :class="{ 'rascunho__editor--erro': celula.erro.length > 0 }"
            :type="celula.tipo"
            :value="celula.valor"
            :placeholder="celula.placeholder"
            :inputmode="celula.editor === 'NUMERO' ? 'numeric' : undefined"
            :aria-label="celula.rotulo"
            :aria-invalid="celula.erro.length > 0 ? 'true' : undefined"
            :aria-describedby="celula.erro.length > 0 ? celula.idErro : undefined"
            autocomplete="off"
            @input="aoEditar(celula.campo, $event)"
            @focus="aoFocar(celula.campo)"
            @blur="aoSair(celula.campo)"
            @keydown="aoTeclar(celula.campo, $event)"
          />
        </template>

        <span v-if="celula.erro.length > 0" :id="celula.idErro" class="rascunho__erro">
          {{ celula.erro }}
        </span>
        <span
          v-if="celula.chave === 'nomeEvento' && statusCelula.erro.length > 0"
          :id="statusCelula.idErro"
          class="rascunho__erro"
        >
          {{ statusCelula.erro }}
        </span>
      </td>
    </tr>

    <!-- Painel inferior: fundo sólido limpo, sem listras -->
    <tr class="tabela__rascunho-acoes">
      <td :colspan="colspan">
        <div class="rascunho-acoes">
          <!-- Nível 1 — Metadados derivados (feedback imediato do que o sistema interpretou) -->
          <div class="rascunho-acoes__metadados">
            <span class="rascunho-acoes__chip">
              <svg class="rascunho-acoes__icone" viewBox="0 0 14 14" aria-hidden="true">
                <path d="M1 6c0-.55.45-1 1-1h2c.55 0 1 .45 1 1s-.45 1-1 1H2c-.55 0-1-.45-1-1Zm13 0c0-.55.45-1 1-1h2c.55 0 1 .45 1 1s-.45 1-1 1h-2c-.55 0-1-.45-1-1Z" />
              </svg>
              <span>
                <strong>Tipo de espaço:</strong> {{ visao.tipoEspaco }}
              </span>
            </span>
            <span v-if="visao.grandePorte" class="rascunho-acoes__chip rascunho-acoes__chip--porte">
              Grande porte
            </span>
            <span
              v-if="visao.ocorrencias.length > 0"
              class="rascunho-acoes__chip rascunho-acoes__chip--ocorrencias"
            >
              {{ visao.ocorrencias }}
            </span>
          </div>

          <div class="rascunho-acoes__divisor" />

          <!-- Nível 2 — Bloqueio crítico por impedimento (impede gravar) -->
          <div
            v-if="temImpedimento"
            class="rascunho-acoes__bloqueio-card"
            role="alert"
          >
            {{ visao.erroImpedimento }}
          </div>

          <!-- Card de ciência de conflito (aviso; permite salvar) -->
          <div
            v-else-if="temConflito || temParecido"
            class="rascunho-acoes__conflito-card"
            :class="{ 'rascunho-acoes__conflito-card--exato': temConflito }"
          >
            <div class="rascunho-acoes__conflito-header">
              <span
                class="rascunho-acoes__badge"
                :class="{
                  'rascunho-acoes__badge--exato': temConflito,
                  'rascunho-acoes__badge--parecido': temParecido && !temConflito,
                }"
              >
                {{ temConflito ? 'CONFLITO DE BAIRRO' : 'LOCAL PARECIDO' }}
              </span>
              <span class="rascunho-acoes__conflito-titulo">
                Sobreposição na agenda — o evento poderá ser salvo e enviado para triagem na seção de conflitos.
              </span>
            </div>

            <ul class="rascunho-acoes__lista-evento">
              <li
                v-for="(c, i) in temConflito ? visao.conflitosDetalhados : visao.locaisParecidosDetalhados"
                :key="i"
                class="rascunho-acoes__item-evento"
              >
                <span class="rascunho-acoes__processo">
                  Processo {{ c.numeroProcesso }}
                </span>
                <strong>{{ c.nomeEvento }}</strong>
                <span class="rascunho-acoes__detalhe">
                  <template v-if="c.endereco !== ''">Local: {{ c.endereco }} · </template>
                  {{ formatarDataBR(deInstante(c.inicio).data) }} {{ formatarHora(deInstante(c.inicio).minutos) }}–
                  {{ formatarDataBR(deInstante(c.fim).data) }} {{ formatarHora(deInstante(c.fim).minutos) }} ·
                  <span class="rascunho-acoes__solicitacao">
                    Solicitado em: {{ c.solicitacao }}
                  </span>
                  <span v-if="c.status === 'PENDENTE'" class="selo selo--pendente">
                    <span class="selo__icone" aria-hidden="true">◷</span> Pendente
                  </span>
                </span>
              </li>
            </ul>

            <p class="rascunho-acoes__orientacao">
              Eventos simultâneos exigem aviso aos organizadores ou realocação do pedido mais
              recente na seção de conflitos.
            </p>
          </div>

          <div
            v-else-if="temErroGeral"
            class="rascunho-acoes__erro-card"
            role="alert"
          >
            {{ visao.erroGeral }}
          </div>

          <!-- Nível 3 — Barra de validação e ações -->
          <div class="rascunho-acoes__rodape">
            <div
              v-if="camposObrigatoriosPendentes && !visao.valido"
              class="rascunho-acoes__alerta-campos"
              role="alert"
            >
              Faltam
              <strong>{{ Object.keys(visao.erros).length }}</strong>
              campo{{ Object.keys(visao.erros).length > 1 ? 's' : '' }}
              obrigatório{{ Object.keys(visao.erros).length > 1 ? 's' : '' }}
              para salvar.
            </div>

            <div class="rascunho-acoes__botoes">
              <button
                type="button"
                class="botao-descartar"
                :disabled="visao.salvando"
                @click="descartar"
              >
                Descartar
              </button>
              <button
                type="button"
                class="botao-confirmar"
                :class="{ 'botao-confirmar--conflito': temConflito || temParecido }"
                :disabled="
                  visao.salvando ||
                    camposObrigatoriosPendentes ||
                    temImpedimentoOuPrevisto
                "
                @click="salvar"
              >
                <span aria-hidden="true">✓</span>
                {{
                  visao.salvando
                    ? 'Salvando…'
                    : temImpedimentoOuPrevisto
                      ? 'SALVAMENTO BLOQUEADO'
                      : temConflito || temParecido
                        ? 'SALVAR COM CONFLITO'
                        : 'SALVAR EVENTO'
                }}
              </button>
            </div>
          </div>
        </div>
      </td>
    </tr>
  </template>
</template>
