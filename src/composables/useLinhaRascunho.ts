import { computed, type ComputedRef } from 'vue'

/** Linha de rascunho no fim da tabela (RF-2.3): porta de entrada do formulário. */

export interface LinhaRascunhoProps {
  readonly colunas: number
}

export interface LinhaRascunhoEmits {
  (e: 'novo'): void
}

export interface LinhaRascunhoApi {
  readonly colspan: ComputedRef<number>
  novo(): void
}

export function useLinhaRascunho(
  props: LinhaRascunhoProps,
  emit: LinhaRascunhoEmits,
): LinhaRascunhoApi {
  const colspan = computed<number>(() => Math.max(1, props.colunas))

  function novo(): void {
    emit('novo')
  }

  return { colspan, novo }
}
