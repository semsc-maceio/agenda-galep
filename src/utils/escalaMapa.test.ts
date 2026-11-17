import { describe, expect, it } from 'vitest'
import { corDaContagem, faixasRelativas, indiceFaixa, RAMPA_CORES } from './escalaMapa'

describe('faixasRelativas', () => {
  it('sem eventos devolve uma única faixa neutra', () => {
    const faixas = faixasRelativas(0)
    expect(faixas).toHaveLength(1)
    expect(faixas[0]).toMatchObject({ rotulo: '0', min: 0, max: Number.POSITIVE_INFINITY })
    expect(faixas[0]?.cor).toBe(RAMPA_CORES[0])
  })

  it('máximo pequeno (<= 8) gera faixas de largura 1 mais a faixa final', () => {
    const faixas = faixasRelativas(3)
    expect(faixas).toHaveLength(3)
    expect(faixas[0]?.rotulo).toBe('0')
    expect(faixas[1]?.rotulo).toBe('1')
    expect(faixas[2]?.rotulo).toBe('2+')
    expect(faixas[2]?.max).toBe(Number.POSITIVE_INFINITY)
    expect(indiceFaixa(3, faixas)).toBe(2)
  })

  it('máximo 1 devolve uma única faixa cobrindo o valor', () => {
    const faixas = faixasRelativas(1)
    expect(faixas).toHaveLength(1)
    expect(faixas[0]?.rotulo).toBe('0+')
    expect(faixas[0]?.max).toBe(Number.POSITIVE_INFINITY)
    expect(indiceFaixa(1, faixas)).toBe(0)
  })

  it('mantém no máximo 8 faixas e cobre [0, máximo]', () => {
    for (const maximo of [1, 2, 3, 5, 8, 9, 14, 17, 33, 59, 100, 137, 500, 1000, 12345]) {
      const faixas = faixasRelativas(maximo)
      expect(faixas.length).toBeLessThanOrEqual(8)
      expect(faixas.length).toBeGreaterThanOrEqual(1)
      expect(faixas[0]?.min).toBe(0)
      expect(faixas[faixas.length - 1]?.max).toBe(Number.POSITIVE_INFINITY)
      expect(faixas[faixas.length - 1]?.rotulo.endsWith('+')).toBe(true)
      for (let i = 1; i < faixas.length; i += 1) {
        expect(faixas[i]?.min).toBe(faixas[i - 1]?.max)
      }
      expect(indiceFaixa(maximo, faixas)).toBe(faixas.length - 1)
    }
  })

  it('carrega de ponta a ponta a rampa verde → vermelho', () => {
    const faixas = faixasRelativas(100)
    expect(faixas[0]?.cor).toBe('#addd8e')
    expect(faixas[faixas.length - 1]?.cor).toBe('#a50026')
  })

  it('cores são únicas dentro da escala', () => {
    const faixas = faixasRelativas(59)
    expect(new Set(faixas.map((f) => f.cor)).size).toBe(faixas.length)
  })
})

describe('indiceFaixa', () => {
  const faixas = faixasRelativas(14)

  it('contagens nas fronteiras caem na faixa certa', () => {
    expect(indiceFaixa(0, faixas)).toBe(0)
    expect(indiceFaixa(1, faixas)).toBe(0)
    expect(indiceFaixa(2, faixas)).toBe(1)
    expect(indiceFaixa(13, faixas)).toBe(faixas.length - 1)
    expect(indiceFaixa(14, faixas)).toBe(faixas.length - 1)
    expect(indiceFaixa(10_000, faixas)).toBe(faixas.length - 1)
    expect(indiceFaixa(Number.POSITIVE_INFINITY, faixas)).toBe(faixas.length - 1)
  })

  it('toda contagem entre 0 e o máximo cai em alguma faixa', () => {
    for (let total = 0; total <= 14; total += 1) {
      const indice = indiceFaixa(total, faixas)
      expect(indice).toBeGreaterThanOrEqual(0)
      expect(indice).toBeLessThan(faixas.length)
    }
  })

  it('valores negativos e NaN caem na faixa 0', () => {
    expect(indiceFaixa(-10, faixas)).toBe(0)
    expect(indiceFaixa(Number.NaN, faixas)).toBe(0)
  })
})

describe('corDaContagem', () => {
  it('devolve as cores das faixas nas pontas da rampa', () => {
    const faixas = faixasRelativas(14)
    expect(corDaContagem(0, faixas)).toBe(faixas[0]?.cor)
    expect(corDaContagem(14, faixas)).toBe(faixas[faixas.length - 1]?.cor)
  })

  it('escala sem eventos pinta tudo com a faixa neutra', () => {
    expect(corDaContagem(0, faixasRelativas(0))).toBe('#addd8e')
    expect(corDaContagem(50, faixasRelativas(0))).toBe('#addd8e')
  })
})
