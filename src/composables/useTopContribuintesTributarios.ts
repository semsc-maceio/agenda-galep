import { computed, type ComputedRef } from 'vue'
import type { ContribuinteTributario, TipoTaxa } from '@/types/dashboard'
import { formatarMoeda, formatarNumero } from '@/utils/formatacao'
import { rotuloTipoTaxaCurto } from '@/utils/tributario'

export interface TopContribuintesTributariosProps {
  readonly itens: readonly ContribuinteTributario[]
  readonly titulo: string
  /** Contribuinte cuja tabela de eventos está aberta no dashboard. */
  readonly responsavelSelecionado?: string | null | undefined
}

export interface TopContribuintesTributariosEmits {
  (e: 'selecionar', responsavel: string): void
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
  readonly selecionado: boolean
}

export interface TopContribuintesTributariosApi {
  readonly linhas: ComputedRef<readonly LinhaContribuinte[]>
  selecionar(responsavel: string): void
}

export function useTopContribuintesTributarios(
  props: TopContribuintesTributariosProps,
  emit: TopContribuintesTributariosEmits,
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
      selecionado: props.responsavelSelecionado === item.responsavel,
    })),
  )

  function selecionar(responsavel: string): void {
    emit('selecionar', responsavel)
  }

  return { linhas, selecionar }
}
