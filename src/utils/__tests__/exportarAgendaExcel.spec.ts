import { describe, expect, it } from 'vitest'
import type * as ExcelJS from 'exceljs'
import type { Evento } from '@/types/evento'
import {
  COLUNAS_EXPORTACAO,
  HIERARQUIA_SEMSC,
  datasFimDeSemana,
  montarLinhasExportacao,
  nomeArquivoPlanilha,
  periodoDosEventos,
} from '../agenda-exportacao'
import { gerarPlanilhaAgenda } from '../exportarAgendaExcel'

function evento(alteracoes: Partial<Evento> = {}): Evento {
  const base = {
    id: 'e1',
    numeroProcesso: 'SEMSC 001/2026',
    solicitacao: '2026-11-02',
    nomeEvento: 'FESTA DA COMUNIDADE',
    responsavel: 'MARIA SOUZA',
    endereco: 'RUA A, 10',
    bairroTexto: 'CENTRO',
    bairroId: null,
    bairroNome: 'CENTRO',
    montagemTexto: '04/11/2026 08:00',
    montagem: {
      texto: '04/11/2026 08:00',
      informado: true,
      data: '2026-11-04',
      minutos: 480,
    },
    datasTexto: '05/11/2026',
    blocosDatas: [{ tipo: 'UNICA', inicio: '2026-11-05', fim: '2026-11-05' }],
    horarioTexto: '10:00H ÀS 22:00H',
    horarioPadrao: { inicio: 600, fim: 1320 },
    excecoesHorario: [],
    desmontagemTexto: '06/11/2026 02:00',
    desmontagem: {
      texto: '06/11/2026 02:00',
      informado: true,
      data: '2026-11-06',
      minutos: 120,
    },
    naturezaId: 'natureza-1',
    naturezaNome: 'SHOW',
    tipoEspacoId: null,
    tipoEspacoNome: 'OUTROS',
    localChave: 'RUA A 10',
    grandePorte: true,
    publicoEstimado: 900,
    status: 'AUTORIZADO',
    observacoes: '',
    buscaTexto: '',
    primeiraData: '2026-11-05',
    auditoria: {
      criadoPor: '',
      criadoEm: '2026-11-01T10:00:00Z',
      atualizadoPor: '',
      atualizadoEm: '2026-11-01T10:00:00Z',
    },
  }
  return { ...base, ...alteracoes } as Evento
}

describe('montarLinhasExportacao', () => {
  it('mapeia as 13 colunas oficiais na ordem da planilha', () => {
    const [linha] = montarLinhasExportacao([evento()])
    expect(linha).toBeDefined()
    expect(linha).toMatchObject({
      numeroProcesso: 'SEMSC 001/2026',
      solicitacao: '02/11/2026',
      nomeEvento: 'FESTA DA COMUNIDADE',
      responsavel: 'MARIA SOUZA',
      endereco: 'RUA A, 10',
      bairro: 'CENTRO',
      montagem: '04/11/2026 08:00',
      data: '05/11/2026',
      horario: '10:00H ÀS 22:00H',
      desmontagem: '06/11/2026 02:00',
      publico: '900 PESSOAS',
      natureza: 'SHOW',
      status: 'Autorizado',
    })
    expect(COLUNAS_EXPORTACAO).toHaveLength(13)
  })

  it('omite montagem/desmontagem não informadas e público vazio', () => {
    const [linha] = montarLinhasExportacao([
      evento({
        montagem: { ...evento().montagem, informado: false },
        desmontagem: { ...evento().desmontagem, informado: false },
        publicoEstimado: null,
      }),
    ])
    expect(linha?.montagem).toBe('')
    expect(linha?.desmontagem).toBe('')
    expect(linha?.publico).toBe('')
  })

  it('ordena cronologicamente por data e horário', () => {
    const linhas = montarLinhasExportacao([
      evento({ id: 'tarde', numeroProcesso: '003/2026', primeiraData: '2026-11-05', horarioPadrao: { inicio: 1200, fim: 1320 } }),
      evento({ id: 'depois', numeroProcesso: '002/2026', primeiraData: '2026-11-20' }),
      evento({ id: 'manha', numeroProcesso: '001/2026', primeiraData: '2026-11-05', horarioPadrao: { inicio: 600, fim: 720 } }),
    ])
    expect(linhas.map((linha) => linha.numeroProcesso)).toEqual([
      '001/2026',
      '003/2026',
      '002/2026',
    ])
  })

  it('usa bairroTexto e mantém o nome da natureza em caixa alta', () => {
    const [linha] = montarLinhasExportacao([
      evento({ bairroTexto: 'POÇO', bairroNome: 'POCO', naturezaNome: 'Cultural' }),
    ])
    expect(linha?.bairro).toBe('POÇO')
    expect(linha?.natureza).toBe('CULTURAL')
  })
})

describe('período e nome do arquivo', () => {
  it('monta o sub-banner com um mês', () => {
    expect(periodoDosEventos([evento()])).toBe('NOVEMBRO 2026')
    expect(nomeArquivoPlanilha([evento()])).toBe('AGENDAMENTO_EVENTOS_NOVEMBRO_2026.xlsx')
  })

  it('mostra somente os meses extremos mesmo com intermediários e virada de ano', () => {
    expect(
      periodoDosEventos([
        evento({
          id: 'a',
          primeiraData: '2026-11-05',
          blocosDatas: [{ tipo: 'UNICA', inicio: '2026-11-05', fim: '2026-11-05' }],
        }),
        evento({
          id: 'b',
          primeiraData: '2026-12-10',
          blocosDatas: [{ tipo: 'UNICA', inicio: '2026-12-10', fim: '2026-12-10' }],
        }),
        evento({
          id: 'c',
          primeiraData: '2027-02-10',
          blocosDatas: [{ tipo: 'UNICA', inicio: '2027-02-10', fim: '2027-02-10' }],
        }),
      ]),
    ).toBe('NOVEMBRO 2026 - FEVEREIRO 2027')
  })

  it('mostra a virada de ano e meses extremos sem listar os intermediários', () => {
    expect(
      periodoDosEventos([
        evento({
          id: 'a',
          primeiraData: '2026-12-05',
          blocosDatas: [{ tipo: 'UNICA', inicio: '2026-12-05', fim: '2026-12-05' }],
        }),
        evento({
          id: 'b',
          primeiraData: '2027-01-10',
          blocosDatas: [{ tipo: 'UNICA', inicio: '2027-01-10', fim: '2027-01-10' }],
        }),
      ]),
    ).toBe('DEZEMBRO 2026 - JANEIRO 2027')
  })

  it('mostra apenas os extremos quando há meses intermediários', () => {
    expect(
      periodoDosEventos([
        evento({
          id: 'a',
          primeiraData: '2026-02-05',
          blocosDatas: [{ tipo: 'UNICA', inicio: '2026-02-05', fim: '2026-02-05' }],
        }),
        evento({
          id: 'b',
          primeiraData: '2026-04-10',
          blocosDatas: [{ tipo: 'UNICA', inicio: '2026-04-10', fim: '2026-04-10' }],
        }),
      ]),
    ).toBe('FEVEREIRO - ABRIL 2026')
  })

  it('prioriza o intervalo informado no modal sobre as datas dos eventos', () => {
    expect(
      periodoDosEventos([evento()], {
        inicio: '2026-12-28',
        fim: '2027-01-04',
      }),
    ).toBe('DEZEMBRO 2026 - JANEIRO 2027')
  })
})

describe('gerarPlanilhaAgenda', () => {
  it('gera o workbook com cabeçalho, banner e DATA amarela', async () => {
    const planilha = await gerarPlanilhaAgenda([evento()])
    const ExcelJSModulo = await import('exceljs')
    const biblioteca =
      (ExcelJSModulo as unknown as { default?: typeof ExcelJSModulo }).default ?? ExcelJSModulo
    const workbook = new biblioteca.Workbook()
    await workbook.xlsx.load(planilha.conteudo as unknown as ExcelJS.Buffer)
    const ws = workbook.getWorksheet('Agenda')
    expect(ws).toBeDefined()
    if (ws === undefined) return

    // Cabeçalho institucional nas linhas 1–4, uma linha por órgão.
    HIERARQUIA_SEMSC.forEach((texto, indice) => {
      expect(ws.getCell(indice + 1, 1).value).toBe(texto)
    })
    expect(ws.getCell('A1').font?.bold).toBe(true)
    expect(ws.getCell('A2').font?.bold ?? false).toBe(false)
    const merges = ws.model.merges ?? []
    for (let linha = 1; linha <= 4; linha += 1) {
      expect(merges).toContain(`A${linha}:M${linha}`)
    }

    // Banner, período e colunas deslocados para 5, 6 e 7; dados na 8.
    expect(ws.getCell('A5').value).toBe('AGENDAMENTO DE EVENTOS')
    expect(ws.getCell('A6').value).toBe('NOVEMBRO 2026')
    expect(COLUNAS_EXPORTACAO.map((_, i) => ws.getCell(7, i + 1).value)).toEqual([
      ...COLUNAS_EXPORTACAO,
    ])
    expect(ws.getCell(8, 1).value).toBe('SEMSC 001/2026')

    const celulaData = ws.getCell('H8')
    expect(celulaData.value).toBe('05/11/2026')
    expect(celulaData.fill).toMatchObject({
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFFFFF00' },
    })
    expect(celulaData.font?.bold).toBe(true)

    expect(planilha.nomeArquivo).toBe('AGENDAMENTO_EVENTOS_NOVEMBRO_2026.xlsx')
  })

  it('usa o intervalo escolhido no modal para o título e o nome do arquivo', async () => {
    const planilha = await gerarPlanilhaAgenda([evento()], {
      inicio: '2026-12-28',
      fim: '2027-01-04',
    })
    const ExcelJSModulo = await import('exceljs')
    const biblioteca =
      (ExcelJSModulo as unknown as { default?: typeof ExcelJSModulo }).default ?? ExcelJSModulo
    const workbook = new biblioteca.Workbook()
    await workbook.xlsx.load(planilha.conteudo as unknown as ExcelJS.Buffer)

    expect(workbook.getWorksheet('Agenda')?.getCell('A6').value).toBe(
      'DEZEMBRO 2026 - JANEIRO 2027',
    )
    expect(planilha.nomeArquivo).toBe(
      'AGENDAMENTO_EVENTOS_DEZEMBRO_2026_JANEIRO_2027.xlsx',
    )
  })

  it('configura a impressão em A4 paisagem repetindo as linhas 1–7', async () => {
    const planilha = await gerarPlanilhaAgenda([evento()])
    const ExcelJSModulo = await import('exceljs')
    const biblioteca =
      (ExcelJSModulo as unknown as { default?: typeof ExcelJSModulo }).default ?? ExcelJSModulo
    const workbook = new biblioteca.Workbook()
    await workbook.xlsx.load(planilha.conteudo as unknown as ExcelJS.Buffer)
    const ws = workbook.getWorksheet('Agenda')
    expect(ws).toBeDefined()
    if (ws === undefined) return

    expect(ws.pageSetup.orientation).toBe('landscape')
    expect(ws.pageSetup.fitToWidth).toBe(1)
    expect(ws.pageSetup.fitToHeight).toBe(0)
    expect(ws.pageSetup.printTitlesRow).toBe('1:7')
  })
})

describe('datasFimDeSemana', () => {
  it('na sexta retorna sex, sáb e dom', () => {
    expect(datasFimDeSemana('2026-11-27')).toEqual([
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
    ])
  })

  it('no sábado e no domingo mantém o fim de semana em curso', () => {
    expect(datasFimDeSemana('2026-11-28')).toEqual([
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
    ])
    expect(datasFimDeSemana('2026-11-29')).toEqual([
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
    ])
  })

  it('na segunda aponta para o próximo fim de semana', () => {
    expect(datasFimDeSemana('2026-11-30')).toEqual([
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ])
  })
})
