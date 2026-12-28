import { describe, expect, it } from 'vitest'
import {
  adicionarDias,
  calcularOcorrencias,
  calcularOcupacao,
  diasDaOcorrencia,
  diaSemana,
  eContinuacao,
  eBissexto,
  horarioDeTimestamps,
  instante,
  instanteDeTimestamp,
  instanteParaTimestamp,
  ocorreNoDia,
  ocorreNoMes,
  parseDataBR,
  parseDatas,
  parseHora,
  parseHorario,
  parseHorarioTexto,
  resolverDesmontagem,
  resolverMontagem,
  sobrepoe,
  validarExcecoes,
} from './datas'

const d = parseDataBR

describe('parseDataBR', () => {
  it('aceita dia/mês com um dígito e ano com quatro', () => {
    expect(d('1/1/2027')).toBe('2027-01-01')
    expect(d('19/01/2027')).toBe('2027-01-19')
  })

  it('rejeita ano com dois dígitos', () => {
    expect(d('19/01/27')).toBeNull()
  })

  it('rejeita datas inválidas', () => {
    expect(d('31/02/2027')).toBeNull()
    expect(d('32/01/2027')).toBeNull()
    expect(d('19/13/2027')).toBeNull()
    expect(d('')).toBeNull()
  })
})

describe('parseHora / parseHorario', () => {
  it('lê HH:MM', () => {
    expect(parseHora('22:00')).toBe(1320)
    expect(parseHora('9:05')).toBe(545)
    expect(parseHora('24:00')).toBeNull()
  })

  it('término anterior ao início indica o dia seguinte', () => {
    expect(parseHorario('22:00 ÀS 02:00')).toEqual({ inicio: 1320, fim: 1560 })
  })

  it('término igual ao início é inválido', () => {
    expect(parseHorario('18:00 ÀS 18:00')).toBeNull()
  })

  it('aceita formato simples no mesmo dia', () => {
    expect(parseHorario('18:00 ÀS 22:00')).toEqual({ inicio: 1080, fim: 1320 })
  })
})

describe('parseDatas', () => {
  it('lê lista separada por vírgula e "E"', () => {
    const r = parseDatas('07/11/2026, 14/11/2026 E 21/11/2026')
    expect(r.blocos).toHaveLength(3)
    expect(r.erros).toHaveLength(0)
  })

  it('lê intervalo com À', () => {
    const r = parseDatas('08/11/2026 À 28/11/2026')
    expect(r.blocos).toEqual([{ tipo: 'INTERVALO', inicio: '2026-11-08', fim: '2026-11-28' }])
  })

  it('lê combinação de intervalo e data isolada', () => {
    const r = parseDatas('01/11/2026 À 05/11/2026 E 12/11/2026')
    expect(r.blocos).toHaveLength(2)
    expect(r.blocos[0]).toEqual({ tipo: 'INTERVALO', inicio: '2026-11-01', fim: '2026-11-05' })
    expect(r.blocos[1]).toEqual({ tipo: 'UNICA', inicio: '2026-11-12', fim: '2026-11-12' })
  })

  it('data repetida é ignorada, com aviso', () => {
    const r = parseDatas('19/01/2027 E 19/01/2027')
    expect(r.blocos).toHaveLength(1)
    expect(r.avisos).toHaveLength(1)
  })

  it('intervalo com fim antes do início é erro', () => {
    expect(parseDatas('10/11/2026 À 08/11/2026').erros).toHaveLength(1)
  })

  it('mais de 366 dias é erro', () => {
    expect(parseDatas('01/01/2025 À 01/01/2027').erros).toHaveLength(1)
    expect(parseDatas('01/01/2026 À 01/01/2027').erros).toHaveLength(0)
  })

  it('data inválida é erro e não derruba as demais', () => {
    const r = parseDatas('32/01/2027, 02/02/2027')
    expect(r.erros).toHaveLength(1)
    expect(r.blocos).toHaveLength(1)
  })
})

describe('parseHorarioTexto', () => {
  it('horário padrão com exceção por data', () => {
    const r = parseHorarioTexto('18:00 ÀS 22:00; 21/11/2026: 14:00 ÀS 20:00')
    expect(r.padrao).toEqual({ inicio: 1080, fim: 1320 })
    expect(r.excecoes).toEqual([{ data: '2026-11-21', horario: { inicio: 840, fim: 1200 } }])
  })

  it('exceção por intervalo de datas', () => {
    const r = parseHorarioTexto('18:00 ÀS 22:00; 08/11/2026 À 10/11/2026: 10:00 ÀS 14:00')
    expect(r.excecoes).toHaveLength(3)
    expect(r.excecoes.map((e) => e.data)).toEqual(['2026-11-08', '2026-11-09', '2026-11-10'])
  })

  it('exceção para data fora das Datas é erro', () => {
    const blocos = parseDatas('07/11/2026 E 14/11/2026').blocos
    const excecoes = parseHorarioTexto('18:00 ÀS 22:00; 21/11/2026: 14:00 ÀS 20:00').excecoes
    expect(validarExcecoes(excecoes, blocos)).toHaveLength(1)
  })
})

describe('calcularOcorrencias', () => {
  it('todas as datas usam o horário padrão; a exceção altera só a sua data', () => {
    const blocos = parseDatas('07/11/2026, 14/11/2026 E 21/11/2026').blocos
    const parsed = parseHorarioTexto('18:00 ÀS 22:00; 21/11/2026: 14:00 ÀS 20:00')
    const r = calcularOcorrencias(blocos, parsed.padrao, parsed.excecoes)
    expect(r.ocorrencias).toHaveLength(3)
    expect(r.ocorrencias[0]?.horario).toEqual({ inicio: 1080, fim: 1320 })
    expect(r.ocorrencias[2]?.horario).toEqual({ inicio: 840, fim: 1200 })
    expect(r.erros).toHaveLength(0)
  })

  it('sem horário padrão, toda data precisa de horário próprio', () => {
    const blocos = parseDatas('07/11/2026 E 14/11/2026').blocos
    const r = calcularOcorrencias(blocos, null, [
      { data: '2026-11-07', horario: { inicio: 1080, fim: 1320 } },
    ])
    expect(r.erros).toHaveLength(1)
    expect(r.ocorrencias).toHaveLength(1)
  })
})

describe('resolução de montagem e desmontagem', () => {
  const ctx = {
    blocos: parseDatas('31/01/2027').blocos,
    padrao: parseHorario('22:00 ÀS 02:00'),
    excecoes: [],
  }

  it('desmontagem HH:MM após término que cruza a meia-noite cai no dia seguinte', () => {
    const r = resolverDesmontagem('04:00', ctx)
    expect(r.momento).toEqual({ texto: '04:00', informado: true, data: '2027-02-01', minutos: 240 })
  })

  it('montagem assumida é o início do evento', () => {
    const r = resolverMontagem('', ctx)
    expect(r.momento).toEqual({ texto: '', informado: false, data: '2027-01-31', minutos: 1320 })
  })

  it('montagem HH:MM antes do início vale no mesmo dia', () => {
    const r = resolverMontagem('14:00', ctx)
    expect(r.momento).toEqual({ texto: '14:00', informado: true, data: '2027-01-31', minutos: 840 })
  })

  it('montagem só com data usa o horário do início da primeira ocorrência', () => {
    const r = resolverMontagem('30/01/2027', ctx)
    expect(r.momento).toEqual({
      texto: '30/01/2027',
      informado: true,
      data: '2027-01-30',
      minutos: 1320,
    })
  })

  it('desmontagem só com data usa o horário do término da última ocorrência', () => {
    const r = resolverDesmontagem('01/02/2027', ctx)
    expect(r.momento).toEqual({
      texto: '01/02/2027',
      informado: true,
      data: '2027-02-01',
      minutos: 120,
    })
  })

  it('data isolada ainda respeita a ordem em relação ao evento', () => {
    expect(resolverMontagem('01/02/2027', ctx).erro).toContain('posterior')
    expect(resolverDesmontagem('31/01/2027', ctx).erro).toContain('anterior')
  })

  it('montagem posterior ao início é erro', () => {
    expect(resolverMontagem('31/01/2027 23:00', ctx).erro).toContain('posterior')
  })

  it('desmontagem anterior ao término é erro', () => {
    expect(resolverDesmontagem('31/01/2027 20:00', ctx).erro).toContain('anterior')
  })
})

describe('calcularOcupacao', () => {
  it('intervalo de datas ocupa sem interrupção', () => {
    const blocos = parseDatas('08/11/2026 À 28/11/2026').blocos
    const r = calcularOcupacao(blocos, parseHorario('18:00 ÀS 22:00'), [], '', '')
    expect(r.erros).toHaveLength(0)
    expect(r.intervalos).toHaveLength(1)
    const iv = r.intervalos[0]
    expect(iv).toEqual({
      inicio: instante('2026-11-08', 1080),
      fim: instante('2026-11-28', 1320),
    })
  })

  it('datas isoladas deixam o local livre entre elas', () => {
    const blocos = parseDatas('07/11/2026, 14/11/2026 E 21/11/2026').blocos
    const r = calcularOcupacao(blocos, parseHorario('18:00 ÀS 22:00'), [], '', '')
    expect(r.intervalos).toHaveLength(3)
    const [a, b, c] = r.intervalos
    expect(sobrepoe({ inicio: instante('2026-11-10', 1080), fim: instante('2026-11-10', 1200) }, a!)).toBe(false)
    expect(sobrepoe({ inicio: instante('2026-11-10', 1080), fim: instante('2026-11-10', 1200) }, b!)).toBe(false)
    expect(sobrepoe({ inicio: instante('2026-11-10', 1080), fim: instante('2026-11-10', 1200) }, c!)).toBe(false)
  })

  it('montagem estende o primeiro bloco e desmontagem o último', () => {
    const blocos = parseDatas('10/11/2026 À 12/11/2026').blocos
    const r = calcularOcupacao(blocos, parseHorario('18:00 ÀS 22:00'), [], '08:00', '23:00')
    const iv = r.intervalos[0]
    expect(iv?.inicio).toBe(instante('2026-11-10', 480))
    expect(iv?.fim).toBe(instante('2026-11-12', 1380))
  })

  it('evento 22:00 ÀS 02:00 conflita com outro que começa à 01:00 do dia seguinte', () => {
    const blocos = parseDatas('10/11/2026').blocos
    const r = calcularOcupacao(blocos, parseHorario('22:00 ÀS 02:00'), [], '', '')
    const iv = r.intervalos[0]
    const outro = {
      inicio: instante('2026-11-11', 60),
      fim: instante('2026-11-11', 300),
    }
    expect(sobrepoe(outro, iv!)).toBe(true)
  })
})

describe('presença em períodos', () => {
  const blocos = parseDatas('31/01/2027').blocos
  const padrao = parseHorario('22:00 ÀS 02:00')
  const { ocorrencias } = calcularOcorrencias(blocos, padrao, [])

  it('evento que cruza a meia-noite aparece nos dois dias e meses', () => {
    expect(ocorreNoMes(ocorrencias, 2027, 1)).toBe(true)
    expect(ocorreNoMes(ocorrencias, 2027, 2)).toBe(true)
    expect(ocorreNoDia(ocorrencias, '2027-01-31')).toBe(true)
    expect(ocorreNoDia(ocorrencias, '2027-02-01')).toBe(true)
    expect(eContinuacao(ocorrencias, '2027-02-01')).toBe(true)
    expect(eContinuacao(ocorrencias, '2027-01-31')).toBe(false)
  })

  it('diasDaOcorrencia cobre a continuação', () => {
    expect(diasDaOcorrencia(ocorrencias[0]!)).toEqual(['2027-01-31', '2027-02-01'])
  })

  it('término exatamente às 00:00 não invade o dia seguinte', () => {
    const o = { data: '2027-01-31', horario: { inicio: 1320, fim: 1440 } }
    expect(diasDaOcorrencia(o)).toEqual(['2027-01-31'])
    expect(ocorreNoDia([o], '2027-02-01')).toBe(false)
  })

  it('evento com datas em 07, 14 e 21/11 não aparece no dia 10', () => {
    const r = parseDatas('07/11/2026, 14/11/2026 E 21/11/2026')
    const o = calcularOcorrencias(r.blocos, parseHorario('18:00 ÀS 22:00'), []).ocorrencias
    expect(ocorreNoDia(o, '2026-11-10')).toBe(false)
    expect(ocorreNoMes(o, 2026, 11)).toBe(true)
  })
})

describe('auxiliares', () => {
  it('adicionarDias atravessa meses e anos', () => {
    expect(adicionarDias('2026-12-31', 1)).toBe('2027-01-01')
    expect(adicionarDias('2027-01-01', -1)).toBe('2026-12-31')
  })

  it('diaSemana: 19/01/2027 é terça-feira (2)', () => {
    expect(diaSemana('2027-01-19')).toBe(2)
    expect(diaSemana('1970-01-01')).toBe(4)
  })

  it('bissexto', () => {
    expect(eBissexto(2024)).toBe(true)
    expect(eBissexto(2027)).toBe(false)
    expect(eBissexto(1900)).toBe(false)
  })

  it('timestamp de Maceió preserva o instante na ida e na volta', () => {
    expect(instanteParaTimestamp(0)).toBe('1970-01-01T00:00:00-03:00')
    expect(instanteDeTimestamp('1970-01-01T00:00:00-03:00')).toBe(0)
    const i = instante('2026-11-20', 1080)
    expect(instanteParaTimestamp(i)).toBe('2026-11-20T18:00:00-03:00')
    expect(instanteDeTimestamp(instanteParaTimestamp(i))).toBe(i)
  })

  it('lê timestamptz em UTC de volta como minutos de Maceió', () => {
    // 18:00 em Maceió = 21:00 UTC.
    expect(instanteDeTimestamp('2026-11-20T21:00:00+00:00')).toBe(instante('2026-11-20', 1080))
    // Término após a meia-noite continua no dia seguinte.
    expect(instanteDeTimestamp('2026-11-21T02:00:00-03:00')).toBe(instante('2026-11-21', 120))
  })

  it('converte os timestamps da ocorrência para minutos do dia', () => {
    expect(
      horarioDeTimestamps(
        '2026-11-13',
        '2026-11-13T11:00:00+00:00',
        '2026-11-13T21:00:00+00:00',
      ),
    ).toEqual({ inicio: 480, fim: 1080 })
  })

  it('mantém o fim acima de 1440 quando a ocorrência cruza a meia-noite', () => {
    expect(
      horarioDeTimestamps(
        '2026-11-13',
        '2026-11-13T13:00:00-03:00',
        '2026-11-14T02:00:00-03:00',
      ),
    ).toEqual({ inicio: 780, fim: 1560 })
  })
})
