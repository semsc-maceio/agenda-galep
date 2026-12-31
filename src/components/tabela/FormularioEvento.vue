<script setup lang="ts">
import { computed, ref } from 'vue'
import StatusBadge from '@/components/tabela/StatusBadge.vue'
import SeletorDatas from '@/components/tabela/SeletorDatas.vue'
import { useFormularioEvento } from '@/composables/useFormularioEvento'
import type { FormularioEventoProps, FormularioEventoEmits } from '@/composables/useFormularioEvento'

const props = defineProps<FormularioEventoProps>()
const emit = defineEmits<FormularioEventoEmits>()

const {
  campos, subtitulo, salvando, erroGeral, erroImpedimento, impedimentosPrevistos, avisos,
  conflitos, conflitosTexto, locaisParecidosTexto, mensagemConflito, erroConflito,
  precisaConfirmar,
  resumoErros, textoOcorrencias, textoMontagem, textoDesmontagemCompleto,
  validadeAlvara, eGrandePorte,
  statuses, rotulosStatus,
  erroDe, aoEditarCampo, aoSairCampo, definirDatasTexto, salvar, cancelar,
} = useFormularioEvento(props, emit)

const temImpedimentoOuPrevisto = computed(
  () => erroImpedimento.value.length > 0 || impedimentosPrevistos.value.length > 0,
)

const modoTextoDatas = ref(false)
</script>

<template>
  <form class="form-evento" novalidate @submit.prevent="salvar">
    <div class="form-evento__intro">
      <div>
        <p class="form-evento__subtitulo">{{ subtitulo }}</p>
      </div>
      <StatusBadge v-if="evento" :status="evento.status" />
    </div>

    <p v-if="erroGeral" class="form-evento__erro" role="alert">{{ erroGeral }}</p>
    <div
      v-if="erroImpedimento.length > 0"
      class="form-evento__bloqueio"
      role="alert"
    >
      {{ erroImpedimento }}
    </div>

    <fieldset class="form-evento__grupo">
      <legend>Identificação</legend>
      <div class="form-evento__grade">
        <label class="campo">
          <span class="campo__rotulo">Nº processo *</span>
          <input
            id="campo-numeroProcesso"
            :value="campos.numeroProcesso"
            type="text"
            placeholder="SEMSC 000/2026"
            autocomplete="off"
            data-foco-inicial
            :aria-invalid="erroDe('numeroProcesso') !== ''"
            :aria-describedby="erroDe('numeroProcesso') !== '' ? 'erro-numeroProcesso' : undefined"
            @input="aoEditarCampo('numeroProcesso', $event)"
            @blur="aoSairCampo('numeroProcesso')"
          />
          <small v-if="erroDe('numeroProcesso')" id="erro-numeroProcesso" class="campo__erro">
            {{ erroDe('numeroProcesso') }}
          </small>
        </label>

        <label class="campo">
          <span class="campo__rotulo">Solicitação *</span>
          <input
            id="campo-solicitacao"
            :value="campos.solicitacao"
            type="date"
            :aria-invalid="erroDe('solicitacao') !== ''"
            :aria-describedby="erroDe('solicitacao') !== '' ? 'erro-solicitacao' : undefined"
            @input="aoEditarCampo('solicitacao', $event)"
            @blur="aoSairCampo('solicitacao')"
          />
          <small v-if="erroDe('solicitacao')" id="erro-solicitacao" class="campo__erro">
            {{ erroDe('solicitacao') }}
          </small>
        </label>

        <label class="campo campo--largo">
          <span class="campo__rotulo">Nome do evento *</span>
          <input
            id="campo-nomeEvento"
            :value="campos.nomeEvento"
            type="text"
            placeholder="Ex.: FESTA DA CIDADE"
            autocomplete="off"
            :aria-invalid="erroDe('nomeEvento') !== ''"
            :aria-describedby="erroDe('nomeEvento') !== '' ? 'erro-nomeEvento' : undefined"
            @input="aoEditarCampo('nomeEvento', $event)"
            @blur="aoSairCampo('nomeEvento')"
          />
          <small v-if="erroDe('nomeEvento')" id="erro-nomeEvento" class="campo__erro">
            {{ erroDe('nomeEvento') }}
          </small>
        </label>

        <label class="campo">
          <span class="campo__rotulo">Responsável *</span>
          <input
            id="campo-responsavel"
            :value="campos.responsavel"
            type="text"
            autocomplete="off"
            :aria-invalid="erroDe('responsavel') !== ''"
            :aria-describedby="erroDe('responsavel') !== '' ? 'erro-responsavel' : undefined"
            @input="aoEditarCampo('responsavel', $event)"
            @blur="aoSairCampo('responsavel')"
          />
          <small v-if="erroDe('responsavel')" id="erro-responsavel" class="campo__erro">
            {{ erroDe('responsavel') }}
          </small>
        </label>

        <label class="campo">
          <span class="campo__rotulo">CPF/CNPJ *</span>
          <input
            id="campo-cpfCnpj"
            :value="campos.cpfCnpj"
            type="text"
            placeholder="000.000.000-00 ou 00.000.000/0000-00"
            autocomplete="off"
            :aria-invalid="erroDe('cpfCnpj') !== ''"
            :aria-describedby="erroDe('cpfCnpj') !== '' ? 'erro-cpfCnpj' : undefined"
            @input="aoEditarCampo('cpfCnpj', $event)"
            @blur="aoSairCampo('cpfCnpj')"
          />
          <small v-if="erroDe('cpfCnpj')" id="erro-cpfCnpj" class="campo__erro">
            {{ erroDe('cpfCnpj') }}
          </small>
        </label>
      </div>
    </fieldset>

    <fieldset class="form-evento__grupo">
      <legend>Local e classificação</legend>
      <div class="form-evento__grade">
        <label class="campo campo--largo">
          <span class="campo__rotulo">Endereço *</span>
          <input
            id="campo-endereco"
            :value="campos.endereco"
            type="text"
            placeholder="RUA DO COMÉRCIO, 100"
            autocomplete="off"
            :aria-invalid="erroDe('endereco') !== ''"
            :aria-describedby="erroDe('endereco') !== '' ? 'erro-endereco' : undefined"
            @input="aoEditarCampo('endereco', $event)"
            @blur="aoSairCampo('endereco')"
          />
          <small class="campo__dica">
            O início do endereço define o tipo de espaço (RUA, AVENIDA, PRAÇA, ESCOLA, ORLA).
            Em corridas, separe as ruas do trajeto por vírgula.
          </small>
          <small v-if="erroDe('endereco')" id="erro-endereco" class="campo__erro">
            {{ erroDe('endereco') }}
          </small>
        </label>

        <label class="campo campo--largo">
          <span class="campo__rotulo">Estrutura *</span>
          <input
            id="campo-estrutura"
            :value="campos.estrutura"
            type="text"
            placeholder="Ex.: palco, tendas, sonorização"
            autocomplete="off"
            :aria-invalid="erroDe('estrutura') !== ''"
            :aria-describedby="erroDe('estrutura') !== '' ? 'erro-estrutura' : undefined"
            @input="aoEditarCampo('estrutura', $event)"
            @blur="aoSairCampo('estrutura')"
          />
          <small class="campo__dica">Estrutura/espaço utilizado no evento, usado nos documentos.</small>
          <small v-if="erroDe('estrutura')" id="erro-estrutura" class="campo__erro">
            {{ erroDe('estrutura') }}
          </small>
        </label>

        <label class="campo">
          <span class="campo__rotulo">Bairro *</span>
          <input
            id="campo-bairroTexto"
            :value="campos.bairroTexto"
            type="text"
            list="lista-bairros"
            placeholder="CENTRO"
            autocomplete="off"
            :aria-invalid="erroDe('bairroTexto') !== ''"
            :aria-describedby="erroDe('bairroTexto') !== '' ? 'erro-bairroTexto' : undefined"
            @input="aoEditarCampo('bairroTexto', $event)"
            @blur="aoSairCampo('bairroTexto')"
          />
          <datalist id="lista-bairros">
            <option v-for="bairro in bairros" :key="bairro.id" :value="bairro.nome" />
          </datalist>
          <small class="campo__dica">
            Se o trajeto atravessar mais de um bairro, separe os nomes por vírgula.
          </small>
          <small v-if="erroDe('bairroTexto')" id="erro-bairroTexto" class="campo__erro">
            {{ erroDe('bairroTexto') }}
          </small>
        </label>

        <label class="campo">
          <span class="campo__rotulo">Natureza *</span>
          <select
            id="campo-naturezaId"
            :value="campos.naturezaId"
            :aria-invalid="erroDe('naturezaId') !== ''"
            :aria-describedby="erroDe('naturezaId') !== '' ? 'erro-naturezaId' : undefined"
            @change="aoEditarCampo('naturezaId', $event)"
            @blur="aoSairCampo('naturezaId')"
          >
            <option value="">Selecione…</option>
            <option v-for="natureza in naturezas" :key="natureza.id" :value="natureza.id">
              {{ natureza.nome }}
            </option>
          </select>
          <small v-if="erroDe('naturezaId')" id="erro-naturezaId" class="campo__erro">
            {{ erroDe('naturezaId') }}
          </small>
        </label>
      </div>
    </fieldset>

    <fieldset class="form-evento__grupo">
      <legend>Datas e horários</legend>
      <div class="form-evento__grade form-evento__grade--datas">
        <div class="campo campo--largo">
          <span id="rotulo-datasTexto" class="campo__rotulo">Datas *</span>
          <template v-if="!modoTextoDatas">
            <SeletorDatas
              :model-value="campos.datasTexto"
              :erro="erroDe('datasTexto')"
              :placeholder="'Selecione as datas…'"
              :id-trigger="'campo-datasTexto'"
              @update:model-value="definirDatasTexto"
            />
          </template>
          <template v-else>
            <input
              id="campo-datasTexto"
              :value="campos.datasTexto"
              type="text"
              placeholder="20/11/2026, 25/11/2026 A 27/11/2026"
              autocomplete="off"
              :aria-invalid="erroDe('datasTexto') !== ''"
              :aria-describedby="erroDe('datasTexto') !== '' ? 'erro-datasTexto' : undefined"
              @input="aoEditarCampo('datasTexto', $event)"
              @blur="aoSairCampo('datasTexto')"
            />
          </template>
          <div class="campo__acoes-datas">
            <small class="campo__dica">
              Datas isoladas separadas por vírgula; intervalos com "A" mantêm o local ocupado.
            </small>
            <button
              type="button"
              class="campo__alternar-modo"
              @click="modoTextoDatas = !modoTextoDatas"
            >
              {{ modoTextoDatas ? 'Usar seletor de calendário' : 'Editar como texto' }}
            </button>
          </div>
          <small v-if="erroDe('datasTexto')" id="erro-datasTexto" class="campo__erro">
            {{ erroDe('datasTexto') }}
          </small>
        </div>

        <label class="campo campo--horario">
          <span class="campo__rotulo">Horário *</span>
          <input
            id="campo-horarioTexto"
            :value="campos.horarioTexto"
            type="text"
            placeholder="HH:MM ÀS HH:MM"
            autocomplete="off"
            :aria-invalid="erroDe('horarioTexto') !== ''"
            :aria-describedby="erroDe('horarioTexto') !== '' ? 'erro-horarioTexto' : undefined"
            @input="aoEditarCampo('horarioTexto', $event)"
            @blur="aoSairCampo('horarioTexto')"
          />
          <small class="campo__dica">
            Horário único para o evento. Término antes do início indica o dia seguinte.
          </small>
          <small v-if="erroDe('horarioTexto')" id="erro-horarioTexto" class="campo__erro">
            {{ erroDe('horarioTexto') }}
          </small>
        </label>

        <label class="campo">
          <span class="campo__rotulo">Montagem</span>
          <input
            id="campo-montagemTexto"
            :value="campos.montagemTexto"
            type="text"
            placeholder="HH:MM ou DD/MM/AAAA"
            autocomplete="off"
            :aria-invalid="erroDe('montagemTexto') !== ''"
            :aria-describedby="erroDe('montagemTexto') !== '' ? 'erro-montagemTexto' : undefined"
            @input="aoEditarCampo('montagemTexto', $event)"
            @blur="aoSairCampo('montagemTexto')"
          />
          <small class="campo__dica">
            Aceita HH:MM, DD/MM/AAAA ou DD/MM/AAAA HH:MM. Sem hora, usa o início da primeira ocorrência.
          </small>
          <small v-if="erroDe('montagemTexto')" id="erro-montagemTexto" class="campo__erro">
            {{ erroDe('montagemTexto') }}
          </small>
        </label>

        <label class="campo">
          <span class="campo__rotulo">Desmontagem</span>
          <input
            id="campo-desmontagemTexto"
            :value="campos.desmontagemTexto"
            type="text"
            placeholder="HH:MM ou DD/MM/AAAA"
            autocomplete="off"
            :aria-invalid="erroDe('desmontagemTexto') !== ''"
            :aria-describedby="erroDe('desmontagemTexto') !== '' ? 'erro-desmontagemTexto' : undefined"
            @input="aoEditarCampo('desmontagemTexto', $event)"
            @blur="aoSairCampo('desmontagemTexto')"
          />
          <small class="campo__dica">
            Aceita HH:MM, DD/MM/AAAA ou DD/MM/AAAA HH:MM. Sem hora, usa o término da última ocorrência.
          </small>
          <small v-if="erroDe('desmontagemTexto')" id="erro-desmontagemTexto" class="campo__erro">
            {{ erroDe('desmontagemTexto') }}
          </small>
        </label>
      </div>
    </fieldset>

    <fieldset class="form-evento__grupo">
      <legend>Público e status</legend>
      <div class="form-evento__grade">
        <label class="campo">
          <span class="campo__rotulo">Público estimado</span>
          <input
            id="campo-publicoEstimado"
            :value="campos.publicoEstimado"
            type="text"
            inputmode="numeric"
            placeholder="1500"
            autocomplete="off"
            :aria-invalid="erroDe('publicoEstimado') !== ''"
            :aria-describedby="erroDe('publicoEstimado') !== '' ? 'erro-publicoEstimado' : undefined"
            @input="aoEditarCampo('publicoEstimado', $event)"
            @blur="aoSairCampo('publicoEstimado')"
          />
          <small v-if="eGrandePorte" class="campo__dica">
            A partir de 500 pessoas o evento é marcado como grande porte.
          </small>
          <small v-if="erroDe('publicoEstimado')" id="erro-publicoEstimado" class="campo__erro">
            {{ erroDe('publicoEstimado') }}
          </small>
        </label>

        <label class="campo">
          <span class="campo__rotulo">Status *</span>
          <select
            id="campo-status"
            :value="campos.status"
            @change="aoEditarCampo('status', $event)"
            @blur="aoSairCampo('status')"
          >
            <option v-for="status in statuses" :key="status" :value="status">
              {{ rotulosStatus[status] }}
            </option>
          </select>
          <small v-if="erroDe('status')" class="campo__erro">{{ erroDe('status') }}</small>
        </label>

        <!-- Marco 19: Interdição de via -->
        <label class="campo campo--checkbox">
          <input
            id="campo-interdicaoVia"
            type="checkbox"
            :checked="campos.interdicaoVia"
            @change="aoEditarCampo('interdicaoVia', $event)"
            @blur="aoSairCampo('interdicaoVia')"
          />
          <span class="campo__rotulo">Interdição de via</span>
          <small class="campo__dica">Marque se o evento interdita a via pública durante o período.</small>
        </label>
      </div>

      <label class="campo">
        <span class="campo__rotulo">Observações</span>
        <textarea
          id="campo-observacoes"
          :value="campos.observacoes"
          rows="3"
          placeholder="Informações complementares admitidas pela especificação"
          :aria-invalid="erroDe('observacoes') !== ''"
          :aria-describedby="erroDe('observacoes') !== '' ? 'erro-observacoes' : undefined"
          @input="aoEditarCampo('observacoes', $event)"
          @blur="aoSairCampo('observacoes')"
        />
        <small v-if="erroDe('observacoes')" id="erro-observacoes" class="campo__erro">
          {{ erroDe('observacoes') }}
        </small>
      </label>
    </fieldset>

    <section class="previa" aria-label="Prévia do evento">
      <h3 class="previa__titulo">Prévia</h3>
      <dl class="previa__lista">
        <div v-if="textoOcorrencias.length > 0">
          <dt>Ocorrências</dt>
          <dd>{{ textoOcorrencias }}</dd>
        </div>
        <div>
          <dt>Montagem</dt>
          <dd>{{ textoMontagem }}</dd>
        </div>
        <div>
          <dt>Desmontagem</dt>
          <dd>{{ textoDesmontagemCompleto }}</dd>
        </div>
        <div>
          <dt>Validade do alvará</dt>
          <dd>{{ validadeAlvara }}</dd>
        </div>
        <div v-if="eGrandePorte">
          <dt>Porte</dt>
          <dd>Grande porte (público ≥ 500)</dd>
        </div>
      </dl>
      <ul v-if="avisos.length > 0" class="previa__avisos">
        <li v-for="(aviso, i) in avisos" :key="i">{{ aviso }}</li>
      </ul>
    </section>

    <section
      class="conflitos"
      :class="{
        'conflitos--alerta': conflitos.length > 0,
        'conflitos--parecido': conflitos.length === 0 && locaisParecidosTexto.length > 0,
      }"
      aria-live="polite"
      aria-label="Conflitos de bairro"
    >
      <h3 class="conflitos__titulo">Conflitos de bairro</h3>
      <p v-if="mensagemConflito.length > 0" class="conflitos__mensagem">{{ mensagemConflito }}</p>
      <ul v-if="conflitosTexto.length > 0" class="conflitos__lista">
        <li v-for="(texto, i) in conflitosTexto" :key="i">{{ texto }}</li>
      </ul>
      <ul v-if="locaisParecidosTexto.length > 0" class="conflitos__lista conflitos__lista--parecido">
        <li v-for="(texto, i) in locaisParecidosTexto" :key="i">{{ texto }}</li>
      </ul>
      <p v-if="locaisParecidosTexto.length > 0" class="conflitos__dica">
        Se for o mesmo lugar, é possível gerenciar os eventos na seção de conflitos.
      </p>
      <p v-if="precisaConfirmar" class="conflitos__confirmar" role="alert">
        Este evento se sobrepõe a outro no mesmo bairro. Use "Salvar mesmo assim" se a
        sobreposição for intencional.
      </p>
      <p v-if="erroConflito.length > 0" class="conflitos__erro">{{ erroConflito }}</p>
    </section>

    <footer class="form-evento__acoes">
      <p v-if="resumoErros.length > 0" class="form-evento__resumo" role="alert">{{ resumoErros }}</p>
      <div class="form-evento__botoes">
        <button type="button" class="botao botao--secundario" @click="cancelar">Cancelar</button>
        <button type="submit" class="botao botao--primario" :disabled="salvando || temImpedimentoOuPrevisto">
          {{ salvando ? 'Salvando…' : precisaConfirmar ? 'Salvar mesmo assim' : temImpedimentoOuPrevisto ? 'SALVAMENTO BLOQUEADO' : 'Salvar evento' }}
        </button>
      </div>
    </footer>
  </form>
</template>
