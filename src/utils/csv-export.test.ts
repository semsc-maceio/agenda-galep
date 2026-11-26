import { describe, expect, it } from 'vitest'
import {
  escaparCampoCsv,
  montarLinhasCsvRejeitadas,
  neutralizarFormulaCsv,
  sanitizarMotivoImportacao,
} from './csv-export'

describe('neutralizarFormulaCsv', () => {
  it.each(['=SUM(A1)', '+1+1', '-2+3', '@usuario', '\tvalor', '\rvalor'])(
    'prefixa com apóstrofo a fórmula %s',
    (valor) => {
      expect(neutralizarFormulaCsv(valor)).toBe(`'${valor}`)
    },
  )

  it('mantém texto comum intacto', () => {
    expect(neutralizarFormulaCsv('RUA DESEMBARGADOR JOSÉ BATISTA DE MELO, 120')).toBe(
      'RUA DESEMBARGADOR JOSÉ BATISTA DE MELO, 120',
    )
  })
})

describe('escaparCampoCsv', () => {
  it('aspas campos com separador, aspas e quebras', () => {
    expect(escaparCampoCsv('a;b')).toBe('"a;b"')
    expect(escaparCampoCsv('diz "oi"')).toBe('"diz ""oi"""')
    expect(escaparCampoCsv('linha\noutra')).toBe('"linha\noutra"')
  })

  it('neutraliza antes de escapar', () => {
    expect(escaparCampoCsv('=1;2')).toBe(`"'=1;2"`)
  })
})

describe('sanitizarMotivoImportacao', () => {
  it('traduz o impedimento do banco', () => {
    const motivo = sanitizarMotivoImportacao(
      'IMPEDIMENTO|OBRA NA LANCHONETE|18/11/2026 08:00|18/11/2026 18:00',
    )
    expect(motivo).toContain('local está impedido')
    expect(motivo).toContain('OBRA NA LANCHONETE')
    expect(motivo).not.toContain('IMPEDIMENTO|')
  })

  it('troca detalhes técnicos do Postgres por mensagem administrativa', () => {
    expect(
      sanitizarMotivoImportacao(
        'duplicate key value violates unique constraint "eventos_numero_processo_key"',
      ),
    ).toBe('Já existe um evento cadastrado com este número de processo.')
    expect(
      sanitizarMotivoImportacao('insert or update on table "eventos" violates foreign key constraint'),
    ).toBe('Registro recusado pelo banco. Confira os dados e tente novamente.')
    expect(
      sanitizarMotivoImportacao('null value in column "solicitacao" violates not-null constraint'),
    ).toBe('Registro recusado pelo banco. Confira os dados e tente novamente.')
    expect(sanitizarMotivoImportacao('new row violates row-level security policy')).toBe(
      'Registro recusado pelo banco. Confira os dados e tente novamente.',
    )
  })

  it('preserva mensagens de validação administrativas', () => {
    expect(sanitizarMotivoImportacao('Data inválida no campo DATAS.')).toBe(
      'Data inválida no campo DATAS.',
    )
  })

  it('usa texto padrão para motivo vazio', () => {
    expect(sanitizarMotivoImportacao('   ')).toBe('Linha recusada. Confira os dados.')
  })
})

describe('montarLinhasCsvRejeitadas', () => {
  it('acrescenta MOTIVO, sanitiza e neutraliza fórmulas', () => {
    const linhas = montarLinhasCsvRejeitadas({
      cabecalho: ['PROCESSO', 'NOME'],
      separador: ';',
      linhasBrutas: [
        ['31/2026', '=HYPERLINK("http://malicioso")'],
        ['32/2026', 'EVENTO OK'],
      ],
      motivosPorLinha: new Map([
        [2, 'duplicate key value violates unique constraint "x"'],
        [3, 'Data inválida.'],
      ]),
    })

    expect(linhas[0]).toBe('PROCESSO;NOME;MOTIVO')
    expect(linhas[1]).toContain("'=HYPERLINK")
    expect(linhas[1]).toContain('Já existe um evento cadastrado com este número de processo.')
    expect(linhas[2]).toBe('32/2026;EVENTO OK;Data inválida.')
  })

  it('ignora motivos de linhas que não existem no arquivo', () => {
    const linhas = montarLinhasCsvRejeitadas({
      cabecalho: ['PROCESSO'],
      separador: ';',
      linhasBrutas: [],
      motivosPorLinha: new Map([[9, 'motivo']]),
    })
    expect(linhas).toHaveLength(1)
  })
})
