import { computed, type ComputedRef } from 'vue'
import { ROTULOS_COLUNA } from '@/utils/kanban'
import { ROTULOS_TIPO_CONFLITO } from '@/utils/kanban'
import type { CardKanban, ColunaKanban, RaiaVisao } from '@/types/kanban'
import { COLUNAS_KANBAN } from '@/types/kanban'

/**
 * Dados prontos da raia de conflito (RF-4.1): as quatro colunas na ordem do
 * desenho com seus cards, o rótulo/tipo do grupo e a marca "Resolvida".
 */

export interface ColunaVisao {
  readonly chave: ColunaKanban
  readonly rotulo: string
  readonly cards: readonly CardKanban[]
}

export interface RaiaConflitoProps {
  readonly visao: RaiaVisao
  readonly movendoId: string | null
  readonly arrastandoId: string | null
}

export interface RaiaConflitoApi {
  readonly colunas: ComputedRef<readonly ColunaVisao[]>
  readonly rotuloTipo: ComputedRef<string>
  readonly rotuloLocal: ComputedRef<string>
}

export function useRaiaConflito(props: RaiaConflitoProps): RaiaConflitoApi {
  const colunas = computed<readonly ColunaVisao[]>(() =>
    COLUNAS_KANBAN.map((chave) => ({
      chave,
      rotulo: ROTULOS_COLUNA[chave],
      cards: props.visao.colunas[chave],
    })),
  )

  const rotuloTipo = computed<string>(() => ROTULOS_TIPO_CONFLITO[props.visao.raia.grupo.tipo] ?? '')

  const rotuloLocal = computed<string>(() =>
    props.visao.raia.grupo.localExibivel.length > 0
      ? props.visao.raia.grupo.localExibivel
      : props.visao.raia.grupo.chaveLocal,
  )

  return { colunas, rotuloTipo, rotuloLocal }
}
