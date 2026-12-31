/**
 * Testes do composable useDashboard — foco em filtros booleanos combináveis
 * (apenasInterdicao + apenasGrandePorte) e sincronização com a URL.
 */

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { nextTick } from 'vue'

// Mock dos módulos externos antes de importar useDashboard
vi.mock('@/services/dashboard', () => ({
  carregarDashboard: vi.fn(),
}))

vi.mock('@/services/eventos', () => ({
  anosDisponiveis: vi.fn().mockResolvedValue([2024, 2025, 2026]),
}))

vi.mock('@/services/importacao-db', () => ({
  carregarBairros: vi.fn().mockResolvedValue([]),
  carregarNaturezas: vi.fn().mockResolvedValue([]),
}))

vi.mock('@/stores/auth', () => ({
  useAuthStore: vi.fn(() => ({ eAdmin: true })),
}))

vi.mock('@/composables/useMaximizado', () => ({
  useMaximizado: vi.fn(() => ({
    maximizado: { value: false },
    alternarMaximizar: vi.fn(),
  })),
}))

vi.mock('@/composables/useRpcCache', () => ({
  createRpcCache: () => ({
    getOrFetch: vi.fn((_, fn) => Promise.resolve(fn())),
    invalidate: vi.fn(),
  }),
  TTL: { DASHBOARD: 30000, CATALOGO: 300000, ANOS: 86400000 },
}))

// Mock de useRoute e useRouter do vue-router
const mockRoute = {
  query: {},
}
const mockRouter = {
  replace: vi.fn().mockResolvedValue(undefined),
  currentRoute: { value: mockRoute },
}

vi.mock('vue-router', () => ({
  useRoute: () => mockRoute,
  useRouter: () => mockRouter,
  createMemoryHistory: vi.fn(),
  createRouter: vi.fn(),
}))

import { useDashboard } from './useDashboard'
import { carregarDashboard } from '@/services/dashboard'

describe('useDashboard — filtros booleanos combinados', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()

    // Reset route query
    mockRoute.query = {}
    mockRouter.replace.mockClear()

    setActivePinia(createPinia())

    ;(carregarDashboard as ReturnType<typeof vi.fn>).mockResolvedValue({
      geradoEm: '2026-12-03 10:00',
      hoje: '2026-12-03',
      proximos7Dias: { inicio: '2026-12-03', fim: '2026-12-09', total: 0, porStatus: [] },
      noMes: { ano: 2026, mes: 12, total: 0, porStatus: [] },
      kpis: {
        totalEventos: 0,
        publicoTotal: 0,
        publicoAutorizado: 0,
        grandePorte: 0,
        indeferidoIrregular: 0,
        pendentesUrgentes7Dias: 0,
        antecedenciaMediaDias: 0,
      },
      tiposEspaco: [],
      topLocais: [],
      mapa: {
        porBairro: [],
        semBairro: 0,
        locaisInterditados: [],
      },
      catalogoSemPoligono: [],
      filtro: {
        ano: null,
        mes: null,
        bairros: [],
        status: null,
        natureza: null,
        apenasInterdicao: false,
        apenasGrandePorte: false,
      },
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('inicializa apenasInterdicao e apenasGrandePorte como false', () => {
    const dashboard = useDashboard()
    expect(dashboard.apenasInterdicao.value).toBe(false)
    expect(dashboard.apenasGrandePorte.value).toBe(false)
  })

  it('sincroniza apenasInterdicao com ?interdicao=1 na URL', () => {
    mockRoute.query = { interdicao: '1' }
    const dashboard = useDashboard()
    expect(dashboard.apenasInterdicao.value).toBe(true)
  })

  it('sincroniza apenasGrandePorte com ?grandePorte=1 na URL', () => {
    mockRoute.query = { grandePorte: '1' }
    const dashboard = useDashboard()
    expect(dashboard.apenasGrandePorte.value).toBe(true)
  })

  it('abre o dashboard filtrado por status vindo da URL', () => {
    mockRoute.query = { status: 'PENDENTE' }
    const dashboard = useDashboard()
    expect(dashboard.status.value).toBe('PENDENTE')
  })

  it('ignora status inválido vindo da URL', () => {
    mockRoute.query = { status: 'INVALIDO' }
    const dashboard = useDashboard()
    expect(dashboard.status.value).toBe('')
  })

  it('sincroniza ambos os filtros independentemente na URL', () => {
    mockRoute.query = { interdicao: '1', grandePorte: '1' }
    const dashboard = useDashboard()
    expect(dashboard.apenasInterdicao.value).toBe(true)
    expect(dashboard.apenasGrandePorte.value).toBe(true)
  })

  it('alternarInterdicao alterna o valor e atualiza a URL', async () => {
    mockRoute.query = {}
    const dashboard = useDashboard()

    expect(dashboard.apenasInterdicao.value).toBe(false)

    dashboard.alternarInterdicao()
    await vi.runAllTimersAsync()

    expect(dashboard.apenasInterdicao.value).toBe(true)
    expect(mockRouter.replace).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ interdicao: '1' }) })
    )

    // Reset mock for second call
    mockRouter.replace.mockClear()
    mockRoute.query = { interdicao: '1' }

    dashboard.alternarInterdicao()
    await vi.runAllTimersAsync()

    expect(dashboard.apenasInterdicao.value).toBe(false)
    expect(mockRouter.replace).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.not.objectContaining({ interdicao: expect.anything() }) })
    )
  })

  it('alternarGrandePorte alterna o valor e atualiza a URL', async () => {
    mockRoute.query = {}
    const dashboard = useDashboard()

    expect(dashboard.apenasGrandePorte.value).toBe(false)

    dashboard.alternarGrandePorte()
    await vi.runAllTimersAsync()

    expect(dashboard.apenasGrandePorte.value).toBe(true)
    expect(mockRouter.replace).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ grandePorte: '1' }) })
    )

    mockRouter.replace.mockClear()
    mockRoute.query = { grandePorte: '1' }

    dashboard.alternarGrandePorte()
    await vi.runAllTimersAsync()

    expect(dashboard.apenasGrandePorte.value).toBe(false)
    expect(mockRouter.replace).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.not.objectContaining({ grandePorte: expect.anything() }) })
    )
  })

  it('limparFiltros reseta ambos os checkboxes e limpa a query string', async () => {
    mockRoute.query = { interdicao: '1', grandePorte: '1' }
    const dashboard = useDashboard()

    expect(dashboard.apenasInterdicao.value).toBe(true)
    expect(dashboard.apenasGrandePorte.value).toBe(true)

    dashboard.limparFiltros()
    await vi.runAllTimersAsync()

    expect(dashboard.apenasInterdicao.value).toBe(false)
    expect(dashboard.apenasGrandePorte.value).toBe(false)
    expect(mockRouter.replace).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.not.objectContaining({ interdicao: expect.anything(), grandePorte: expect.anything() }),
      })
    )
  })

  it('carregarDashboard é chamado com ambos os filtros booleanos', async () => {
    mockRoute.query = { interdicao: '1', grandePorte: '1' }
    useDashboard()

    // Aguarda o watch disparar o carregamento
    await vi.runAllTimersAsync()

    expect(carregarDashboard).toHaveBeenCalledWith(
      expect.objectContaining({
        apenasInterdicao: true,
        apenasGrandePorte: true,
      })
    )
  })

  it('filtros podem ser combinados independentemente (AND)', async () => {
    mockRoute.query = {}
    const dashboard = useDashboard()

    // Inicialmente nenhum filtro
    expect(dashboard.apenasInterdicao.value).toBe(false)
    expect(dashboard.apenasGrandePorte.value).toBe(false)

    // Ativa apenas interdição
    dashboard.alternarInterdicao()
    await vi.runAllTimersAsync()
    expect(dashboard.apenasInterdicao.value).toBe(true)
    expect(dashboard.apenasGrandePorte.value).toBe(false)

    // Adiciona grande porte (ambos ativos = interseção AND)
    dashboard.alternarGrandePorte()
    await vi.runAllTimersAsync()
    expect(dashboard.apenasInterdicao.value).toBe(true)
    expect(dashboard.apenasGrandePorte.value).toBe(true)

    // Remove interdição, mantém grande porte
    dashboard.alternarInterdicao()
    await vi.runAllTimersAsync()
    expect(dashboard.apenasInterdicao.value).toBe(false)
    expect(dashboard.apenasGrandePorte.value).toBe(true)
  })

  it('seleciona o contribuinte tributário e fecha a tabela ao clicar de novo ou fechar', () => {
    mockRoute.query = {}
    const dashboard = useDashboard()

    expect(dashboard.tributarioContribuinteSelecionado.value).toBeNull()

    dashboard.selecionarContribuinteTributario('FMX EVENTOS LTDA')
    expect(dashboard.tributarioContribuinteSelecionado.value).toBe('FMX EVENTOS LTDA')

    dashboard.selecionarContribuinteTributario('FMX EVENTOS LTDA')
    expect(dashboard.tributarioContribuinteSelecionado.value).toBeNull()

    dashboard.selecionarContribuinteTributario('OUTRO CONTRIBUINTE')
    expect(dashboard.tributarioContribuinteSelecionado.value).toBe('OUTRO CONTRIBUINTE')
    dashboard.fecharTabelaContribuinte()
    expect(dashboard.tributarioContribuinteSelecionado.value).toBeNull()
  })

  it('expõe o recorte global para a tabela do contribuinte', () => {
    mockRoute.query = { interdicao: '1', grandePorte: '1' }
    const dashboard = useDashboard()

    expect(dashboard.filtrosDashboard.value).toEqual({
      ano: new Date().getFullYear(),
      mes: null,
      dataInicio: null,
      dataFim: null,
      bairros: [],
      status: '',
      naturezaId: '',
      apenasInterdicao: true,
      apenasGrandePorte: true,
    })
  })

  it('aplica período customizado aos dois dashboards após informar as duas datas', async () => {
    const dashboard = useDashboard()

    dashboard.atualizarDataInicio({ target: { value: '2026-12-28' } } as unknown as Event)
    await nextTick()
    await vi.runAllTimersAsync()
    expect(dashboard.filtrosDashboard.value.dataInicio).toBeNull()

    dashboard.atualizarDataFim({ target: { value: '2027-01-04' } } as unknown as Event)
    await nextTick()
    await vi.runAllTimersAsync()

    expect(dashboard.filtrosDashboard.value).toMatchObject({
      dataInicio: '2026-12-28',
      dataFim: '2027-01-04',
      ano: new Date().getFullYear(),
      mes: null,
    })
    expect(carregarDashboard).toHaveBeenLastCalledWith(
      expect.objectContaining({
        dataInicio: '2026-12-28',
        dataFim: '2027-01-04',
      }),
    )
    expect(dashboard.rotuloPeriodoMapa.value).toBe('28/12/2026 a 04/01/2027')
  })
})