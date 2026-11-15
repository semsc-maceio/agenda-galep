import { computed, type ComputedRef } from 'vue'
import { ROTULOS_STATUS } from '@/components/tabela/colunasEvento'
import type { StatusEvento } from '@/types/evento'

/**
 * Selo de status da linha (seção 8): rótulo, ícone e classe de cor por status.
 * A cor comunica o estado sem depender só do texto (acessibilidade).
 */

export interface StatusBadgeProps {
  readonly status: StatusEvento
}

export interface StatusBadgeApi {
  readonly rotulo: ComputedRef<string>
  readonly icone: ComputedRef<string>
  readonly classe: ComputedRef<string>
}

const ICONES: Readonly<Record<StatusEvento, string>> = {
  PENDENTE: '◷',
  AUTORIZADO: '✓',
  INDEFERIDO: '×',
  DESISTENTE: '–',
  IRREGULAR: '!',
}

export function useStatusBadge(props: StatusBadgeProps): StatusBadgeApi {
  const rotulo = computed<string>(() => ROTULOS_STATUS[props.status])
  const icone = computed<string>(() => ICONES[props.status])
  const classe = computed<string>(() => `selo selo--${props.status.toLowerCase()}`)
  return { rotulo, icone, classe }
}
