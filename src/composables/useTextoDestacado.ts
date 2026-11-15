import { computed, type ComputedRef } from 'vue'
import { destacar } from '@/utils/tabela'
import type { SegmentoTexto } from '@/utils/tabela'

/** Props e lógica de apresentação do TextoDestacado (8.3). */
export interface TextoDestacadoProps {
  readonly texto: string
  readonly termos: readonly string[]
}

export interface TextoDestacadoApi {
  readonly segmentos: ComputedRef<readonly SegmentoTexto[]>
}

export function useTextoDestacado(props: TextoDestacadoProps): TextoDestacadoApi {
  const segmentos = computed<readonly SegmentoTexto[]>(() =>
    destacar(props.texto, props.termos),
  )
  return { segmentos }
}
