import { describe, expect, it } from 'vitest'
import { corDaContagem, FAIXAS_ESCALA, indiceFaixa } from './escalaMapa'

describe('FAIXAS_ESCALA', () => {
  it('tem exatamente 8 faixas sequenciais cobrindo de 0 a infinito', () => {
    expect(FAIXAS_ESCALA).toHaveLength(8)
    expect(FAIXAS_ESCALA[0]?.min).toBe(0)
    expect(FAIXAS_ESCALA[7]?.max).toBe(Number.POSITIVE_INFINITY)
    for (let i = 1; i < FAIXAS_ESCALA.length; i += 1) {
      expect(FAIXAS_ESCALA[i]?.min).toBe(FAIXAS_ESCALA[i - 1]?.max)
    }
  })
})

describe('indiceFaixa', () => {
  it.each([
    [0, 0], [1, 0], [49, 0], [50, 1], [99, 1], [100, 2], [199, 2],
    [200, 3], [399, 3], [400, 4], [599, 4], [600, 5], [799, 5],
    [800, 6], [999, 6], [1000, 7], [5000, 7], [Number.POSITIVE_INFINITY, 7],
  ])('contagem %i -> faixa %i', (total, esperado) => {
    expect(indiceFaixa(total)).toBe(esperado)
  })

  it('valores negativos e NaN caem na faixa 0', () => {
    expect(indiceFaixa(-10)).toBe(0)
    expect(indiceFaixa(Number.NaN)).toBe(0)
  })
})

describe('corDaContagem', () => {
  it('devolve a cor da faixa correspondente', () => {
    expect(corDaContagem(0)).toBe('#eff3ff')
    expect(corDaContagem(75)).toBe('#c6dbef')
    expect(corDaContagem(150)).toBe('#9ecae1')
    expect(corDaContagem(300)).toBe('#6baed6')
    expect(corDaContagem(500)).toBe('#4292c6')
    expect(corDaContagem(700)).toBe('#2171b5')
    expect(corDaContagem(900)).toBe('#08519c')
    expect(corDaContagem(1200)).toBe('#08306b')
  })
})
