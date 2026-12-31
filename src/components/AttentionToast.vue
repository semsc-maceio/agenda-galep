<script setup lang="ts">
import { computed } from 'vue'
import { useAlertaAtencao } from '@/composables/useAlertaAtencao'

const {
  visivel,
  resumo,
  nivel,
  fechar,
  pausarAutoFechamento,
  retomarAutoFechamento,
  verConflitos,
  verProximos,
} = useAlertaAtencao()

const textoConflitos = computed<string>(() => {
  const conflitos = resumo.value?.conflitos
  if (conflitos === undefined) return ''
  const partes: string[] = []
  if (conflitos.critico > 0) {
    partes.push(`${conflitos.critico} ${conflitos.critico === 1 ? 'crítico' : 'críticos'}`)
  }
  if (conflitos.atencao > 0) partes.push(`${conflitos.atencao} atenção`)
  if (conflitos.cotacao > 0) {
    partes.push(
      `${conflitos.cotacao} ${conflitos.cotacao === 1 ? 'cotação múltipla' : 'cotações múltiplas'}`,
    )
  }
  return partes.join(', ')
})

const principalProximos = computed<{ numero: number; texto: string }>(() => {
  const r = resumo.value
  if (r === null) return { numero: 0, texto: '' }
  const pendentes = r.pendentes7Dias
  const autorizados = r.conflitos7Autorizados
  const total = r.eventosAtencao7Dias
  if (pendentes > 0 && autorizados === 0) {
    return {
      numero: total,
      texto: total === 1 ? 'evento pendente nos próximos 7 dias' : 'eventos pendentes nos próximos 7 dias',
    }
  }
  if (pendentes === 0) {
    return {
      numero: total,
      texto:
        total === 1
          ? 'evento em conflito ocorre nos próximos 7 dias'
          : 'eventos em conflito ocorrem nos próximos 7 dias',
    }
  }
  return {
    numero: total,
    texto: total === 1 ? 'evento exige atenção nos próximos 7 dias' : 'eventos exigem atenção nos próximos 7 dias',
  }
})

const detalheProximos = computed<string>(() => {
  const r = resumo.value
  if (r === null) return ''
  const partes: string[] = []
  if (r.pendentes7Dias > 0 && r.conflitos7Pendentes > 0) {
    partes.push(`${r.conflitos7Pendentes} também em conflito`)
  }
  if (r.conflitos7Autorizados > 0) {
    partes.push(
      `${r.conflitos7Autorizados} ${r.conflitos7Autorizados === 1 ? 'autorizado em conflito' : 'autorizados em conflito'}`,
    )
  }
  return partes.join(' · ')
})
</script>

<template>
  <Transition name="alerta-atencao">
    <aside
      v-if="visivel && resumo !== null"
      class="alerta-atencao"
      :class="nivel === 'critico' ? 'alerta-atencao--critico' : 'alerta-atencao--atencao'"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      @mouseenter="pausarAutoFechamento"
      @mouseleave="retomarAutoFechamento"
      @focusin="pausarAutoFechamento"
      @focusout="retomarAutoFechamento"
    >
      <header class="alerta-atencao__cabecalho">
        <span class="alerta-atencao__icone" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </span>
        <div class="alerta-atencao__titulos">
          <strong class="alerta-atencao__titulo">Atenção</strong>
          <span class="alerta-atencao__subtitulo">
            {{ nivel === 'critico' ? 'Há conflito crítico ativo' : 'Há pendências que exigem atenção' }}
          </span>
        </div>
        <button
          type="button"
          class="alerta-atencao__fechar"
          aria-label="Fechar alerta de atenção"
          @click="fechar"
        >
          ×
        </button>
      </header>

      <div class="alerta-atencao__corpo">
        <div v-if="resumo.conflitos.total > 0" class="alerta-atencao__bloco">
          <p class="alerta-atencao__linha">
            <strong>{{ resumo.conflitos.total }}</strong>
            {{ resumo.conflitos.total === 1 ? 'conflito ativo' : 'conflitos ativos' }} — {{ textoConflitos }}
          </p>
          <div class="alerta-atencao__badges">
            <span class="kanban__contador kanban__contador--critico">
              Crítico: {{ resumo.conflitos.critico }}
            </span>
            <span class="kanban__contador kanban__contador--atencao">
              Atenção: {{ resumo.conflitos.atencao }}
            </span>
            <span class="kanban__contador kanban__contador--cotacao">
              Cotação múltipla: {{ resumo.conflitos.cotacao }}
            </span>
          </div>
          <div class="alerta-atencao__acoes">
            <button
              type="button"
              class="alerta-atencao__acao alerta-atencao__acao--primaria"
              @click="verConflitos"
            >
              Ver conflitos
            </button>
          </div>
        </div>

        <div v-if="resumo.eventosAtencao7Dias > 0" class="alerta-atencao__bloco">
          <p class="alerta-atencao__linha">
            <strong>{{ principalProximos.numero }}</strong> {{ principalProximos.texto }}
          </p>
          <p v-if="detalheProximos.length > 0" class="alerta-atencao__detalhe">
            {{ detalheProximos }}
          </p>
          <div class="alerta-atencao__acoes">
            <button type="button" class="alerta-atencao__acao" @click="verProximos">
              Ver próximos
            </button>
          </div>
        </div>
      </div>
    </aside>
  </Transition>
</template>
