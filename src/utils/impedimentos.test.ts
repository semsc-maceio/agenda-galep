import { describe, expect, it } from 'vitest'
import {
  formatarPeriodoImpedimento,
  normalizarListaAdmin,
  paraDatetimeLocal,
  paraISODoDatetimeLocal,
  traduzirErroImpedimento,
  validarImpedimento,
} from './impedimentos'

describe('validarImpedimento', () => {
  it('aceita um impedimento válido', () => {
    expect(
      validarImpedimento({
        endereco: 'RUA DESEMBARGADOR JOSÉ BATISTA DE MELO, 120',
        motivo: 'OBRA',
        inicio: '2026-11-18T08:00',
        fim: '2026-11-18T18:00',
      }),
    ).toEqual([])
  })

  it('recusa campos vazios', () => {
    expect(validarImpedimento({ endereco: ' ', motivo: '', inicio: '', fim: '' })).toHaveLength(4)
  })

  it('recusa fim anterior ou igual ao início', () => {
    const erros = validarImpedimento({
      endereco: 'AVENIDA DUQUE DE CAXIAS, 100',
      motivo: 'OBRA',
      inicio: '2026-11-18T18:00',
      fim: '2026-11-18T08:00',
    })
    expect(erros).toHaveLength(1)
    expect(erros[0]).toContain('fim')
  })

  it('recusa data e hora inválidas', () => {
    const erros = validarImpedimento({
      endereco: 'AVENIDA DUQUE DE CAXIAS, 100',
      motivo: 'OBRA',
      inicio: 'não é data',
      fim: '2026-11-18T08:00',
    })
    expect(erros).toHaveLength(1)
  })
})

describe('paraISODoDatetimeLocal', () => {
  it('converte um datetime-local válido em ISO', () => {
    expect(paraISODoDatetimeLocal('2026-11-18T08:00')).toMatch(/^2026-11-18T/u)
  })

  it('devolve null para entrada vazia ou inválida', () => {
    expect(paraISODoDatetimeLocal('')).toBeNull()
    expect(paraISODoDatetimeLocal('xyz')).toBeNull()
  })
})

describe('paraDatetimeLocal', () => {
  it('faz a volta ISO → input datetime-local no fuso de America/Maceio', () => {
    const iso = '2026-11-18T11:00:00.000Z' // 08:00 em Maceió (UTC-3)
    expect(paraDatetimeLocal(iso)).toBe('2026-11-18T08:00')
  })

  it('devolve vazio para ISO inválido', () => {
    expect(paraDatetimeLocal('lixo')).toBe('')
  })
})

describe('formatarPeriodoImpedimento', () => {
  it('formata o período em pt-BR', () => {
    expect(
      formatarPeriodoImpedimento('2026-11-18T11:00:00.000Z', '2026-11-18T21:30:00.000Z'),
    ).toBe('18/11/2026 08:00 — 18/11/2026 18:30')
  })

  it('devolve vazio para datas inválidas', () => {
    expect(formatarPeriodoImpedimento('a', 'b')).toBe('')
  })
})

describe('traduzirErroImpedimento', () => {
  it('traduz a exceção IMPEDIMENTO|motivo|início|fim', () => {
    expect(traduzirErroImpedimento('IMPEDIMENTO|OBRA NA LANCHONETE|18/11/2026 08:00|18/11/2026 18:00')).toBe(
      'Não foi possível gravar: o local está impedido — OBRA NA LANCHONETE (de 18/11/2026 08:00 a 18/11/2026 18:00).',
    )
  })

  it('preserva barras verticais no motivo', () => {
    expect(traduzirErroImpedimento('IMPEDIMENTO|OBRA A|BALAÇO|18/11/2026 08:00|18/11/2026 18:00')).toContain(
      'OBRA A|BALAÇO',
    )
  })

  it('devolve null para outras mensagens', () => {
    expect(traduzirErroImpedimento('AUTORIZACAO_BLOQUEADA|123|EVENTO')).toBeNull()
    expect(traduzirErroImpedimento('HORARIO_AUSENTE')).toBeNull()
  })
})

describe('normalizarListaAdmin', () => {
  it('normaliza para caixa alta, remove vazios e duplicadas (ignorando acentos)', () => {
    expect(normalizarListaAdmin([' av ', 'AVENIDA', 'açude', 'ACUDE', '', '  '])).toEqual([
      'AV',
      'AVENIDA',
      'AÇUDE',
    ])
  })

  it('devolve vazio para entrada vazia', () => {
    expect(normalizarListaAdmin([])).toEqual([])
  })
})
