import { beforeEach, describe, expect, it, vi } from 'vitest'
import { supabase } from './supabase'
import {
  traduzirErroBanco,
  verificarConflitos,
  verificarImpedimentos,
  verificarLocaisParecidos,
} from './eventos-mutacoes'
import { ErroImpedimento } from '@/utils/impedimentos'

vi.mock('./supabase', () => ({ supabase: { rpc: vi.fn() } }))

const rpc = vi.mocked(supabase.rpc)

/** 1970-01-01 00:00 em Maceió até 01:00 (minutos absolutos). */
const PERIODO = { inicio: 0, fim: 60 } as const

describe('verificarConflitos', () => {
  beforeEach(() => {
    rpc.mockReset()
  })

  it('envia endereço, intervalos e evento ignorado à RPC', async () => {
    rpc.mockResolvedValue({ data: [], error: null } as never)
    await verificarConflitos('BURACO DA BRUXA', [PERIODO], 'evento-1')
    expect(rpc).toHaveBeenCalledWith('conflitos_previstos', {
      p_endereco: 'BURACO DA BRUXA',
      p_periodos: ['[1970-01-01T00:00:00-03:00,1970-01-01T01:00:00-03:00)'],
      p_ignorar: 'evento-1',
    }, { abortSignal: undefined })
  })

  it('mapeia as linhas devolvidas para o modelo da prévia', async () => {
    rpc.mockResolvedValue({
      data: [
        {
          evento_id: 'e1',
          numero_processo: '31/2026',
          nome_evento: 'BURACO DA BRUXA',
          status: 'PENDENTE',
          inicio: '2026-11-30T21:00:00Z',
          fim: '2026-12-01T08:00:00Z',
        },
      ],
      error: null,
    } as never)
    const lista = await verificarConflitos('BAR BURACO DA BRUXA', [PERIODO], null)
    expect(lista).toEqual([
      {
        eventoId: 'e1',
        numeroProcesso: '31/2026',
        nomeEvento: 'BURACO DA BRUXA',
        status: 'PENDENTE',
        inicio: 29_934_360,
        fim: 29_935_020,
      },
    ])
  })

  it('não chama a RPC sem endereço ou sem intervalo', async () => {
    await expect(verificarConflitos('   ', [PERIODO], null)).resolves.toEqual([])
    await expect(verificarConflitos('RUA X', [], null)).resolves.toEqual([])
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('verificarLocaisParecidos', () => {
  beforeEach(() => {
    rpc.mockReset()
  })

  it('consulta a RPC de locais parecidos e devolve o endereço encontrado', async () => {
    rpc.mockResolvedValue({
      data: [
        {
          evento_id: 'e1',
          numero_processo: '31/2026',
          nome_evento: 'BURACO DA BRUXA',
          status: 'PENDENTE',
          endereco: 'BAR BURACO DA BRUXA',
          inicio: '2026-11-30T21:00:00Z',
          fim: '2026-12-01T08:00:00Z',
        },
      ],
      error: null,
    } as never)

    const lista = await verificarLocaisParecidos('BURACO DA BRUXA', [PERIODO], null)

    expect(rpc).toHaveBeenCalledWith('locais_parecidos_previstos', {
      p_endereco: 'BURACO DA BRUXA',
      p_periodos: ['[1970-01-01T00:00:00-03:00,1970-01-01T01:00:00-03:00)'],
      p_ignorar: null,
    }, { abortSignal: undefined })
    expect(lista).toEqual([
      {
        eventoId: 'e1',
        numeroProcesso: '31/2026',
        nomeEvento: 'BURACO DA BRUXA',
        status: 'PENDENTE',
        endereco: 'BAR BURACO DA BRUXA',
        inicio: 29_934_360,
        fim: 29_935_020,
      },
    ])
  })
})

describe('verificarImpedimentos', () => {
  beforeEach(() => {
    rpc.mockReset()
  })

  it('consulta a prévia e devolve motivo e período', async () => {
    rpc.mockResolvedValue({
      data: [
        {
          motivo: 'OBRA NA LANCHONETE',
          inicio: '2026-11-30T11:00:00Z',
          fim: '2026-12-01T08:00:00Z',
        },
      ],
      error: null,
    } as never)

    const lista = await verificarImpedimentos('BURACO DA BRUXA', [PERIODO])

    expect(rpc).toHaveBeenCalledWith('impedimentos_previstos', {
      p_endereco: 'BURACO DA BRUXA',
      p_periodos: ['[1970-01-01T00:00:00-03:00,1970-01-01T01:00:00-03:00)'],
    }, { abortSignal: undefined })
    expect(lista).toEqual([
      {
        motivo: 'OBRA NA LANCHONETE',
        inicio: '2026-11-30T11:00:00Z',
        fim: '2026-12-01T08:00:00Z',
      },
    ])
  })

  it('nem chama a RPC sem endereço ou período', async () => {
    expect(await verificarImpedimentos('  ', [PERIODO])).toEqual([])
    expect(await verificarImpedimentos('BURACO DA BRUXA', [])).toEqual([])
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('traduzirErroBanco', () => {
  it('lança ErroImpedimento tipado para IMPEDIMENTO|...', () => {
    expect(() =>
      traduzirErroBanco('IMPEDIMENTO|OBRA|30/11/2026 08:00|01/12/2026 18:00'),
    ).toThrow(ErroImpedimento)
  })

  it('traduz os demais erros em texto administrativo', () => {
    expect(traduzirErroBanco('DATA_AUSENTE')).toBe('Informe ao menos uma data para o evento.')
    expect(
      traduzirErroBanco('duplicate key value violates unique constraint "eventos_numero_processo_key"'),
    ).toBe('Já existe um evento cadastrado com este número de processo.')
  })
})
