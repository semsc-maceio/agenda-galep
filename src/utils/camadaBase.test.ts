import { describe, expect, it } from 'vitest'
import {
  CAMADA_BASE_FALLBACK,
  CAMADA_BASE_PRIMARIA,
  LIMITE_ERROS_TILES,
  precisaFallback,
} from './camadaBase'

describe('precisaFallback', () => {
  it('não troca enquanto não atinge o limite de erros', () => {
    expect(precisaFallback(0, 0)).toBe(false)
    expect(precisaFallback(LIMITE_ERROS_TILES - 1, 0)).toBe(false)
  })

  it('troca quando todos os tiles falham (bloqueio/429 generalizado)', () => {
    expect(precisaFallback(LIMITE_ERROS_TILES, 0)).toBe(true)
    expect(precisaFallback(40, 0)).toBe(true)
  })

  it('não troca em sessão saudável com poucos erros perdidos', () => {
    expect(precisaFallback(LIMITE_ERROS_TILES, 40)).toBe(false)
    expect(precisaFallback(10, 100)).toBe(false)
  })

  it('troca quando os erros predominam sobre os tiles carregados', () => {
    expect(precisaFallback(2, 1)).toBe(false)
    expect(precisaFallback(8, 2)).toBe(true)
    // limiar exato: 12 erros contra 6 carregados ainda não predomina
    expect(precisaFallback(12, 6)).toBe(false)
    expect(precisaFallback(13, 6)).toBe(true)
  })

  it('ignora valores inválidos', () => {
    expect(precisaFallback(Number.NaN, 0)).toBe(false)
    expect(precisaFallback(10, Number.POSITIVE_INFINITY)).toBe(false)
  })
})

describe('camadas base', () => {
  it('a camada primária usa o host único exigido pela política do OSM', () => {
    expect(CAMADA_BASE_PRIMARIA.url).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png')
    expect(CAMADA_BASE_PRIMARIA.url).not.toContain('{s}')
  })

  it('a contingência usa o CARTO Positron com atribuição de OSM e CARTO', () => {
    expect(CAMADA_BASE_FALLBACK.url).toContain('basemaps.cartocdn.com/light_all')
    expect(CAMADA_BASE_FALLBACK.atribuicao).toContain('OpenStreetMap')
    expect(CAMADA_BASE_FALLBACK.atribuicao).toContain('CARTO')
  })
})
