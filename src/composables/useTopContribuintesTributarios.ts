import { computed, type ComputedRef } from 'vue'
import type { ContribuinteTributario, TipoTaxa } from '@/types/dashboard'
import { formatarMoeda, formatarNumero } from '@/utils/formatacao'
import { rotuloTipoTaxaCurto } from '@/utils/tributario'

export interface TopContribuintesTributariosProps {
  readonly itens: readonly ContribuinteTributario[]
  readonly titulo: string
}

export interface ChipTaxaContribuinte {
  readonly tipo: TipoTaxa
  readonly rotulo: string
}

export interface LinhaContribuinte {
  readonly responsavel: string
  readonly eventos: number
  readonly eventosFormatado: string
  readonly taxas: readonly ChipTaxaContribuinte[]
  readonly valor: number | null
  readonly valorFormatado: string | null
}

export interface TopContribuintesTributariosApi {
  readonly linhas: ComputedRef<readonly LinhaContribuinte[]>
}

export function useTopContribuintesTributarios(
  props: TopContribuintesTributariosProps,
): TopContribuintesTributariosApi {
  const linhas = computed<readonly LinhaContribuinte[]>(() =>
    props.itens.map((item) => ({
      responsavel: item.responsavel,
      eventos: item.eventos,
      eventosFormatado: formatarNumero(item.eventos),
      taxas: item.taxas.map((tipo) => ({
        tipo,
        rotulo: rotuloTipoTaxaCurto(tipo),
      })),
      valor: item.valor,
      valorFormatado: item.valor === null ? null : formatarMoeda(item.valor),
    })),
  )

  return { linhas }
}
