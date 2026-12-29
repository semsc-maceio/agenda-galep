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
      nomeEvento: 'Festejos Juninos da comunidade',
      naturezaNome: 'Cultural',
      primeiraData: '2026-06-15',
    })
    const bloco = evento('bloco', 'PENDENTE', {
      nomeEvento: 'Bloco da Virada',
      naturezaNome: 'Carnavalesco',
    })
    const forroNaFolia = evento('forro-folia', 'PENDENTE', {
      nomeEvento: 'Bloco Forrozeiros na Folia',
      naturezaNome: 'Cultural',
      primeiraData: '2026-06-15',
    })

    expect(filtrarEventosPorVisualizacao([bloco, saoJoao, forroNaFolia], 'carnaval'))
      .toEqual([bloco, forroNaFolia])
    expect(filtrarEventosPorVisualizacao([bloco, saoJoao, forroNaFolia], 'sao-joao'))
      .toEqual([saoJoao])
  })

  it('identifica shows pelo nome com apoio da natureza e corridas mesmo sem natureza Corrida', () => {
    const show = evento('show', 'PENDENTE', {
      nomeEvento: 'Maceió Reggae Festival',
      naturezaNome: 'Cultural',
    })
    const showSemNaturezaCultural = evento('show-outros', 'PENDENTE', {
      nomeEvento: 'DJ na Orla',
      naturezaNome: 'Outros',
    })
    const festaReligiosa = evento('festa-religiosa', 'PENDENTE', {
      nomeEvento: 'Festa do Padroeiro',
      naturezaNome: 'Cultural',
    })
    const corridaPorNome = evento('corrida-nome', 'PENDENTE', {
      nomeEvento: 'Corrida 10 Milhas',
      naturezaNome: 'Outros',
    })
    const corridaPorNatureza = evento('corrida-natureza', 'PENDENTE', {
      nomeEvento: 'Ativa Run',
      naturezaNome: 'Corrida',
    })
    const nomeComSubstringRun = evento('sem-corrida', 'PENDENTE', {
      nomeEvento: 'Bruno na praça',
      naturezaNome: 'Outros',
    })
    const eventoNaoMusical = evento('nao-show', 'PENDENTE', {
      nomeEvento: 'Festa do Padroeiro',
      naturezaNome: 'Religioso',
    })

    expect(filtrarEventosPorVisualizacao([show, showSemNaturezaCultural, eventoNaoMusical], 'shows'))
      .toEqual([show, showSemNaturezaCultural])
    expect(filtrarEventosPorVisualizacao([festaReligiosa], 'shows')).toEqual([])
    expect(filtrarEventosPorVisualizacao(
      [corridaPorNome, corridaPorNatureza, nomeComSubstringRun],
      'corridas',
    ))
      .toEqual([corridaPorNome, corridaPorNatureza])
  })

  it('reconhece agendamentos da Capelinha mesmo sem natureza/status e filtra a Orla pela localização', () => {
    const capelinha = evento('capelinha', 'PENDENTE', {
      nomeEvento: 'Agendamento Capelinha do Jaraguá - 16:00 às 18:00',
      naturezaNome: 'Não classificado',
      endereco: 'Capelinha do Jaraguá',
    })
    const capelinhaPorLocal = evento('13000.124543.2026', 'PENDENTE', {
      numeroProcesso: '13000.124543.2026',
      nomeEvento: '13000.124543.2026',
      naturezaNome: 'Não classificado',
      bairroNome: 'Jaraguá',
      endereco: 'Capelinha do Jaraguá',
    })
    const capelinhaPorNatureza = evento('capelinha-natureza', 'PENDENTE', {
      nomeEvento: 'Agendamento 16:00 às 18:00',
      naturezaNome: 'Capelinha',
      bairroNome: 'Jaraguá',
    })
    const outroEventoNoJaragua = evento('jaragua', 'PENDENTE', {
      nomeEvento: 'Atividade no bairro',
      naturezaNome: 'Não classificado',
      bairroNome: 'Jaraguá',
      endereco: 'Praça Dois Leões',
    })
    const eventoOrla = evento('orla', 'PENDENTE', {
      nomeEvento: 'Corrida ABYS',
      naturezaNome: 'Corrida',
      bairroNome: 'Pajuçara',
      endereco: 'Avenida Doutor Antônio Gouveia',
    })
    const eventoCentro = evento('centro', 'PENDENTE', {
      nomeEvento: 'Ação de serviços',
      naturezaNome: 'Social',
      bairroNome: 'Centro',
      endereco: 'Centro',
    })

    expect(filtrarEventosPorVisualizacao(
      [capelinha, capelinhaPorLocal, capelinhaPorNatureza, outroEventoNoJaragua, eventoCentro],
      'capelinha',
    )).toEqual([capelinha, capelinhaPorLocal, capelinhaPorNatureza])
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
