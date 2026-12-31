import { describe, expect, it } from 'vitest'
import { converterDashboard, converterDashboardTributario } from './dashboard'

describe('converterDashboard — relatório anual', () => {
  it('normaliza os novos KPIs e quebras', () => {
    const resultado = converterDashboard({
      geradoEm: '2026-12-31 10:00',
      hoje: '2026-12-31',
      kpis: {
        totalEventos: 2014,
        autorizados: 1182,
        semStatusInformado: 0,
        taxaAutorizacao: 58.7,
        publicoTotal: 100000,
        publicoMediano: 200,
        publicoInformado: 1704,
        antecedenciaMediaDias: 24.5,
        antecedenciaMedianaDias: 26,
        pedidosComAntecedencia: 2000,
        pedidosMenos7Dias: 250,
        percentualPedidosMenos7Dias: 12.5,
        pendentesTotal: 504,
        pendentesUrgentes7Dias: 22,
        pendentesVencidos: 482,
        irregulares: 76,
        percentualIrregulares: 3.8,
        indeferidos: 10,
        percentualIndeferidos: 0.5,
        grandePorte: 306,
        grandePortePercentual: 18,
        fimDeSemana: 1338,
        percentualFimDeSemana: 66.4,
        qualidadeDados: {
          informada: 605,
          estimada: 828,
          semInformacao: 581,
          semStatusInformado: 0,
        },
      },
      porMes: [{ mes: 2, total: 246 }],
      porDiaSemana: [{ diaSemana: 6, total: 731 }],
      porNatureza: [{ nome: 'Cultural', total: 306 }],
      topSolicitantes: [{ responsavel: 'FMAC', total: 111 }],
    })

    expect(resultado.kpis).toMatchObject({
      autorizados: 1182,
      taxaAutorizacao: 58.7,
      publicoMediano: 200,
      antecedenciaMedianaDias: 26,
      pedidosComAntecedencia: 2000,
      pedidosMenos7Dias: 250,
      percentualPedidosMenos7Dias: 12.5,
      pendentesTotal: 504,
      pendentesVencidos: 482,
      irregulares: 76,
      indeferidos: 10,
      grandePortePercentual: 18,
      fimDeSemana: 1338,
      percentualFimDeSemana: 66.4,
      qualidadeDados: {
        informada: 605,
        estimada: 828,
        semInformacao: 581,
        semStatusInformado: 0,
      },
    })
    expect(resultado.porMes).toHaveLength(12)
    expect(resultado.porMes[1]).toEqual({ mes: 2, total: 246 })
    expect(resultado.porDiaSemana).toHaveLength(7)
    expect(resultado.porDiaSemana[5]).toEqual({ diaSemana: 6, total: 731 })
    expect(resultado.porNatureza).toEqual([{ nome: 'Cultural', total: 306 }])
    expect(resultado.topSolicitantes).toEqual([{ responsavel: 'FMAC', total: 111 }])
  })

  it('preenche zeros quando a RPC ainda não retorna os novos campos', () => {
    const resultado = converterDashboard({
      kpis: { totalEventos: 0, publicoTotal: 0, publicoAutorizado: 0 },
    })

    expect(resultado.kpis.qualidadeDados).toEqual({
      informada: 0,
      estimada: 0,
      semInformacao: 0,
      semStatusInformado: 0,
    })
    expect(resultado.porMes).toHaveLength(12)
    expect(resultado.porMes.every((item) => item.total === 0)).toBe(true)
    expect(resultado.porDiaSemana).toHaveLength(7)
    expect(resultado.porDiaSemana.every((item) => item.total === 0)).toBe(true)
    expect(resultado.porNatureza).toEqual([])
    expect(resultado.topSolicitantes).toEqual([])
  })
})

describe('converterDashboardTributario — indicadores e alertas', () => {
  it('normaliza medianas, concentração, alertas e quebras', () => {
    const resultado = converterDashboardTributario({
      arrecadacaoTotal: 120000,
      arrecadacaoMedia: 1000,
      arrecadacaoMediana: 800,
      medianaPorTipo: { SOLO: 400, ISS: 200, PUBLICIDADE: 150, CAPELINHA: null },
      receitaPorPessoa: 2.5,
      publicoEstimadoTotal: 48000,
      receitaPorPessoaPorNatureza: [
        { nome: 'Cultural', valor: 60000, publico: 20000, receitaPorPessoa: 3 },
      ],
      concentracaoTop1BairroNome: 'PONTA VERDE',
      concentracaoTop1BairroPct: 32.5,
      concentracaoTop5BairrosPct: 78.4,
      concentracaoTop5BairrosValor: 94080,
      concentracaoTop10ContribuintesPct: 55,
      concentracaoTop10ContribuintesValor: 66000,
      concentracaoTop10IncluiNaoInformado: true,
      semTaxaLancada: { total: 12, pct: 15, grandePorteQtd: 4 },
      indicioTaxaNaoCobrada: { total: 7, interdicaoAtivaQtd: 3 },
      sazonalidadeTributaria: [{ mes: 3, valor: 9000 }],
      arrecadacaoPorNatureza: [
        { nome: 'Cultural', valor: 60000, pct: 50, eventosTributados: 10, ticketMedio: 6000 },
      ],
      arrecadacaoPorTipoEspaco: [
        { nome: 'ORLA', valor: 30000, pct: 25, totalEventos: 5 },
      ],
      bairros: [
        { chave: 'PONTA_VERDE', nome: 'Ponta Verde', eventosTributados: 5, valor: 39000, pct: 32.5 },
      ],
    })

    expect(resultado.arrecadacaoMediana).toBe(800)
    expect(resultado.medianaPorTipo).toEqual({
      SOLO: 400,
      ISS: 200,
      PUBLICIDADE: 150,
      CAPELINHA: null,
      COMERCIO_AMBULANTE: null,
    })
    expect(resultado.receitaPorPessoa).toBe(2.5)
    expect(resultado.concentracaoTop1BairroPct).toBe(32.5)
    expect(resultado.concentracaoTop10IncluiNaoInformado).toBe(true)
    expect(resultado.semTaxaLancada).toEqual({ total: 12, pct: 15, grandePorteQtd: 4 })
    expect(resultado.indicioTaxaNaoCobrada).toEqual({ total: 7, interdicaoAtivaQtd: 3 })
    expect(resultado.bairros[0]?.pct).toBe(32.5)
    expect(resultado.sazonalidadeTributaria).toHaveLength(12)
    expect(resultado.sazonalidadeTributaria[2]).toEqual({ mes: 3, valor: 9000 })
    expect(resultado.arrecadacaoPorNatureza[0]?.ticketMedio).toBe(6000)
    expect(resultado.arrecadacaoPorTipoEspaco[0]?.totalEventos).toBe(5)
  })

  it('usa fallbacks seguros quando a RPC ainda não retorna os novos campos', () => {
    const resultado = converterDashboardTributario({ totalEventos: 3 })

    expect(resultado.medianaPorTipo).toEqual({
      SOLO: null,
      ISS: null,
      PUBLICIDADE: null,
      CAPELINHA: null,
      COMERCIO_AMBULANTE: null,
    })
    expect(resultado.receitaPorPessoa).toBeNull()
    expect(resultado.semTaxaLancada).toEqual({ total: 0, pct: 0, grandePorteQtd: 0 })
    expect(resultado.indicioTaxaNaoCobrada).toEqual({ total: 0, interdicaoAtivaQtd: 0 })
    expect(resultado.sazonalidadeTributaria).toHaveLength(12)
    expect(resultado.sazonalidadeTributaria.every((item) => item.valor === 0)).toBe(true)
    expect(resultado.arrecadacaoPorNatureza).toEqual([])
    expect(resultado.arrecadacaoPorTipoEspaco).toEqual([])
    expect(resultado.concentracaoTop1BairroNome).toBe('—')
  })
})
