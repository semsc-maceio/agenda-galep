import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import { carregarDashboardTributario } from '@/services/dashboard'
import type {
  ComposicaoTaxa,
  ContribuinteTributario,
  DashboardTributario,
  FiltrosDashboard,
  TipoTaxa,
} from '@/types/dashboard'
import { formatarMoeda, formatarNumero } from '@/utils/formatacao'
import { TIPOS_TAXA } from '@/utils/tributario'
import { createRpcCache, TTL } from './useRpcCache'
import type { EstadoDashboard } from './useDashboard'

export type CorDestaqueKpi = 'sucesso' | 'alerta' | 'perigo' | 'neutro'

export interface KpiTributarioCard {
  readonly titulo: string
  readonly valor: string
  readonly subtitulo: string
  readonly destaque: string
  readonly corDestaque: CorDestaqueKpi
  readonly icone: string
  readonly compacto: boolean
}

export interface UseDashboardTributarioOpcoes {
  /** Só carrega/recarrega quando o modo tributário está ativo. */
  readonly ativo: () => boolean
  /** Filtros globais compartilhados com o dashboard operacional. */
  readonly filtros: () => FiltrosDashboard
  /** Nomes dos bairros já carregados pelo dashboard operacional. */
  readonly nomesBase?: () => Readonly<Record<string, string>>
}

export interface DashboardTributarioApi {
  readonly dados: Ref<DashboardTributario | null>
  readonly estado: Ref<EstadoDashboard>
  readonly mensagemErro: Ref<string>
  readonly kpis: ComputedRef<readonly KpiTributarioCard[]>
  readonly porTipo: ComputedRef<readonly ComposicaoTaxa[]>
  readonly topContribuintes: ComputedRef<readonly ContribuinteTributario[]>
  readonly bairros: ComputedRef<DashboardTributario['bairros']>
  readonly nomesMapa: ComputedRef<Readonly<Record<string, string>>>
  readonly semBairro: ComputedRef<number>
  /** Contribuinte selecionado na lista; null = tabela fechada. */
  readonly contribuinteSelecionado: Ref<string | null>
  selecionarContribuinte(responsavel: string): void
  fecharContribuinte(): void
  carregar(): Promise<void>
  recarregar(): Promise<void>
}

const ICONE_TRIBUTOS = `
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
  <polyline points="14 2 14 8 20 8" />
  <line x1="8" y1="13" x2="16" y2="13" />
  <line x1="8" y1="17" x2="13" y2="17" />
</svg>
`

const ICONE_ARRECADACAO = `
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <line x1="12" y1="1" x2="12" y2="23" />
  <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
</svg>
`

const ICONE_COMPOSICAO = `
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
  <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
  <line x1="12" y1="22.08" x2="12" y2="12" />
</svg>
`

const ICONE_MEDIA = `
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <line x1="18" y1="20" x2="18" y2="10" />
  <line x1="12" y1="20" x2="12" y2="4" />
  <line x1="6" y1="20" x2="6" y2="14" />
</svg>
`

function porTipoVazio(): ComposicaoTaxa[] {
  return TIPOS_TAXA.map((tipo: TipoTaxa) => ({ tipo, quantidade: 0, valor: 0 }))
}

export function useDashboardTributario(opcoes: UseDashboardTributarioOpcoes): DashboardTributarioApi {
  const dados = ref<DashboardTributario | null>(null)
  const estado = ref<EstadoDashboard>('CARREGANDO')
  const mensagemErro = ref<string>('')
  const contribuinteSelecionado = ref<string | null>(null)
  const cache = createRpcCache<DashboardTributario>()

  let token = 0
  let agendado: ReturnType<typeof setTimeout> | null = null

  async function carregar(): Promise<void> {
    if (!opcoes.ativo()) return
    const meu = ++token
    estado.value = dados.value === null ? 'CARREGANDO' : estado.value
    mensagemErro.value = ''
    try {
      const filtros = opcoes.filtros()
      const resultado = await cache.getOrFetch(
        filtros,
        () => carregarDashboardTributario(filtros),
        TTL.DASHBOARD,
      )
      if (meu !== token) return
      dados.value = resultado
      estado.value = 'PRONTO'
    } catch (e) {
      if (meu !== token) return
      mensagemErro.value = e instanceof Error ? e.message : 'Falha ao carregar o dashboard tributário.'
      estado.value = 'ERRO'
    }
  }

  function agendar(): void {
    if (agendado !== null) clearTimeout(agendado)
    agendado = setTimeout(() => { void carregar() }, 150)
  }

  watch(opcoes.filtros, () => {
    if (opcoes.ativo()) agendar()
  }, { deep: true })

  watch(opcoes.ativo, (ativo) => {
    if (ativo) {
      void carregar()
    } else if (agendado !== null) {
      clearTimeout(agendado)
      agendado = null
    }
  })

  const porTipo = computed<readonly ComposicaoTaxa[]>(() => dados.value?.porTipo ?? porTipoVazio())

  const kpis = computed<readonly KpiTributarioCard[]>(() => {
    const d = dados.value
    if (d === null) return []
    const percentual = d.totalEventos > 0
      ? Math.round((d.eventosTributados / d.totalEventos) * 100)
      : 0
    const qtd = (tipo: TipoTaxa): number =>
      porTipo.value.find((item) => item.tipo === tipo)?.quantidade ?? 0

    return [
      {
        titulo: 'Eventos Tributados',
        valor: formatarNumero(d.eventosTributados),
        subtitulo: `${percentual}% do total filtrado (${formatarNumero(d.totalEventos)} eventos)`,
        destaque: `${formatarNumero(d.eventosComValor)} com valor lançado · ${formatarNumero(d.eventosPendentes)} pendentes SIAT`,
        corDestaque: 'neutro',
        icone: ICONE_TRIBUTOS,
        compacto: false,
      },
      {
        titulo: 'Arrecadação Lançada',
        valor: formatarMoeda(d.arrecadacaoTotal),
        subtitulo: 'Soma dos valores lançados no SIAT',
        destaque: `${formatarNumero(d.taxasLancadas)} taxas lançadas · ${formatarNumero(d.taxasPendentes)} pendentes SIAT`,
        corDestaque: d.taxasPendentes > 0 ? 'alerta' : 'sucesso',
        icone: ICONE_ARRECADACAO,
        compacto: false,
      },
      {
        titulo: 'Composição de Taxas',
        valor: `${formatarNumero(qtd('SOLO'))} Solo | ${formatarNumero(qtd('ISS'))} ISS | ${formatarNumero(qtd('PUBLICIDADE'))} Publicidade`,
        subtitulo: `${formatarNumero(d.eventosComMultiplasTaxas)} eventos com múltiplas taxas`,
        destaque: 'Eventos distintos por tipo de taxa',
        corDestaque: 'neutro',
        icone: ICONE_COMPOSICAO,
        compacto: true,
      },
      {
        titulo: 'Arrecadação Média',
        valor: formatarMoeda(d.arrecadacaoMedia),
        subtitulo: 'Ticket médio por evento com valor lançado',
        destaque: d.eventosComValor > 0
          ? `${formatarNumero(d.eventosComValor)} eventos na média`
          : 'Sem valores lançados no filtro',
        corDestaque: 'neutro',
        icone: ICONE_MEDIA,
        compacto: false,
      },
    ]
  })

  const topContribuintes = computed<readonly ContribuinteTributario[]>(
    () => dados.value?.topContribuintes ?? [],
  )
  const bairros = computed<DashboardTributario['bairros']>(() => dados.value?.bairros ?? [])
  const semBairro = computed<number>(() => dados.value?.semBairro ?? 0)

  const nomesMapa = computed<Readonly<Record<string, string>>>(() => {
    const mapa: Record<string, string> = { ...(opcoes.nomesBase?.() ?? {}) }
    for (const bairro of bairros.value) mapa[bairro.chave] = bairro.nome
    return mapa
  })

  function recarregar(): Promise<void> {
    cache.invalidate()
    return carregar()
  }

  function selecionarContribuinte(responsavel: string): void {
    // Clicar no contribuinte já selecionado fecha a tabela (mesmo gesto).
    contribuinteSelecionado.value =
      contribuinteSelecionado.value === responsavel ? null : responsavel
  }

  function fecharContribuinte(): void {
    contribuinteSelecionado.value = null
  }

  return {
    dados,
    estado,
    mensagemErro,
    kpis,
    porTipo,
    topContribuintes,
    bairros,
    nomesMapa,
    semBairro,
    contribuinteSelecionado,
    selecionarContribuinte,
    fecharContribuinte,
    carregar,
    recarregar,
  }
}
