import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Evento } from '@/types/evento'
import { carregarEventosDoPeriodo } from '@/services/eventos'
import { registrarExportacaoAgenda } from '@/services/auditoria'
import { useExportacaoEventos } from './useExportacaoEventos'
import type { SelecaoEventosApi } from './useSelecaoEventos'

vi.mock('@/services/eventos', () => ({
  carregarEventosDoPeriodo: vi.fn(),
}))

vi.mock('@/services/auditoria', () => ({
  registrarExportacaoAgenda: vi.fn(),
}))

const authMock = vi.hoisted(() => ({
  usuarioId: 'usuario-teste',
  podeEscrever: true,
}))

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => authMock,
}))

function eventoPendente(): Evento {
  return {
    id: 'processo-periodo',
    numeroProcesso: 'processo-periodo',
    solicitacao: '',
    nomeEvento: 'Evento do período',
    responsavel: '',
    endereco: '',
    bairroTexto: '',
    bairroNome: '',
    montagemTexto: '',
    montagem: { informado: false },
    desmontagemTexto: '',
    desmontagem: { informado: false },
    datasTexto: '',
    horarioTexto: '',
    publicoEstimado: null,
    naturezaNome: '',
    status: 'PENDENTE',
    primeiraData: null,
    blocosDatas: [],
    horarioPadrao: null,
  } as unknown as Evento
}

describe('useExportacaoEventos', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authMock.podeEscrever = true
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('exporta eventos do período, sem depender da seleção nem do status', async () => {
    const evento = eventoPendente()
    const obterSelecionados = vi.fn().mockResolvedValue([])
    const escreverClipboard = vi.fn().mockResolvedValue(undefined)
    vi.mocked(carregarEventosDoPeriodo).mockResolvedValue([evento])
    vi.stubGlobal('navigator', { clipboard: { writeText: escreverClipboard } })

    const exportacao = useExportacaoEventos({
      selecao: { obterSelecionados } as unknown as SelecaoEventosApi,
    })

    await exportacao.exportar('RESUMO', { inicio: '2026-03-01', fim: '2026-03-31' })

    expect(carregarEventosDoPeriodo).toHaveBeenCalledWith('2026-03-01', '2026-03-31')
    expect(obterSelecionados).not.toHaveBeenCalled()
    expect(registrarExportacaoAgenda).toHaveBeenCalledWith(
      ['processo-periodo'],
      'usuario-teste',
      'RESUMO',
    )
    expect(exportacao.mensagem.value).toContain('1 evento')
    expect(escreverClipboard).toHaveBeenCalledWith(expect.stringContaining('Evento do período'))
    expect(escreverClipboard).toHaveBeenCalledWith(expect.stringContaining('MARÇO 2026'))
  })

  it('recusa intervalo invertido antes de consultar eventos', async () => {
    const exportacao = useExportacaoEventos({
      selecao: { obterSelecionados: vi.fn() } as unknown as SelecaoEventosApi,
    })

    await exportacao.exportar('XLSX', { inicio: '2026-04-01', fim: '2026-03-31' })

    expect(carregarEventosDoPeriodo).not.toHaveBeenCalled()
    expect(exportacao.mensagemErro.value).toBe(true)
  })

  it('bloqueia painel e exportação para o perfil LEITURA', async () => {
    authMock.podeEscrever = false
    const exportacao = useExportacaoEventos({
      selecao: { obterSelecionados: vi.fn() } as unknown as SelecaoEventosApi,
    })

    exportacao.abrirPainel()
    expect(exportacao.painelAberto.value).toBe(false)
    expect(exportacao.mensagemErro.value).toBe(true)

    await exportacao.exportar('XLSX', { inicio: '2026-03-01', fim: '2026-03-31' })
    expect(carregarEventosDoPeriodo).not.toHaveBeenCalled()
    expect(registrarExportacaoAgenda).not.toHaveBeenCalled()
  })
})
