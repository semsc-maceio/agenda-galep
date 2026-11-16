import { computed, onBeforeUnmount, onMounted, ref, type ComputedRef } from 'vue'

/**
 * Comportamento do modal (Marco 3): foco preso dentro do diálogo, Esc fecha,
 * clique no fundo fecha, rolagem do corpo travada e foco devolvido ao elemento
 * que abriu ao fechar. O conteúdo é sempre um slot do componente burro.
 */

export interface ModalProps {
  readonly titulo: string
  /** Largura máxima do diálogo (ex.: '760px'). */
  readonly largura: string
  /** Profundidade do empilhamento (1 = base; 2 = sobre um modal aberto). */
  readonly nivel?: number | undefined
}

export interface ModalEmits {
  (e: 'fechar'): void
}

export interface ModalApi {
  readonly estilo: ComputedRef<{ maxWidth: string; zIndex: number }>
  /** `:ref` do diálogo (o elemento é guardado internamente). */
  aoMontar(elemento: unknown): void
  fechar(): void
  aoTecla(evento: KeyboardEvent): void
  aoClicarFundo(evento: MouseEvent): void
}

const FOCAVEIS =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function useModal(props: ModalProps, emit: ModalEmits): ModalApi {
  const dialogo = ref<HTMLElement | null>(null)
  const estilo = computed<{ maxWidth: string; zIndex: number }>(() => ({
    maxWidth: props.largura,
    zIndex: 100 + (props.nivel ?? 1) * 10,
  }))
  let focoAnterior: HTMLElement | null = null
  let rolagemAnterior = ''

  function aoMontar(elemento: unknown): void {
    dialogo.value = elemento instanceof HTMLElement ? elemento : null
  }

  function focaveis(): readonly HTMLElement[] {
    const raiz = dialogo.value
    if (raiz === null) return []
    return [...raiz.querySelectorAll<HTMLElement>(FOCAVEIS)]
  }

  function fechar(): void {
    emit('fechar')
  }

  function aoTecla(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      evento.stopPropagation()
      evento.preventDefault()
      fechar()
      return
    }
    if (evento.key !== 'Tab') return
    const lista = focaveis()
    if (lista.length === 0) {
      evento.preventDefault()
      return
    }
    const primeiro = lista[0]
    const ultimo = lista[lista.length - 1]
    if (primeiro === undefined || ultimo === undefined) return
    const ativo = document.activeElement
    if (evento.shiftKey && ativo === primeiro) {
      evento.preventDefault()
      ultimo.focus()
    } else if (!evento.shiftKey && ativo === ultimo) {
      evento.preventDefault()
      primeiro.focus()
    }
  }

  function aoClicarFundo(evento: MouseEvent): void {
    if (evento.target === evento.currentTarget) fechar()
  }

  onMounted(() => {
    focoAnterior = document.activeElement instanceof HTMLElement ? document.activeElement : null
    rolagemAnterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const alvo = dialogo.value?.querySelector<HTMLElement>('[data-foco-inicial]') ?? focaveis()[0]
    ;(alvo ?? dialogo.value)?.focus()
  })

  onBeforeUnmount(() => {
    document.body.style.overflow = rolagemAnterior
    focoAnterior?.focus()
  })

  return { estilo, aoMontar, fechar, aoTecla, aoClicarFundo }
}
