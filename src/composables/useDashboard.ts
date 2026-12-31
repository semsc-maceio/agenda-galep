import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useMaximizado } from './useMaximizado'
import { carregarDashboard } from '@/services/dashboard'
import { anosDisponiveis } from '@/services/eventos'
import { carregarBairros, carregarNaturezas } from '@/services/importacao-db'
import { STATUSES_EVENTO, ORDEM_STATUS } from '@/types/evento'
import { ROTULOS_STATUS } from '@/components/tabela/colunasEvento'
import type { StatusEvento } from '@/types/evento'
import type {
  BairroMapa,
  BairroTributarioMapa,
  ComposicaoTaxa,
  ContagemDiaSemana,
  ContagemMes,
  ContagemNatureza,
  ContribuinteTributario,
  DashboardAgregados,
  DashboardTributario,
  FiltrosDashboard,
  KpisExecutivos,
  ModoDashboard,
  TipoEspacoAgregado,
  TopLocal,
  TopSolicitante,
} from '@/types/dashboard'
import type { Natureza, Bairro } from '@/types/catalogo'
import { chaveComparacao } from '@/utils/normalizacao'
import { faixasRelativas, type FaixaEscala } from '@/utils/escalaMapa'
import { MESES_PT } from '@/utils/formatacao'
import { createRpcCache, TTL } from './useRpcCache'
import { useDashboardTributario, type KpiTributarioCard } from './useDashboardTributario'

/**
 * Dashboard (Feature 3+, seção 7.5): cartões de resumo, mapa coroplético e
 * filtros (RF-3.4). Toda a contagem é feita no servidor pela RPC
 * `dashboard_agregados` (RF-3.5); este composable só guarda o estado e
 * dispara a recarga.
 */

export type EstadoDashboard = 'CARREGANDO' | 'ERRO' | 'PRONTO'

/** Uma linha de status de um cartão (RF-3.1). */
export interface LinhaCartao {
  readonly status: StatusEvento
  readonly rotulo: string
  readonly total: number
  /** Largura da barra em % do maior valor do cartão (0-100). */
  readonly largura: number
}

export interface CartaoPronto {
  readonly total: number
  readonly linhas: readonly LinhaCartao[]
}

const ANO_MINIMO = 1970

export interface DashboardApi {
  readonly ano: Ref<number | null>
  readonly mes: Ref<number | null>
  readonly dataInicio: Ref<string>
  readonly dataFim: Ref<string>
  readonly bairrosSelecionados: Ref<string[]>
  readonly status: Ref<StatusEvento | ''>
  readonly naturezaId: Ref<string>
  readonly buscaBairro: Ref<string>
  /** Filtro "Apenas interdição de via" (Marco 19). */
  readonly apenasInterdicao: Ref<boolean>
  /** Filtro "Apenas grande porte" (Marco 23). */
  readonly apenasGrandePorte: Ref<boolean>
  readonly anos: Ref<readonly number[]>
  readonly anosCarregando: Ref<boolean>
  readonly meses: typeof MESES_PT
  readonly naturezas: Ref<readonly Natureza[]>
  readonly bairrosComSelecao: ComputedRef<readonly BairroFiltro[]>
  readonly dados: Ref<DashboardAgregados | null>
  readonly estado: Ref<EstadoDashboard>
  readonly mensagemErro: Ref<string>
  readonly cartao7Dias: ComputedRef<CartaoPronto>
  readonly cartaoNoMes: ComputedRef<CartaoPronto>
  readonly contagensMapa: ComputedRef<Readonly<Record<string, number>>>
  readonly nomesMapa: ComputedRef<Readonly<Record<string, string>>>
  /** Maior contagem entre os bairros do recorte atual (0 sem eventos). */
  readonly maximoMapa: ComputedRef<number>
  /** Faixas da escala relativa ao recorte atual (verde → vermelho). */
  readonly faixasMapa: ComputedRef<readonly FaixaEscala[]>
  readonly rotuloPeriodoMapa: ComputedRef<string>
  readonly rotuloNoMes: ComputedRef<string>
  readonly periodo7Dias: ComputedRef<string>
  readonly semBairro: ComputedRef<number>
  /** true quando o mapa ocupa a viewport inteira (Esc desfaz). */
  readonly maximizado: Readonly<Ref<boolean>>
  alternarMaximizar(): void
  readonly eAdmin: ComputedRef<boolean>
  readonly catalogoSemPoligono: ComputedRef<readonly string[]>
  selecionarAno(evento: Event): void
  selecionarMes(evento: Event): void
  atualizarDataInicio(evento: Event): void
  atualizarDataFim(evento: Event): void
  alternarBairro(chave: string): void
  selecionarStatus(evento: Event): void
  selecionarNatureza(evento: Event): void
  buscarBairro(evento: Event): void
  limparFiltros(): void
  recarregar(): Promise<void>
  irParaTabela(statusLinha: StatusEvento): void
  /** Novo — Marco 19: Interdição de Via */
  alternarInterdicao(): void
  /** Novo — Marco 23: Apenas grande porte */
  alternarGrandePorte(): void
  /** Novos — Marco 15: Inteligência Operacional */
  readonly kpis: ComputedRef<KpisExecutivos>
  readonly tiposEspaco: ComputedRef<readonly TipoEspacoAgregado[]>
  readonly topLocais: ComputedRef<readonly TopLocal[]>
  /** Quebras do Relatório Anual de Eventos. */
  readonly porMes: ComputedRef<readonly ContagemMes[]>
  readonly porDiaSemana: ComputedRef<readonly ContagemDiaSemana[]>
  readonly porNatureza: ComputedRef<readonly ContagemNatureza[]>
  readonly topSolicitantes: ComputedRef<readonly TopSolicitante[]>
  /** Bairro clicado no mapa para painel de detalhe */
  readonly bairroSelecionado: Ref<BairroMapa | null>
  selecionarBairroMapa(bairro: BairroMapa | null): void
  /** Ação: filtrar dashboard por bairro clicado */
  filtrarPorBairro(chave: string): void
  /** Ação: navegar para tabela/calendário com filtro do bairro */
  irParaTabelaComBairro(chave: string): void
  irParaCalendarioComBairro(chave: string): void
  /** Marco 19: interdições por bairro e lista de locais interditados para o mapa */
  readonly interdicoesPorBairro: ComputedRef<Record<string, number>>
  readonly locaisInterditados: ComputedRef<readonly string[]>
  /** Inteligência Tributária: modo ativo e dados agregados da RPC dedicada. */
  readonly modo: Ref<ModoDashboard>
  selecionarModo(modo: ModoDashboard): void
  readonly tributarioDados: Ref<DashboardTributario | null>
  readonly tributarioEstado: Ref<EstadoDashboard>
  readonly tributarioMensagemErro: Ref<string>
  readonly tributarioKpis: ComputedRef<readonly KpiTributarioCard[]>
  readonly tributarioPorTipo: ComputedRef<readonly ComposicaoTaxa[]>
  readonly tributarioContribuintes: ComputedRef<readonly ContribuinteTributario[]>
  readonly tributarioBairros: ComputedRef<readonly BairroTributarioMapa[]>
  readonly tributarioSemBairro: ComputedRef<number>
  readonly tributarioContribuinteSelecionado: Ref<string | null>
  /** Recorte global reutilizado pela tabela de contribuinte. */
  readonly filtrosDashboard: ComputedRef<FiltrosDashboard>
  selecionarContribuinteTributario(responsavel: string): void
  fecharTabelaContribuinte(): void
  recarregarTributario(): Promise<void>
}

/** Bairro do catálogo com a flag de seleção para o filtro (RF-3.4). */
export interface BairroFiltro extends Bairro {
  readonly selecionado: boolean
}

const CARTAO_VAZIO: CartaoPronto = { total: 0, linhas: [] }

const KPIS_VAZIOS: KpisExecutivos = {
  totalEventos: 0,
  publicoTotal: 0,
  publicoAutorizado: 0,
  grandePorte: 0,
  indeferidoIrregular: 0,
  pendentesUrgentes7Dias: 0,
  antecedenciaMediaDias: 0,
  autorizados: 0,
  semStatusInformado: 0,
  taxaAutorizacao: 0,
  publicoMediano: 0,
  publicoInformado: 0,
  antecedenciaMedianaDias: 0,
  pedidosComAntecedencia: 0,
  pedidosMenos7Dias: 0,
  percentualPedidosMenos7Dias: 0,
  pendentesTotal: 0,
  pendentesVencidos: 0,
  irregulares: 0,
  percentualIrregulares: 0,
  indeferidos: 0,
  percentualIndeferidos: 0,
  grandePortePercentual: 0,
  fimDeSemana: 0,
  percentualFimDeSemana: 0,
  qualidadeDados: {
    informada: 0,
    estimada: 0,
    semInformacao: 0,
    semStatusInformado: 0,
  },
}

const MESES_VAZIOS: readonly ContagemMes[] = Array.from(
  { length: 12 },
  (_, indice) => ({ mes: indice + 1, total: 0 }),
)

const DIAS_SEMANA_VAZIOS: readonly ContagemDiaSemana[] = Array.from(
  { length: 7 },
  (_, indice) => ({ diaSemana: indice + 1, total: 0 }),
)

function montarCartao(porStatus: readonly { readonly status: StatusEvento; readonly total: number }[]): CartaoPronto {
  const maior = Math.max(1, ...porStatus.map((l) => l.total))
  const linhas = [...porStatus]
    .sort((a, b) => ORDEM_STATUS[a.status] - ORDEM_STATUS[b.status])
    .map((l) => ({
      status: l.status,
      rotulo: ROTULOS_STATUS[l.status],
      total: l.total,
      largura: Math.round((l.total / maior) * 100),
    }))
  return { total: linhas.reduce((soma, l) => soma + l.total, 0), linhas }
}

export function useDashboard(): DashboardApi {
  const router = useRouter()
  const route = useRoute()
  const auth = useAuthStore()
  const { maximizado, alternarMaximizar } = useMaximizado()
  const anoCorrente = new Date().getFullYear()

  const ano = ref<number | null>(anoCorrente)
  const mes = ref<number | null>(null)
  const dataInicio = ref('')
  const dataFim = ref('')
  const dataInicioAplicada = ref<string | null>(null)
  const dataFimAplicada = ref<string | null>(null)
  const bairrosSelecionados = ref<string[]>([])
  const status = ref<StatusEvento | ''>('')
  const naturezaId = ref<string>('')
  const buscaBairro = ref<string>('')
  const apenasInterdicao = ref<boolean>(false)
  const apenasGrandePorte = ref<boolean>(false)

  const anos = ref<readonly number[]>([anoCorrente])
  const anosCarregando = ref<boolean>(true)
  const naturezas = ref<readonly Natureza[]>([])
  const bairrosOpcoes = ref<readonly Bairro[]>([])
  const dados = ref<DashboardAgregados | null>(null)
  const estado = ref<EstadoDashboard>('CARREGANDO')
  const mensagemErro = ref<string>('')

  const filtrosDashboard = computed<FiltrosDashboard>(() => ({
    ano: ano.value,
    mes: mes.value,
    dataInicio: dataInicioAplicada.value,
    dataFim: dataFimAplicada.value,
    bairros: bairrosSelecionados.value,
    status: status.value,
    naturezaId: naturezaId.value,
    apenasInterdicao: apenasInterdicao.value,
    apenasGrandePorte: apenasGrandePorte.value,
  }))

  // Marco 15: Bairro selecionado no mapa para painel de detalhe
  const bairroSelecionado = ref<BairroMapa | null>(null)

  const eAdmin = computed<boolean>(() => auth.eAdmin)

  // Cache TTL para catálogos e dashboard
  const cacheDashboard = createRpcCache<DashboardAgregados>()
  const cacheBairros = createRpcCache<readonly Bairro[]>()
  const cacheNaturezas = createRpcCache<readonly Natureza[]>()
  const cacheAnos = createRpcCache<readonly number[]>()

  // Catálogos independentes: uma falha não impede as outras (nem o mapa).
  void cacheAnos.getOrFetch({}, anosDisponiveis, TTL.ANOS).then(
    (lista) => { anos.value = lista.filter((a) => a >= ANO_MINIMO) },
    () => { /* mantém só o ano corrente */ },
  ).finally(() => { anosCarregando.value = false })
  void cacheNaturezas.getOrFetch({}, carregarNaturezas, TTL.CATALOGO).then(
    (lista) => { naturezas.value = lista },
    () => { /* natureza é filtro opcional */ },
  )
  void cacheBairros.getOrFetch({}, carregarBairros, TTL.CATALOGO).then(
    (lista) => { bairrosOpcoes.value = lista },
    () => { /* o mapa ainda funciona sem a lista do filtro */ },
  )

  // Sincronizar apenasInterdicao com ?interdicao=1 na URL
  const queryInterdicao = route.query.interdicao
  if (queryInterdicao === '1' || queryInterdicao === 'true') {
    apenasInterdicao.value = true
  }
  // Sincronizar apenasGrandePorte com ?grandePorte=1 na URL
  const queryGrandePorte = route.query.grandePorte
  if (queryGrandePorte === '1' || queryGrandePorte === 'true') {
    apenasGrandePorte.value = true
  }
  // Atalhos externos (ex.: toast de atenção) podem abrir o dashboard por status.
  const queryStatus = route.query.status
  if (typeof queryStatus === 'string' && (STATUSES_EVENTO as readonly string[]).includes(queryStatus)) {
    status.value = queryStatus as StatusEvento
  }

  let token = 0
  let agendado: ReturnType<typeof setTimeout> | null = null

  async function carregar(): Promise<void> {
    const meu = ++token
    estado.value = dados.value === null ? 'CARREGANDO' : estado.value
    mensagemErro.value = ''
    try {
      const filtros = filtrosDashboard.value
      const resultado = await cacheDashboard.getOrFetch(filtros, () => carregarDashboard(filtros), TTL.DASHBOARD)
      if (meu !== token) return
      dados.value = resultado
      estado.value = 'PRONTO'
    } catch (e) {
      if (meu !== token) return
      mensagemErro.value = e instanceof Error ? e.message : 'Falha ao carregar o dashboard.'
      estado.value = 'ERRO'
    }
  }

  function agendar(): void {
    if (agendado !== null) clearTimeout(agendado)
    agendado = setTimeout(() => { void carregar() }, 150)
  }

  watch([ano, mes, bairrosSelecionados, status, naturezaId, apenasInterdicao, apenasGrandePorte], agendar)
  watch([dataInicio, dataFim], ([inicio, fim]) => {
    if (inicio === '' && fim === '') {
      dataInicioAplicada.value = null
      dataFimAplicada.value = null
    } else if (inicio !== '' && fim !== '' && inicio <= fim) {
      dataInicioAplicada.value = inicio
      dataFimAplicada.value = fim
    } else {
      return
    }
    agendar()
  })

  const bairrosComSelecao = computed<readonly BairroFiltro[]>(() => {
    const busca = chaveComparacao(buscaBairro.value)
    const selecionados = bairrosSelecionados.value
    const base = busca.length === 0
      ? bairrosOpcoes.value
      : bairrosOpcoes.value.filter((b) => chaveComparacao(b.nome).includes(busca))
    return base.map((b) => ({ ...b, selecionado: selecionados.includes(b.chave) }))
  })

  const cartao7Dias = computed<CartaoPronto>(() =>
    dados.value === null ? CARTAO_VAZIO : montarCartao(dados.value.proximos7Dias.porStatus))
  const cartaoNoMes = computed<CartaoPronto>(() =>
    dados.value === null ? CARTAO_VAZIO : montarCartao(dados.value.noMes.porStatus))

  const contagensMapa = computed<Readonly<Record<string, number>>>(() => {
    const mapa: Record<string, number> = {}
    if (dados.value !== null) {
      for (const b of dados.value.mapa.porBairro) mapa[b.chave] = b.total
    }
    return mapa
  })

  const nomesMapa = computed<Readonly<Record<string, string>>>(() => {
    const mapa: Record<string, string> = {}
    for (const b of bairrosOpcoes.value) mapa[b.chave] = b.nome
    if (dados.value !== null) {
      for (const b of dados.value.mapa.porBairro) mapa[b.chave] = b.nome
    }
    return mapa
  })

  // Inteligência Tributária: alterna o bloco exibido e carrega os agregados
  // com os mesmos filtros globais, sob demanda (só quando o modo está ativo).
  const modo = ref<ModoDashboard>('eventos')
  function selecionarModo(novo: ModoDashboard): void {
    modo.value = novo
  }
  const tributario = useDashboardTributario({
    ativo: () => modo.value === 'tributario',
    filtros: () => filtrosDashboard.value,
    nomesBase: () => nomesMapa.value,
  })

  const maximoMapa = computed<number>(() => {
    let maior = 0
    if (dados.value !== null) {
      for (const b of dados.value.mapa.porBairro) {
        if (b.total > maior) maior = b.total
      }
    }
    return maior
  })

  const faixasMapa = computed<readonly FaixaEscala[]>(() => faixasRelativas(maximoMapa.value))

  const rotuloPeriodoMapa = computed<string>(() => {
    const inicioAplicado = dataInicioAplicada.value
    const fimAplicado = dataFimAplicada.value
    if (inicioAplicado !== null && fimAplicado !== null) {
      const formatarData = (data: string): string =>
        `${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`
      return `${formatarData(inicioAplicado)} a ${formatarData(fimAplicado)}`
    }
    if (ano.value === null) return 'Todos os anos'
    if (mes.value === null) return `Ano de ${ano.value}`
    return `${MESES_PT[mes.value - 1] ?? ''} de ${ano.value}`
  })

  const rotuloNoMes = computed<string>(() => {
    const noMes = dados.value?.noMes
    if (noMes === undefined) return 'Mês corrente'
    return `${MESES_PT[noMes.mes - 1] ?? ''} de ${noMes.ano}`
  })

  function diaMes(iso: string): string {
    return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
  }

  const periodo7Dias = computed<string>(() => {
    const cartao = dados.value?.proximos7Dias
    if (cartao === undefined || cartao.inicio.length === 0) return 'Hoje e os 6 dias seguintes'
    return `${diaMes(cartao.inicio)} a ${diaMes(cartao.fim)}`
  })

  const semBairro = computed<number>(() => dados.value?.mapa.semBairro ?? 0)

  const catalogoSemPoligono = computed<readonly string[]>(
    () => dados.value?.catalogoSemPoligono ?? [])

  // Marco 15: Novos computeds para KPIs, Tipos de Espaço, Top Locais
  const kpis = computed<KpisExecutivos>(() => dados.value?.kpis ?? KPIS_VAZIOS)
  const tiposEspaco = computed<readonly TipoEspacoAgregado[]>(() => dados.value?.tiposEspaco ?? [])
  const topLocais = computed<readonly TopLocal[]>(() => dados.value?.topLocais ?? [])
  const porMes = computed<readonly ContagemMes[]>(() => dados.value?.porMes ?? MESES_VAZIOS)
  const porDiaSemana = computed<readonly ContagemDiaSemana[]>(
    () => dados.value?.porDiaSemana ?? DIAS_SEMANA_VAZIOS,
  )
  const porNatureza = computed<readonly ContagemNatureza[]>(() => dados.value?.porNatureza ?? [])
  const topSolicitantes = computed<readonly TopSolicitante[]>(
    () => dados.value?.topSolicitantes ?? [],
  )

  function selecionarAno(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement | null)?.value ?? ''
    if (valor === 'todos') { ano.value = null; return }
    const numero = Number(valor)
    if (Number.isInteger(numero) && numero >= ANO_MINIMO) ano.value = numero
  }

  function selecionarMes(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement | null)?.value ?? ''
    if (valor === 'todos') { mes.value = null; return }
    const numero = Number(valor)
    if (Number.isInteger(numero) && numero >= 1 && numero <= 12) mes.value = numero
  }

  function atualizarDataInicio(evento: Event): void {
    dataInicio.value = (evento.target as HTMLInputElement | null)?.value ?? ''
  }

  function atualizarDataFim(evento: Event): void {
    dataFim.value = (evento.target as HTMLInputElement | null)?.value ?? ''
  }

  function alternarBairro(chave: string): void {
    const atual = bairrosSelecionados.value
    bairrosSelecionados.value = atual.includes(chave)
      ? atual.filter((c) => c !== chave)
      : [...atual, chave]
  }

  function selecionarStatus(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement | null)?.value ?? ''
    const encontrado = STATUSES_EVENTO.find((s) => s === valor)
    status.value = encontrado ?? ''
  }

  function selecionarNatureza(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement | null)?.value ?? ''
    naturezaId.value = valor
  }

  function buscarBairro(evento: Event): void {
    const valor = (evento.target as HTMLInputElement | null)?.value ?? ''
    buscaBairro.value = valor
  }

  function alternarInterdicao(): void {
    const novo = !apenasInterdicao.value
    apenasInterdicao.value = novo
    // Sincroniza com a URL
    const query = { ...route.query }
    if (novo) {
      query.interdicao = '1'
    } else {
      delete query.interdicao
    }
    void router.replace({ query })
  }

  function alternarGrandePorte(): void {
    const novo = !apenasGrandePorte.value
    apenasGrandePorte.value = novo
    // Sincroniza com a URL
    const query = { ...route.query }
    if (novo) {
      query.grandePorte = '1'
    } else {
      delete query.grandePorte
    }
    void router.replace({ query })
  }

  function limparFiltros(): void {
    ano.value = new Date().getFullYear()
    mes.value = null
    dataInicio.value = ''
    dataFim.value = ''
    bairrosSelecionados.value = []
    status.value = ''
    naturezaId.value = ''
    buscaBairro.value = ''
    apenasInterdicao.value = false
    apenasGrandePorte.value = false
    if (
      route.query.interdicao !== undefined ||
      route.query.grandePorte !== undefined ||
      route.query.status !== undefined
    ) {
      const query = { ...route.query }
      delete query.interdicao
      delete query.grandePorte
      delete query.status
      void router.replace({ query })
    }
  }

  function recarregar(): Promise<void> {
    cacheDashboard.invalidate()
    return carregar()
  }

  /** RF-3.1 (desejável): leva à tabela filtrada por status e mês corrente. */
  function irParaTabela(statusLinha: StatusEvento): void {
    const agora = new Date()
    void router.push({
      path: '/tabela',
      query: {
        ano: String(agora.getFullYear()),
        mes: String(agora.getMonth() + 1),
        status: statusLinha,
      },
    })
  }

  // Marco 15: Mapa interativo — seleção de bairro
  function selecionarBairroMapa(bairro: BairroMapa | null): void {
    bairroSelecionado.value = bairro
  }

  /** Aplica filtro de bairro no dashboard e recarrega. */
  function filtrarPorBairro(chave: string): void {
    const atual = bairrosSelecionados.value
    bairrosSelecionados.value = atual.includes(chave)
      ? atual.filter((c) => c !== chave)
      : [...atual, chave]
    bairroSelecionado.value = null // fecha painel após filtrar
  }

  /** Navega para /tabela com filtro do bairro, ano e mês atuais. */
  function irParaTabelaComBairro(chave: string): void {
    void router.push({
      path: '/tabela',
      query: {
        ano: ano.value ? String(ano.value) : '',
        mes: mes.value ? String(mes.value) : '',
        bairro: chave,
      },
    })
    bairroSelecionado.value = null
  }

  /** Navega para /calendario com filtro do bairro, ano e mês atuais. */
  function irParaCalendarioComBairro(chave: string): void {
    void router.push({
      path: '/calendario',
      query: {
        ano: ano.value ? String(ano.value) : '',
        mes: mes.value ? String(mes.value) : '',
        bairro: chave,
      },
    })
    bairroSelecionado.value = null
  }

  // Computeds para o mapa de interdição
  const interdicoesPorBairro = computed<Record<string, number>>(() => {
    const mapa: Record<string, number> = {}
    if (dados.value !== null) {
      for (const b of dados.value.mapa.porBairro) {
        if (b.interdicoes > 0) mapa[b.chave] = b.interdicoes
      }
    }
    return mapa
  })

  const locaisInterditados = computed<readonly string[]>(() =>
    dados.value?.mapa.locaisInterditados ?? []
  )

  // Carga inicial (sem esperar os catálogos).
  void carregar()

  return {
    ano, mes, dataInicio, dataFim, bairrosSelecionados, status, naturezaId, buscaBairro,
    apenasInterdicao, apenasGrandePorte,
    anos, anosCarregando, meses: MESES_PT, naturezas, bairrosComSelecao,
    dados, estado, mensagemErro,
    cartao7Dias, cartaoNoMes, contagensMapa, nomesMapa, maximoMapa, faixasMapa,
    rotuloPeriodoMapa,
    rotuloNoMes, periodo7Dias, semBairro,
    eAdmin, catalogoSemPoligono,
    maximizado, alternarMaximizar,
    selecionarAno, selecionarMes, atualizarDataInicio, atualizarDataFim,
    alternarBairro, selecionarStatus, selecionarNatureza,
    buscarBairro, limparFiltros, recarregar, irParaTabela,
    alternarInterdicao, alternarGrandePorte,
    // Marco 15
    kpis, tiposEspaco, topLocais,
    porMes, porDiaSemana, porNatureza, topSolicitantes,
    bairroSelecionado,
    selecionarBairroMapa, filtrarPorBairro, irParaTabelaComBairro, irParaCalendarioComBairro,
    // Marco 19
    interdicoesPorBairro, locaisInterditados,
    // Inteligência Tributária
    modo, selecionarModo,
    tributarioDados: tributario.dados,
    tributarioEstado: tributario.estado,
    tributarioMensagemErro: tributario.mensagemErro,
    tributarioKpis: tributario.kpis,
    tributarioPorTipo: tributario.porTipo,
    tributarioContribuintes: tributario.topContribuintes,
    tributarioBairros: tributario.bairros,
    tributarioSemBairro: tributario.semBairro,
    tributarioContribuinteSelecionado: tributario.contribuinteSelecionado,
    filtrosDashboard,
    selecionarContribuinteTributario: tributario.selecionarContribuinte,
    fecharTabelaContribuinte: tributario.fecharContribuinte,
    recarregarTributario: tributario.recarregar,
  }
}