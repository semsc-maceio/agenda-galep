import { computed, type ComputedRef } from 'vue'
import type { ResultadoFluxo } from '@/composables/useImportacao'

export interface ImportacaoResultadoProps {
  readonly resultado: ResultadoFluxo | null
  readonly nomeArquivo: string
}

export interface ImportacaoResultadoApi {
  readonly temRejeitadas: ComputedRef<boolean>
}

export function useImportacaoResultado(props: ImportacaoResultadoProps): ImportacaoResultadoApi {
  const temRejeitadas = computed<boolean>(() => (props.resultado?.rejeitadas ?? 0) > 0)
  return { temRejeitadas }
}
