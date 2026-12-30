import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { ImpedimentoPrevisto } from '@/services/eventos-mutacoes'
import type { RascunhoTabelaApi } from './useRascunhoTabela'
import type { Natureza } from '@/types/catalogo'

import { useRascunhoTabela } from './useRascunhoTabela'
import { usarAuthEquipe } from './test-utils/auth'
import { criarEvento, verificarConflitos } from '@/services/eventos-mutacoes'
import { useAuthStore } from '@/stores/auth'

vi.mock('@/services/eventos-mutacoes', () => ({
  verificarConflitos: vi.fn(),
  verificarImpedimentos: vi.fn(),
  criarEvento: vi.fn(),
}))

vi.mock('@/utils/validacao-evento', async () => {
  const actual = await vi.importActual('@/utils/validacao-evento')
  return {
    ...actual,
    validarCampos: vi.fn(() => ({
      valido: true,
      erros: {},
      avisos: [],
      ocupacao: [],
      ocorrencias: [],
      primeiroErro: null,
      dataPrimeira: null,
    })),
  }
})

// O composable acessa document.getElementById ao focar; simula no ambiente de teste.
vi.stubGlobal('document', {
  getElementById: vi.fn(() => ({ focus: vi.fn() } as unknown as HTMLElement)),
} as unknown as Document)

const TIPOS_ESPACO: readonly unknown[] = []
const NATUREZAS: readonly Natureza[] = []

function eventoMock(_campo: string, valor: string): Event & { target: { value: string } } {
  const alvo = { value: valor } as unknown as HTMLInputElement
  return { ...new Event('input'), target: alvo } as Event & { target: { value: string } }
}

function montarRascunho(): RascunhoTabelaApi & { _impedimentosPrevistos: { value: readonly ImpedimentoPrevisto[] } } {
  return useRascunhoTabela({
    naturezas: { value: NATUREZAS },
    tiposEspaco: { value: TIPOS_ESPACO },
    aoCriado: vi.fn(),
    buscarEventoPorId: vi.fn(() => undefined),
  } as unknown as Parameters<typeof useRascunhoTabela>[0]) as RascunhoTabelaApi & { _impedimentosPrevistos: { value: readonly ImpedimentoPrevisto[] } }
}

function preencherCamposValidos(rascunho: ReturnType<typeof useRascunhoTabela>): void {
  rascunho.abrir()
  rascunho.aoEditarCelula('numeroProcesso', eventoMock('numeroProcesso', 'SEMSC 001/2026'))
  rascunho.aoEditarCelula('solicitacao', eventoMock('solicitacao', '2026-11-20'))
  rascunho.aoEditarCelula('nomeEvento', eventoMock('nomeEvento', 'EVENTO TESTE'))
  rascunho.aoEditarCelula('responsavel', eventoMock('responsavel', 'RESPONSAVEL TESTE'))
  rascunho.aoEditarCelula('endereco', eventoMock('endereco', 'RUA DESEMBARGADOR JOSÉ BATISTA DE MELO, 120'))
  rascunho.aoEditarCelula('bairroTexto', eventoMock('bairroTexto', 'CENTRO'))
  rascunho.aoEditarCelula('datasTexto', eventoMock('datasTexto', '30/11/2026'))
  rascunho.aoEditarCelula('horarioTexto', eventoMock('horarioTexto', '08:00 ÀS 18:00'))
  rascunho.aoEditarCelula('naturezaId', eventoMock('naturezaId', 'natureza-1'))
  rascunho.aoEditarCelula('status', eventoMock('status', 'PENDENTE'))
}

function definirImpedimentosPrevistos(
  rascunho: RascunhoTabelaApi & { _impedimentosPrevistos: { value: readonly ImpedimentoPrevisto[] } },
  lista: readonly ImpedimentoPrevisto[],
): void {
  // Simula o estado que a prévia de conflitos escreve após a debounce.
  rascunho._impedimentosPrevistos.value = lista
}

describe('useRascunhoTabela — bloqueio por impedimento previsto', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
    usarAuthEquipe()
    ;(verificarConflitos as unknown as ReturnType<typeof vi.fn>).mockResolvedValue([])
  })

  it('bloqueia o salvamento quando há impedimentos previstos', async () => {
    const rascunho = montarRascunho()
    preencherCamposValidos(rascunho)

    const impedimento: ImpedimentoPrevisto = {
      motivo: 'OBRA NA LANCHONETE',
      inicio: '2026-11-30T11:00:00Z',
      fim: '2026-12-01T08:00:00Z',
    }
    definirImpedimentosPrevistos(rascunho, [impedimento])

    await rascunho.salvar()

    expect(criarEvento).not.toHaveBeenCalled()
    const visao = rascunho.visao.value!
    // A mensagem usa a prévia (mensagemImpedimentoPrevisto), não traduzirErroImpedimento
    expect(visao.erroImpedimento).toContain('Local bloqueado por impedimento ativo')
  })

  it('não bloqueia quando não há impedimentos previstos', async () => {
    const rascunho = montarRascunho()
    preencherCamposValidos(rascunho)

    definirImpedimentosPrevistos(rascunho, [])
    ;(criarEvento as unknown as ReturnType<typeof vi.fn>).mockResolvedValue('evento-1')

    await rascunho.salvar()

    expect(criarEvento).toHaveBeenCalled()
  })

  it('verifica conflitos pelo bairro, não pelo endereço', async () => {
    const rascunho = montarRascunho()
    preencherCamposValidos(rascunho)

    definirImpedimentosPrevistos(rascunho, [])
    ;(criarEvento as unknown as ReturnType<typeof vi.fn>).mockResolvedValue('evento-1')

    await rascunho.salvar()

    expect(verificarConflitos).toHaveBeenCalledWith('CENTRO', expect.any(Array), null)
    expect(verificarConflitos).not.toHaveBeenCalledWith(
      'RUA DESEMBARGADOR JOSÉ BATISTA DE MELO, 120',
      expect.any(Array),
      null,
    )
  })

  it('mantém os campos intactos e exibe erro quando o banco rejeita com IMPEDIMENTO', async () => {
    const rascunho = montarRascunho()
    preencherCamposValidos(rascunho)

    definirImpedimentosPrevistos(rascunho, [])
    const { ErroImpedimento } = await import('@/utils/impedimentos')
    ;(criarEvento as unknown as ReturnType<typeof vi.fn>).mockRejectedValue(
      new ErroImpedimento('IMPEDIMENTO|OBRA|30/11/2026 08:00|01/12/2026 18:00'),
    )

    await rascunho.salvar()

    const visao = rascunho.visao.value!
    expect(visao.erroImpedimento).toContain('local está impedido')
    expect(visao.salvando).toBe(false)
  })
})

describe('useRascunhoTabela — máscara da célula Horário', () => {
  it('insere ÀS após a primeira hora e rejeita uma entrada com data', () => {
    const rascunho = montarRascunho()
    rascunho.abrir()

    rascunho.aoEditarCelula('horarioTexto', eventoMock('horarioTexto', '1830'))
    expect(rascunho.visao.value?.campos.horarioTexto).toBe('18:30 ÀS ')

    rascunho.aoEditarCelula('horarioTexto', eventoMock('horarioTexto', '11/11/2026'))
    expect(rascunho.visao.value?.campos.horarioTexto).toBe('18:30 ÀS ')
  })
})

describe('useRascunhoTabela — perfil LEITURA', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
    usarAuthEquipe()
    useAuthStore().papel = 'LEITURA'
    ;(verificarConflitos as unknown as ReturnType<typeof vi.fn>).mockResolvedValue([])
  })

  it('não abre a linha de rascunho nem grava evento', async () => {
    const rascunho = montarRascunho()
    rascunho.abrir()
    expect(rascunho.ativo.value).toBe(false)

    preencherCamposValidos(rascunho)
    rascunho.aoEditarCelula('nomeEvento', eventoMock('nomeEvento', 'OUTRO NOME'))
    await rascunho.salvar()

    expect(rascunho.ativo.value).toBe(false)
    expect(criarEvento).not.toHaveBeenCalled()
  })
})