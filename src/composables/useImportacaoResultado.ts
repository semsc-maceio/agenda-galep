import { computed, ref, type ComputedRef, type Ref } from 'vue'
import type { ResultadoFluxo } from '@/composables/useImportacao'

export interface ImportacaoResultadoProps {
  readonly resultado: ResultadoFluxo | null
  readonly nomeArquivo: string
}

export interface ImportacaoResultadoApi {
  readonly temRejeitadas: ComputedRef<boolean>
  /** true depois que o arquivo foi gerado (aviso LGPD persistente). */
  readonly avisoBaixado: Ref<boolean>
  baixarRejeitadas(): void
}

export function useImportacaoResultado(
  props: ImportacaoResultadoProps,
  emit: (e: 'baixar-rejeitadas') => void,
): ImportacaoResultadoApi {
  const temRejeitadas = computed<boolean>(() => (props.resultado?.rejeitadas ?? 0) > 0)
  const avisoBaixado = ref<boolean>(false)

  function baixarRejeitadas(): void {
    emit('baixar-rejeitadas')
    avisoBaixado.value = true
  }

  return { temRejeitadas, avisoBaixado, baixarRejeitadas }
}
