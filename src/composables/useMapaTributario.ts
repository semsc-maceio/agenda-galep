import { computed, nextTick, ref, watch, type ComputedRef, type Ref } from 'vue'
import type { MapaCoropleticoInstance } from '@/components/dashboard/MapaCoropletico.vue'
import type { BairroMapa, BairroTributarioMapa } from '@/types/dashboard'
import { faixasRelativas, faixasRelativasMoeda, type FaixaEscala } from '@/utils/escalaMapa'
import { formatarMoeda, formatarNumero } from '@/utils/formatacao'
import { useMaximizado } from './useMaximizado'

export type MetricaMapaTributario = 'valor' | 'quantidade'

export interface MapaTributarioProps {
  readonly tituloPeriodo: string
  readonly bairros: readonly BairroTributarioMapa[]
  readonly selecionados: readonly string[]
  readonly semBairro: number
  readonly apenasInterdicao: boolean
  readonly interdicoesPorBairro: Readonly<Record<string, number>>
  readonly locaisInterditados: readonly string[]
}

export interface MapaTributarioEmits {
  (e: 'alternar-bairro', chave: string): void
}

export interface TooltipMetricaTributaria {
  readonly quantidade: number
  readonly valor: number
}

export interface RankingBairroItem {
  readonly chave: string
  readonly nome: string
  readonly valor: number
  readonly valorFormatado: string
  readonly percentual: number
  readonly percentualFormatado: string
  readonly quantidade: number
  readonly quantidadeFormatada: string
  readonly selecionado: boolean
  readonly largura: number
}

export interface MapaTributarioApi {
  readonly metrica: Ref<MetricaMapaTributario>
  readonly contagens: ComputedRef<Readonly<Record<string, number>>>
  readonly nomes: ComputedRef<Readonly<Record<string, string>>>
  readonly maximo: ComputedRef<number>
  readonly faixas: ComputedRef<readonly FaixaEscala[]>
  readonly tooltipMetrica: ComputedRef<Readonly<Record<string, TooltipMetricaTributaria>>>
  readonly legendaTitulo: ComputedRef<string>
  readonly legendaNota: ComputedRef<string>
  readonly ranking: ComputedRef<readonly RankingBairroItem[]>
  readonly rankingTitulo: ComputedRef<string>
  readonly rankingVazio: ComputedRef<string>
  readonly bairrosDadosVazio: Readonly<Record<string, {
    publicoTotal: number
    grandePorte: number
    pendentes: number
    autorizados: number
    topLocal: string | null
  }>>
  /** true quando o cartão do mapa ocupa a viewport inteira. */
  readonly maximizado: Readonly<Ref<boolean>>
  /** Conecta a instância exposta pelo MapaCoropletico (template ref). */
  definirMapa(instancia: unknown): void
  alternarMaximizar(): void
  definirMetrica(metrica: MetricaMapaTributario): void
  alternarBairro(chave: string): void
  aoSelecionarBairroMapa(bairro: Pick<BairroMapa, 'chave'>): void
}

const BAIRROS_DADOS_VAZIO: MapaTributarioApi['bairrosDadosVazio'] = {}

const LIMITE_RANKING = 10

function formatarPercentual(valor: number): string {
  return `${valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`
}

export function useMapaTributario(
  props: MapaTributarioProps,
  emit: MapaTributarioEmits,
): MapaTributarioApi {
  const metrica = ref<MetricaMapaTributario>('valor')
  const { maximizado, alternarMaximizar } = useMaximizado()
  const mapaRef = ref<MapaCoropleticoInstance | null>(null)

  // Ao maximizar/restaurar o cartão, o Leaflet precisa recalcular o tamanho.
  watch(maximizado, async () => {
    await nextTick()
    mapaRef.value?.garantirMapa()
    mapaRef.value?.redimensionar()
  })

  const contagens = computed<Readonly<Record<string, number>>>(() => {
    const mapa: Record<string, number> = {}
    const porValor = metrica.value === 'valor'
    for (const bairro of props.bairros) {
      mapa[bairro.chave] = porValor ? bairro.valor : bairro.eventosTributados
    }
    return mapa
  })

  const nomes = computed<Readonly<Record<string, string>>>(() => {
    const mapa: Record<string, string> = {}
    for (const bairro of props.bairros) mapa[bairro.chave] = bairro.nome
    return mapa
  })

  const maximo = computed<number>(() => {
    let maior = 0
    const porValor = metrica.value === 'valor'
    for (const bairro of props.bairros) {
      const valor = porValor ? bairro.valor : bairro.eventosTributados
      if (valor > maior) maior = valor
    }
    return maior
  })

  const faixas = computed<readonly FaixaEscala[]>(() =>
    metrica.value === 'valor'
      ? faixasRelativasMoeda(maximo.value)
      : faixasRelativas(maximo.value),
  )

  const tooltipMetrica = computed<Readonly<Record<string, TooltipMetricaTributaria>>>(() => {
    const mapa: Record<string, TooltipMetricaTributaria> = {}
    for (const bairro of props.bairros) {
      mapa[bairro.chave] = {
        quantidade: bairro.eventosTributados,
        valor: bairro.valor,
      }
    }
    return mapa
  })

  const legendaTitulo = computed<string>(() =>
    metrica.value === 'valor' ? 'Arrecadação por bairro' : 'Eventos tributados por bairro',
  )

  const legendaNota = computed<string>(() => {
    const max = maximo.value
    if (metrica.value === 'valor') {
      if (max <= 0) return 'Sem arrecadação no filtro atual.'
      return `Escala relativa ao bairro com maior arrecadação no filtro (máx. ${formatarMoeda(max)}).`
    }
    if (max <= 0) return 'Sem eventos tributados no filtro atual.'
    return `Escala relativa ao bairro com mais eventos tributados no filtro (máx. ${formatarNumero(max)} ${max === 1 ? 'evento' : 'eventos'}).`
  })

  const rankingTitulo = computed<string>(() =>
    metrica.value === 'valor' ? 'Top Bairros Arrecadadores' : 'Top Bairros por Quantidade',
  )

  const rankingVazio = computed<string>(() =>
    metrica.value === 'valor'
      ? 'Sem bairros com arrecadação no filtro atual.'
      : 'Sem bairros com eventos tributados no filtro atual.',
  )

  const ranking = computed<readonly RankingBairroItem[]>(() => {
    const porValor = metrica.value === 'valor'
    const metricaDoBairro = (bairro: BairroTributarioMapa): number =>
      porValor ? bairro.valor : bairro.eventosTributados
    const comDados = props.bairros
      .filter((bairro) => bairro.eventosTributados > 0 || bairro.valor > 0)
      .sort((a, b) => {
        const diferenca = metricaDoBairro(b) - metricaDoBairro(a)
        if (diferenca !== 0) return diferenca
        const desempate =
          (porValor ? b.eventosTributados - a.eventosTributados : b.valor - a.valor)
        if (desempate !== 0) return desempate
        return a.nome.localeCompare(b.nome, 'pt-BR')
      })
      .slice(0, LIMITE_RANKING)
    const maiorMetrica = Math.max(0, ...comDados.map(metricaDoBairro))
    return comDados.map((bairro) => ({
      chave: bairro.chave,
      nome: bairro.nome,
      valor: bairro.valor,
      valorFormatado: formatarMoeda(bairro.valor),
      percentual: bairro.pct,
      percentualFormatado: formatarPercentual(bairro.pct),
      quantidade: bairro.eventosTributados,
      quantidadeFormatada: formatarNumero(bairro.eventosTributados),
      selecionado: props.selecionados.includes(bairro.chave),
      largura: maiorMetrica > 0 ? (metricaDoBairro(bairro) / maiorMetrica) * 100 : 0,
    }))
  })

  function definirMapa(instancia: unknown): void {
    mapaRef.value = (instancia as MapaCoropleticoInstance | null) ?? null
  }

  function definirMetrica(nova: MetricaMapaTributario): void {
    metrica.value = nova
  }

  function alternarBairro(chave: string): void {
    emit('alternar-bairro', chave)
  }

  function aoSelecionarBairroMapa(bairro: Pick<BairroMapa, 'chave'>): void {
    emit('alternar-bairro', bairro.chave)
  }

  return {
    metrica,
    contagens,
    nomes,
    maximo,
    faixas,
    tooltipMetrica,
    legendaTitulo,
    legendaNota,
    ranking,
    rankingTitulo,
    rankingVazio,
    bairrosDadosVazio: BAIRROS_DADOS_VAZIO,
    maximizado,
    definirMapa,
    alternarMaximizar,
    definirMetrica,
    alternarBairro,
    aoSelecionarBairroMapa,
  }
}
