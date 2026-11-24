import { beforeEach, describe, expect, it, vi } from 'vitest'
import { supabase } from './supabase'
import { verificarConflitos, verificarLocaisParecidos } from './eventos-mutacoes'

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
    })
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
    })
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
