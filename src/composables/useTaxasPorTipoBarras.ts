import { computed, ref, type ComputedRef, type Ref } from 'vue'
import type { ComposicaoTaxa, TipoTaxa } from '@/types/dashboard'
import { formatarMoeda, formatarNumero } from '@/utils/formatacao'
import { rotuloTipoTaxa } from '@/utils/tributario'

export type MetricaTaxa = 'valor' | 'quantidade'

export interface TaxasPorTipoBarrasProps {
  readonly itens: readonly ComposicaoTaxa[]
  readonly titulo: string
}

export interface LinhaTaxaBarra {
  readonly tipo: TipoTaxa
  readonly rotulo: string
  readonly quantidade: number
  readonly quantidadeFormatada: string
  readonly valor: number
  readonly valorFormatado: string
  readonly percentual: number
  readonly percentualFormatado: string
  readonly largura: number
  readonly cor: string
}

export interface TaxasPorTipoBarrasApi {
  readonly metrica: Ref<MetricaTaxa>
  readonly linhas: ComputedRef<readonly LinhaTaxaBarra[]>
  readonly totalFormatado: ComputedRef<string>
  definirMetrica(metrica: MetricaTaxa): void
}

const CORES_POR_TIPO: Readonly<Record<TipoTaxa, string>> = {
  SOLO: '#0b5cad',
  ISS: '#7c5cd6',
  PUBLICIDADE: '#d48806',
}

function percentual(valor: number, total: number): number {
  if (total <= 0) return 0
  return (valor / total) * 100
}

function formatarPercentual(valor: number): string {
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}

export function useTaxasPorTipoBarras(props: TaxasPorTipoBarrasProps): TaxasPorTipoBarrasApi {
  const metrica = ref<MetricaTaxa>('valor')

  const totalValor = computed<number>(() =>
    props.itens.reduce((soma, item) => soma + item.valor, 0),
  )
  const totalQuantidade = computed<number>(() =>
    props.itens.reduce((soma, item) => soma + item.quantidade, 0),
  )

  const linhas = computed<readonly LinhaTaxaBarra[]>(() => {
    const porValor = metrica.value === 'valor'
    const total = porValor ? totalValor.value : totalQuantidade.value
    const metricas = props.itens.map((item) => (porValor ? item.valor : item.quantidade))
    const maximo = Math.max(0, ...metricas)
    return props.itens.map((item, index) => {
      const valorMetrica = metricas[index] ?? 0
      const share = percentual(valorMetrica, total)
      return {
        tipo: item.tipo,
        rotulo: rotuloTipoTaxa(item.tipo),
        quantidade: item.quantidade,
        quantidadeFormatada: formatarNumero(item.quantidade),
        valor: item.valor,
        valorFormatado: formatarMoeda(item.valor),
        percentual: share,
        percentualFormatado: formatarPercentual(share),
        largura: maximo > 0 ? (valorMetrica / maximo) * 100 : 0,
        cor: CORES_POR_TIPO[item.tipo],
      }
    })
  })

  const totalFormatado = computed<string>(() =>
    metrica.value === 'valor'
      ? formatarMoeda(totalValor.value)
      : `${formatarNumero(totalQuantidade.value)} ${totalQuantidade.value === 1 ? 'evento' : 'eventos'}`,
  )

  function definirMetrica(nova: MetricaTaxa): void {
    metrica.value = nova
  }

  return { metrica, linhas, totalFormatado, definirMetrica }
}
