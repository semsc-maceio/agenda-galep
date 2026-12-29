import { describe, expect, it } from 'vitest'
import type { Evento, Ocorrencia, StatusEvento } from '@/types/evento'
import {
  construirCalendario,
  filtrarEventosPorVisualizacao,
  linhasDoDia,
  semanasDoMes,
} from './calendario'

function evento(
  id: string,
  status: StatusEvento = 'PENDENTE',
  campos: Partial<Evento> = {},
): Evento {
  return { id, status, naturezaId: '', ...campos } as unknown as Evento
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

describe('filtrarEventosPorVisualizacao', () => {
  const bloco = evento('bloco', 'PENDENTE', {
    nomeEvento: 'Bloco carnavalesco da orla',
    naturezaNome: 'Cultural',
  })

  it('mantém a agenda completa em Todos os eventos', () => {
    expect(filtrarEventosPorVisualizacao([bloco], 'todos')).toEqual([bloco])
  })

  it('identifica carnaval e São João por nome e natureza, sem cruzar categorias', () => {
    const saoJoao = evento('sao-joao', 'PENDENTE', {
      nomeEvento: 'Arraiá de São João',
      naturezaNome: 'Ação Cultural',
    })
    const blocoSemNaturezaFestiva = evento('bloco-outros', 'PENDENTE', {
      nomeEvento: 'Bloco de serviços',
      naturezaNome: 'Outros',
    })

    expect(filtrarEventosPorVisualizacao([bloco, saoJoao, blocoSemNaturezaFestiva], 'carnaval'))
      .toEqual([bloco])
    expect(filtrarEventosPorVisualizacao([bloco, saoJoao], 'sao-joao')).toEqual([saoJoao])
  })

  it('combina a natureza e o nome para shows e corridas', () => {
    const show = evento('show', 'PENDENTE', {
      nomeEvento: 'Show de verão',
      naturezaNome: 'Cultural',
    })
    const corrida = evento('corrida', 'PENDENTE', {
      nomeEvento: 'Corrida de rua',
      naturezaNome: 'Esportivo',
    })
    const showNaoCultural = evento('show-outros', 'PENDENTE', {
      nomeEvento: 'Show de serviços',
      naturezaNome: 'Outros',
    })

    expect(filtrarEventosPorVisualizacao([show, showNaoCultural], 'shows')).toEqual([show])
    expect(filtrarEventosPorVisualizacao([corrida], 'corridas')).toEqual([corrida])
  })

  it('reconhece Capelinha e Eventos Orla pelos dados de nome, natureza e local', () => {
    const capelinha = evento('capelinha', 'PENDENTE', {
      nomeEvento: 'Missa da Capelinha',
      naturezaNome: 'Religioso',
      endereco: 'Capelinha do Jaraguá',
    })
    const eventoOrla = evento('orla', 'PENDENTE', {
      nomeEvento: 'Ação de serviços',
      naturezaNome: 'Social',
      endereco: 'Avenida da orla de Pajuçara',
    })
    const eventoCentro = evento('centro', 'PENDENTE', {
      nomeEvento: 'Ação de serviços',
      naturezaNome: 'Social',
      endereco: 'Centro',
    })

    expect(filtrarEventosPorVisualizacao([capelinha, eventoCentro], 'capelinha')).toEqual([capelinha])
    expect(filtrarEventosPorVisualizacao([eventoOrla, eventoCentro], 'orla')).toEqual([eventoOrla])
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
