<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, type Ref, watch } from 'vue'
import { useSeletorDatas } from '@/composables/useSeletorDatas'
import { DIAS_SEMANA_PT } from '@/utils/formatacao'

interface Props {
  modelValue: string
  /** Error text for accessibility (aria-describedby). */
  erro?: string
  /** Placeholder when empty. */
  placeholder?: string
  /** ID to put on the trigger button (for focarPrimeiroErro). */
  idTrigger?: string
}

interface Emits {
  (e: 'update:modelValue', valor: string): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

// Create a computed that proxies to props.modelValue for two-way binding
const modelValueRef = computed({
  get: () => props.modelValue,
  set: (v: string) => emit('update:modelValue', v),
})

const triggerRef = ref<HTMLElement | null>(null)
const popoverRef = ref<HTMLElement | null>(null)

const {
  aberto,
  abrir,
  fechar,
  alternarAberto,
  modo,
  definirModo,
  mesAtual,
  mesAnterior,
  proximoMes,
  grade,
  blocos,
  resumo,
  clicarDia,
  removerBloco,
  limparTudo,
  aoTecla,
  registrarTrigger,
  reposicionar,
  posicao,
  dataInicioSelecao,
  dataFimPreview,
  definirPreviewFim,
  esperandoFimPeriodo,
} = useSeletorDatas(modelValueRef as unknown as Ref<string>)

watch(triggerRef, (el) => registrarTrigger(el), { immediate: true })

// Update modelValue changes from parent
watch(() => props.modelValue, () => {
  // Reset period selection when external changes occur
  if (!aberto.value) {
    dataInicioSelecao.value = null
    dataFimPreview.value = null
  }
})

// Position management
let resizeHandler: (() => void) | null = null
let scrollHandler: (() => void) | null = null

function configurarPosicionamento(): void {
  if (!aberto.value) return
  resizeHandler = reposicionar
  scrollHandler = reposicionar
  window.addEventListener('resize', resizeHandler)
  window.addEventListener('scroll', scrollHandler, true)
  document.addEventListener('pointerdown', aoClicarFora, true)
  nextTick(reposicionar)
}

function removerPosicionamento(): void {
  if (resizeHandler) window.removeEventListener('resize', resizeHandler)
  if (scrollHandler) window.removeEventListener('scroll', scrollHandler, true)
  document.removeEventListener('pointerdown', aoClicarFora, true)
  resizeHandler = null
  scrollHandler = null
}

function aoClicarFora(event: Event): void {
  if (!aberto.value) return
  const alvo = event.target as Node | null
  if (alvo === null) return
  if (triggerRef.value?.contains(alvo)) return
  if (popoverRef.value?.contains(alvo)) return
  fechar()
}

watch(aberto, (abertoAgora) => {
  if (abertoAgora) {
    configurarPosicionamento()
  } else {
    removerPosicionamento()
  }
})

onUnmounted(() => {
  removerPosicionamento()
})

function aoClicarCaixa(): void {
  if (!aberto.value) abrir()
}

function aoClicarDiaCelula(data: string, event: MouseEvent): void {
  event.stopPropagation()
  clicarDia(data)
  if (modo.value === 'PERIODO' && esperandoFimPeriodo.value) {
    // After second click, period is added; keep popover open for more
  }
}

function aoEntrarDia(data: string | null): void {
  if (data && esperandoFimPeriodo.value) {
    definirPreviewFim(data)
  }
}

function aoSairDia(): void {
  if (esperandoFimPeriodo.value) {
    definirPreviewFim(null)
  }
}

function aoTeclaGlobal(event: KeyboardEvent): void {
  if (aberto.value) aoTecla(event)
}
</script>

<template>
  <div
    ref="triggerRef"
    class="datas-campo"
    @click="aoClicarCaixa"
    @keydown.esc="fechar"
  >
    <div class="datas-campo__caixa" :class="{ 'datas-campo__caixa--erro': erro && erro.length > 0 }">
      <!-- Chips das datas selecionadas -->
      <ul v-if="blocos.length > 0" class="datas-campo__chips">
        <li
          v-for="(bloco, i) in blocos"
          :key="i"
          class="datas-campo__chip"
          :class="{ 'datas-campo__chip--periodo': bloco.tipo === 'PERIODO' }"
        >
          <span>{{ bloco.texto }}</span>
          <button
            type="button"
            class="datas-campo__chip-remover"
            :aria-label="`Remover ${bloco.texto}`"
            @click.stop="removerBloco(i)"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M3 3L9 9M9 3L3 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
            </svg>
          </button>
        </li>
      </ul>

      <!-- Placeholder quando vazio -->
      <span v-else class="datas-campo__placeholder">
        {{ placeholder ?? 'Selecione as datas…' }}
      </span>

      <!-- Botão de abrir calendário -->
      <button
        :id="idTrigger"
        type="button"
        class="datas-campo__abrir"
        :aria-haspopup="aberto ? 'dialog' : undefined"
        :aria-expanded="aberto"
        aria-label="Escolher datas no calendário"
        @click.stop="alternarAberto"
      >
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <rect x="2" y="4" width="14" height="12" rx="2" stroke="currentColor" stroke-width="1.5" />
          <path d="M2 7H16M6 4V7M12 4V7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
      </button>
    </div>

    <!-- Resumo e erro -->
    <p v-if="blocos.length > 0" class="datas-campo__resumo">{{ resumo }}</p>
    <p v-if="erro && erro.length > 0" :id="`erro-${idTrigger}`" class="datas-campo__erro" role="alert">{{ erro }}</p>

    <!-- Popover (Teleport para body) -->
    <Teleport to="body">
      <div
        v-if="aberto"
        ref="popoverRef"
        class="popover-datas"
        :style="posicao ? { top: posicao.top + 'px', left: posicao.left + 'px' } : {}"
        role="dialog"
        aria-label="Selecionar datas do evento"
        @keydown="aoTeclaGlobal"
        @mousedown.stop
        @mouseenter.stop
        @mouseleave.stop
      >
        <header class="popover-datas__cabecalho">
          <div class="popover-datas__modos">
            <button
              type="button"
              class="popover-datas__modo"
              :class="{ 'popover-datas__modo--ativo': modo === 'AVULSO' }"
              @click="definirModo('AVULSO')"
            >
              Data avulsa
            </button>
            <button
              type="button"
              class="popover-datas__modo"
              :class="{ 'popover-datas__modo--ativo': modo === 'PERIODO' }"
              @click="definirModo('PERIODO')"
            >
              Período contínuo
            </button>
          </div>
          <button type="button" class="popover-datas__fechar" aria-label="Fechar" @click="fechar">
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M5 5L13 13M13 5L5 13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
            </svg>
          </button>
        </header>

        <div class="popover-datas__corpo">
          <div class="popover-datas__navegacao">
            <button type="button" class="popover-datas__seta" aria-label="Mês anterior" @click="mesAnterior">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M10 4L6 8L10 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
            <span class="popover-datas__mes">{{ DIAS_SEMANA_PT[0] }} {{ mesAtual.mes }}/{{ mesAtual.ano }}</span>
            <button type="button" class="popover-datas__seta" aria-label="Próximo mês" @click="proximoMes">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M6 4L10 8L6 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>

          <div class="popover-datas__grade" role="grid" aria-label="Calendário">
            <div
              v-for="nome in DIAS_SEMANA_PT"
              :key="nome"
              class="popover-datas__cabecalho-dia"
              role="columnheader"
            >
              {{ nome }}
            </div>
            <button
              v-for="celula in grade"
              :key="celula.data ?? 'vazio-' + celula.dia"
              type="button"
              class="popover-datas__dia"
              :class="{
                'popover-datas__dia--vazio': celula.data === null,
                'popover-datas__dia--hoje': celula.hoje,
                'popover-datas__dia--selecionado': celula.selecionado,
                'popover-datas__dia--preview': celula.emPeriodoSelecao && !celula.selecionado,
              }"
              :disabled="celula.data === null"
              :aria-selected="celula.selecionado"
              :aria-label="celula.data ? `${celula.dia} de ${mesAtual.mes}/${mesAtual.ano}` : undefined"
              @click="celula.data && aoClicarDiaCelula(celula.data, $event)"
              @mouseenter="celula.data && aoEntrarDia(celula.data)"
              @mouseleave="aoSairDia"
            >
              {{ celula.dia ?? '' }}
            </button>
          </div>

          <div class="popover-datas__lista">
            <h4 class="popover-datas__lista-titulo">Datas selecionadas</h4>
            <ul class="popover-datas__chips">
              <li
                v-for="(bloco, i) in blocos"
                :key="i"
                class="popover-datas__chip"
                :class="{ 'popover-datas__chip--periodo': bloco.tipo === 'PERIODO' }"
              >
                <span>{{ bloco.texto }}</span>
                <button
                  type="button"
                  class="popover-datas__chip-remover"
                  :aria-label="`Remover ${bloco.texto}`"
                  @click="removerBloco(i)"
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path d="M3 3L9 9M9 3L3 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                  </svg>
                </button>
              </li>
            </ul>
            <p class="popover-datas__resumo">{{ resumo }}</p>
          </div>
        </div>

        <footer class="popover-datas__rodape">
          <button type="button" class="popover-datas__botao-secundario" @click="limparTudo">Limpar tudo</button>
          <button type="button" class="popover-datas__botao-primario" @click="fechar">Concluir</button>
        </footer>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.datas-campo {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
}

.datas-campo__caixa {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  min-height: 38px;
  border: 1px solid var(--cor-borda);
  border-radius: 8px;
  background: var(--cor-superficie);
  color: var(--cor-texto);
  font-size: 13px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}

.datas-campo__caixa:hover {
  border-color: #98a2b3;
}

.datas-campo__caixa:focus-within {
  border-color: var(--cor-primaria);
  outline: 2px solid rgb(11 92 173 / 0.18);
  outline-offset: 0;
}

.datas-campo__caixa--erro {
  border-color: var(--cor-erro);
  background: #fffbfa;
}

.datas-campo__chips {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  list-style: none;
  padding: 0;
  margin: 0;
  flex: 1;
  min-width: 0;
}

.datas-campo__chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px 2px 6px;
  border: 1px solid var(--cor-borda);
  border-radius: 100px;
  background: #f2f4f7;
  font-size: 11px;
  font-weight: 500;
  color: var(--cor-texto);
  line-height: 1;
}

.datas-campo__chip--periodo {
  background: #e6f0ff;
  border-color: #b3d4ff;
}

.datas-campo__chip-remover {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: #667085;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
  margin-left: 2px;
}

.datas-campo__chip-remover:hover {
  background: #e4e7ec;
  color: var(--cor-texto);
}

.datas-campo__chip-remover:focus-visible {
  outline: 2px solid var(--cor-primaria);
  outline-offset: 1px;
}

.datas-campo__placeholder {
  flex: 1;
  color: var(--cor-texto-suave);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.datas-campo__abrir {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--cor-primaria);
  cursor: pointer;
  transition: background 0.15s;
  flex-shrink: 0;
}

.datas-campo__abrir:hover {
  background: #f0f7ff;
}

.datas-campo__abrir:focus-visible {
  outline: 2px solid var(--cor-primaria);
  outline-offset: 2px;
}

.datas-campo__resumo {
  margin: 0;
  font-size: 11px;
  color: var(--cor-texto-suave);
}

.datas-campo__erro {
  margin: 0;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--cor-erro);
}

/* Popover */
.popover-datas {
  position: fixed;
  z-index: 1100; /* above modal (1000) */
  width: 340px;
  max-height: 90vh;
  overflow-y: auto;
  border: 1px solid var(--cor-borda);
  border-radius: 12px;
  background: var(--cor-superficie);
  box-shadow: 0 16px 48px rgb(0 0 0 / 0.18);
  font-family: inherit;
  font-size: 13px;
  color: var(--cor-texto);
}

.popover-datas__cabecalho {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid var(--cor-borda);
}

.popover-datas__modos {
  display: flex;
  gap: 6px;
}

.popover-datas__modo {
  padding: 6px 10px;
  border: 1px solid var(--cor-borda);
  border-radius: 6px;
  background: #f2f4f7;
  color: var(--cor-texto);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s;
}

.popover-datas__modo:hover {
  background: #e4e7ec;
}

.popover-datas__modo--ativo {
  background: var(--cor-primaria);
  border-color: var(--cor-primaria);
  color: #fff;
}

.popover-datas__fechar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--cor-texto-suave);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.popover-datas__fechar:hover {
  background: #f2f4f7;
  color: var(--cor-texto);
}

.popover-datas__corpo {
  padding: 14px;
}

.popover-datas__navegacao {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.popover-datas__seta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--cor-borda);
  border-radius: 6px;
  background: var(--cor-superficie);
  color: var(--cor-texto);
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.popover-datas__seta:hover {
  background: #f2f4f7;
  border-color: var(--cor-primaria);
}

.popover-datas__mes {
  font-weight: 600;
  color: var(--cor-texto);
}

.popover-datas__grade {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
  margin-bottom: 14px;
}

.popover-datas__cabecalho-dia {
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 600;
  color: var(--cor-texto-suave);
}

.popover-datas__dia {
  height: 36px;
  border: 1px solid var(--cor-borda);
  border-radius: 6px;
  background: var(--cor-superficie);
  color: var(--cor-texto);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.1s;
}

.popover-datas__dia--vazio {
  cursor: default;
  opacity: 0;
  border-color: transparent;
  background: transparent;
}

.popover-datas__dia:hover:not(:disabled):not(.popover-datas__dia--vazio) {
  border-color: var(--cor-primaria);
  background: #f0f7ff;
}

.popover-datas__dia--hoje {
  font-weight: 600;
}

.popover-datas__dia--selecionado {
  background: var(--cor-primaria);
  border-color: var(--cor-primaria);
  color: #fff;
  font-weight: 600;
}

.popover-datas__dia--preview {
  background: #e6f0ff;
  border-color: #b3d4ff;
}

.popover-datas__lista {
  border-top: 1px solid var(--cor-borda);
  padding-top: 12px;
}

.popover-datas__lista-titulo {
  margin: 0 0 8px;
  font-size: 11px;
  font-weight: 600;
  color: var(--cor-texto-suave);
  text-transform: uppercase;
}

.popover-datas__chips {
  list-style: none;
  padding: 2px;
  margin: 0 0 10px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 100px;
  overflow-y: auto;
}

.popover-datas__chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border: 1px solid var(--cor-borda);
  border-radius: 100px;
  background: #f2f4f7;
  font-size: 11px;
  color: var(--cor-texto);
}

.popover-datas__chip--periodo {
  background: #e6f0ff;
  border-color: #b3d4ff;
}

.popover-datas__chip-remover {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: none;
  border-radius: 50%;
  background: #e4e7ec;
  color: var(--cor-texto-suave);
  font-size: 12px;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.popover-datas__chip-remover:hover {
  background: var(--cor-borda);
  color: var(--cor-texto);
}

.popover-datas__resumo {
  margin: 0;
  font-size: 11px;
  color: var(--cor-texto-suave);
}

.popover-datas__rodape {
  display: flex;
  justify-content: space-between;
  padding: 12px 14px;
  border-top: 1px solid var(--cor-borda);
  gap: 8px;
}

.popover-datas__botao-secundario {
  flex: 1;
  padding: 8px 12px;
  border: 1px solid var(--cor-borda);
  border-radius: 8px;
  background: var(--cor-superficie);
  color: var(--cor-texto);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.popover-datas__botao-secundario:hover {
  background: #f2f4f7;
}

.popover-datas__botao-primario {
  flex: 1;
  padding: 8px 12px;
  border: none;
  border-radius: 8px;
  background: var(--cor-primaria);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s;
}

.popover-datas__botao-primario:hover {
  background: #0a4f94;
}
</style>