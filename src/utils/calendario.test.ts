import { describe, expect, it } from 'vitest'
import type { Evento, Ocorrencia, StatusEvento } from '@/types/evento'
import { construirCalendario, linhasDoDia, semanasDoMes } from './calendario'

function evento(id: string, status: StatusEvento = 'PENDENTE'): Evento {
  return { id, status } as unknown as Evento
}

function ocorrencia(data: string, inicio: number, fim: number): Ocorrencia {
  return { data, horario: { inicio, fim } }
}

function mapa(...pares: readonly (readonly [string, readonly Ocorrencia[]])[]): ReadonlyMap<string, readonly Ocorrencia[]> {
  return new Map(pares.map(([id, lista]) => [id, lista]))
}

describe('semanasDoMes', () => {
  it('cobre novembro de 2026 de domingo a sábado', () => {
    const semanas = semanasDoMes(2026, 11)
    expect(semanas).toHaveLength(5)
    expect(semanas[0]?.[0]).toBe('2026-11-01')
    expect(semanas[4]?.[6]).toBe('2026-12-05')
    for (const semana of semanas) expect(semana).toHaveLength(7)
  })

  it('inclui os dias dos meses vizinhos quando o mês não começa no domingo', () => {
    const semanas = semanasDoMes(2027, 2)
    expect(semanas[0]?.[0]).toBe('2027-01-31')
    expect(semanas[semanas.length - 1]?.[6]).toBe('2027-03-06')
  })
})

describe('construirCalendario', () => {
  it('marca o dia seguinte de um evento que cruza a meia-noite como continuação', () => {
    const a = evento('a')
    const calendario = construirCalendario(
      2026,
      11,
      [a],
      mapa(['a', [ocorrencia('2026-11-01', 1320, 1560)]]),
    )
    const primeiro = calendario.resumos.get('2026-11-01')
    const segundo = calendario.resumos.get('2026-11-02')
    expect(primeiro?.total).toBe(1)
    expect(primeiro?.continuacao).toBe(false)
    expect(segundo?.total).toBe(1)
    expect(segundo?.continuacao).toBe(true)
  })

  it('conta um evento uma única vez mesmo com duas ocorrências no mesmo dia', () => {
    const a = evento('a')
    const calendario = construirCalendario(
      2026,
      11,
      [a],
      mapa([
        'a',
        [
          ocorrencia('2026-11-10', 1320, 1560),
          ocorrencia('2026-11-11', 1320, 1560),
        ],
      ]),
    )
    expect(calendario.resumos.get('2026-11-11')?.total).toBe(1)
    expect(calendario.resumos.get('2026-11-11')?.continuacao).toBe(true)
  })

  it('mostra até três status e soma o excedente em "+N"', () => {
    const eventos = [
      evento('p', 'IRREGULAR'),
      evento('a', 'AUTORIZADO'),
      evento('i', 'INDEFERIDO'),
      evento('d', 'DESISTENTE'),
    ]
    const ocorrencias = new Map<string, readonly Ocorrencia[]>(
      eventos.map((e) => [e.id, [ocorrencia('2026-11-10', 480, 720)]]),
    )
    const resumo = construirCalendario(2026, 11, eventos, ocorrencias).resumos.get('2026-11-10')
    expect(resumo?.total).toBe(4)
    expect(resumo?.marcadores.map((m) => m.status)).toEqual([
      'AUTORIZADO',
      'INDEFERIDO',
      'DESISTENTE',
    ])
    expect(resumo?.statusesExtras).toBe(1)
  })

  it('não mostra eventos em dias sem ocorrência', () => {
    const a = evento('a')
    const calendario = construirCalendario(
      2026,
      11,
      [a],
      mapa(['a', [ocorrencia('2026-11-07', 480, 720)]]),
    )
    expect(calendario.resumos.get('2026-11-06')?.total).toBe(0)
    expect(calendario.resumos.get('2026-11-07')?.total).toBe(1)
    expect(calendario.resumos.get('2026-11-08')?.total).toBe(0)
  })
})

describe('linhasDoDia', () => {
  it('marca a continuação de um evento que começou no dia anterior', () => {
    const a = evento('a')
    const linhas = linhasDoDia(
      [a],
      mapa(['a', [ocorrencia('2026-11-01', 1320, 1560)]]),
      '2026-11-02',
    )
    expect(linhas).toHaveLength(1)
    expect(linhas[0]?.indicadores.map((i) => i.tipo)).toContain('CONTINUACAO')
    expect(linhas[0]?.valorData).toBeTypeOf('number')
  })

  it('avisa quando o evento continua para o dia seguinte', () => {
    const a = evento('a')
    const linhas = linhasDoDia(
      [a],
      mapa(['a', [ocorrencia('2026-11-01', 1320, 1560)]]),
      '2026-11-01',
    )
    expect(linhas[0]?.indicadores.map((i) => i.tipo)).toContain('CONTINUA_EM')
  })

  it('conta as datas do evento no mês e ignora as de outros meses', () => {
    const a = evento('a')
    const linhas = linhasDoDia(
      [a],
      mapa([
        'a',
        [
          ocorrencia('2026-11-03', 480, 720),
          ocorrencia('2026-11-05', 480, 720),
          ocorrencia('2026-12-01', 480, 720),
        ],
      ]),
      '2026-11-03',
    )
    expect(linhas[0]?.indicadores.map((i) => i.tipo)).toContain('N_DATAS')
    expect(linhas[0]?.indicadores.some((i) => i.texto.includes('2 datas'))).toBe(true)
  })
})
