import { computed, nextTick, onScopeDispose, ref, type Ref, type ComputedRef } from 'vue'
import type { DataISO } from '@/types/tempo'
import type { BlocoVisual, CelulaCalendario, ComposicaoDatas } from '@/utils/compositor-datas'
import {
  compor,
  alternarDiaAvulso,
  adicionarPeriodo,
  removerBloco as removerBlocoUtil,
  gradeDoMes,
  mesAtualMaceio,
  deslocarMes,
  hojeMaceio,
} from '@/utils/compositor-datas'

/** Selection mode: single day or continuous range. */
export type ModoSelecao = 'AVULSO' | 'PERIODO'

export interface UseSeletorDatasReturn {
  /** Whether the popover is open. */
  aberto: Ref<boolean>
  /** Open the popover. */
  abrir: () => void
  /** Close the popover. */
  fechar: () => void
  /** Toggle the popover. */
  alternarAberto: () => void
  /** Current selection mode. */
  modo: Ref<ModoSelecao>
  /** Set selection mode. */
  definirModo: (m: ModoSelecao) => void
  /** Current displayed month. */
  mesAtual: Ref<{ ano: number; mes: number }>
  /** Go to previous month. */
  mesAnterior: () => void
  /** Go to next month. */
  proximoMes: () => void
  /** Calendar grid cells for the current month. */
  grade: ComputedRef<readonly CelulaCalendario[]>
  /** Parsed visual blocks from the model value. */
  blocos: ComputedRef<readonly BlocoVisual[]>
  /** Human-readable summary. */
  resumo: ComputedRef<string>
  /** Total days across all blocks. */
  totalDias: ComputedRef<number>
  /** Parse errors from the model value. */
  erros: ComputedRef<readonly string[]>
  /** Handle a day click in the calendar. */
  clicarDia: (data: DataISO) => void
  /** Remove a block by its index in the visual array. */
  removerBloco: (indice: number) => void
  /** Clear all dates. */
  limparTudo: () => void
  /** Keyboard handler for the dialog (Escape closes). */
  aoTecla: (event: KeyboardEvent) => void
  /** Called when the trigger element is available for positioning. */
  registrarTrigger: (el: HTMLElement | null) => void
  /** Recompute popover position (call on resize/scroll). */
  reposicionar: () => void
  /** Current popover position style. */
  posicao: Ref<{ top: number; left: number } | null>
  /** Preview range: start of period selection (null if none). */
  dataInicioSelecao: Ref<DataISO | null>
  /** Set preview end day (for hover/second click) — managed by the component. */
  dataFimPreview: Ref<DataISO | null>
  /** Set preview end day. */
  definirPreviewFim: (data: DataISO | null) => void
  /** Whether a period selection has a start day waiting for end. */
  esperandoFimPeriodo: ComputedRef<boolean>
}

const POPOVER_LARGURA = 340
const POPOVER_GAP = 8

export function useSeletorDatas(modelValue: Ref<string>): UseSeletorDatasReturn {
  const aberto = ref(false)
  const modo = ref<ModoSelecao>('AVULSO')
  const mesAtual = ref(mesAtualMaceio())
  const dataInicioSelecao = ref<DataISO | null>(null)
  const dataFimPreview = ref<DataISO | null>(null)
  const triggerEl = ref<HTMLElement | null>(null)
  const posicao = ref<{ top: number; left: number } | null>(null)

  const composicao = computed<ComposicaoDatas>(() => compor(modelValue.value))

  const blocos = computed(() => composicao.value.blocos)
  const resumo = computed(() => composicao.value.resumo)
  const totalDias = computed(() => composicao.value.totalDias)
  const erros = computed(() => composicao.value.erros)

  const grade = computed<readonly CelulaCalendario[]>(() => {
    const base = gradeDoMes(mesAtual.value.ano, mesAtual.value.mes, blocos.value, hojeMaceio(), dataInicioSelecao.value)
    // Enhance with period preview (between dataInicioSelecao and dataFimPreview)
    if (dataInicioSelecao.value && dataFimPreview.value) {
      const inicio = dataInicioSelecao.value
      const fim = dataFimPreview.value
      const min = inicio < fim ? inicio : fim
      const max = inicio < fim ? fim : inicio
      return base.map((c) => {
        if (!c.data) return c
        const emPreview = c.data >= min && c.data <= max && !c.selecionado
        return emPreview ? { ...c, emPeriodoSelecao: true } : c
      })
    }
    return base
  })

  const esperandoFimPeriodo = computed(() => modo.value === 'PERIODO' && dataInicioSelecao.value !== null)

  function abrir(): void {
    if (aberto.value) return
    // Initialize month from first block or today
    const primeiro = blocos.value[0]
    if (primeiro) {
      const [ano, mes] = primeiro.inicio.split('-').map(Number)
      mesAtual.value = { ano: ano ?? mesAtual.value.ano, mes: mes ?? mesAtual.value.mes }
    }
    dataInicioSelecao.value = null
    dataFimPreview.value = null
    aberto.value = true
    // Position after DOM update
    nextTick(reposicionar)
  }

  function fechar(): void {
    if (!aberto.value) return
    aberto.value = false
    dataInicioSelecao.value = null
    dataFimPreview.value = null
    posicao.value = null
  }

  function alternarAberto(): void {
    if (aberto.value) fechar()
    else abrir()
  }

  function definirModo(m: ModoSelecao): void {
    if (modo.value === m) return
    modo.value = m
    dataInicioSelecao.value = null
    dataFimPreview.value = null
  }

  function mesAnterior(): void {
    mesAtual.value = deslocarMes(mesAtual.value.ano, mesAtual.value.mes, -1)
    dataFimPreview.value = null
    nextTick(reposicionar)
  }

  function proximoMes(): void {
    mesAtual.value = deslocarMes(mesAtual.value.ano, mesAtual.value.mes, 1)
    dataFimPreview.value = null
    nextTick(reposicionar)
  }

  function clicarDia(data: DataISO): void {
    if (modo.value === 'AVULSO') {
      const novos = alternarDiaAvulso(blocos.value, data)
      modelValue.value = blocosParaTexto(novos)
    } else {
      if (dataInicioSelecao.value === null) {
        dataInicioSelecao.value = data
        dataFimPreview.value = data
      } else {
        const novos = adicionarPeriodo(blocos.value, dataInicioSelecao.value, data)
        modelValue.value = blocosParaTexto(novos)
        dataInicioSelecao.value = null
        dataFimPreview.value = null
      }
    }
  }

  function removerBloco(indice: number): void {
    const novos = removerBlocoUtil(blocos.value, indice)
    modelValue.value = blocosParaTexto(novos)
    if (novos.length === 0) {
      dataInicioSelecao.value = null
    }
  }

  function limparTudo(): void {
    modelValue.value = ''
    dataInicioSelecao.value = null
    dataFimPreview.value = null
  }

  function aoTecla(event: KeyboardEvent): void {
    if (event.key === 'Escape') fechar()
  }

  function registrarTrigger(el: HTMLElement | null): void {
    triggerEl.value = el
    if (aberto.value && el) nextTick(reposicionar)
  }

  function reposicionar(): void {
    if (!aberto.value || !triggerEl.value) return
    const rect = triggerEl.value.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight

    // Default: below the trigger
    let top = rect.bottom + POPOVER_GAP
    let left = rect.left

    // Clamp horizontal
    if (left + POPOVER_LARGURA > vw - POPOVER_GAP) {
      left = vw - POPOVER_LARGURA - POPOVER_GAP
    }
    if (left < POPOVER_GAP) left = POPOVER_GAP

    // Clamp vertical: if doesn't fit below, place above
    const popoverHeight = 520 // approximate max-height
    if (top + popoverHeight > vh - POPOVER_GAP) {
      top = rect.top - popoverHeight - POPOVER_GAP
      if (top < POPOVER_GAP) top = POPOVER_GAP
    }

    posicao.value = { top, left }
  }

  function definirPreviewFim(data: DataISO | null): void {
    dataFimPreview.value = data
  }

  // Cleanup listeners on scope dispose
  onScopeDispose(() => {
    window.removeEventListener('resize', reposicionar)
    window.removeEventListener('scroll', reposicionar, true)
  })

  return {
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
    totalDias,
    erros,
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
  }
}

function blocosParaTexto(blocos: readonly BlocoVisual[]): string {
  return blocos.map((b) => b.texto).join(', ')
}