import { describe, expect, it } from 'vitest'
import { destinoDaDataEvento } from './useEdicaoEventos'

describe('destinoDaDataEvento', () => {
  it('não oferece navegação quando o evento é do mês exibido', () => {
    expect(destinoDaDataEvento('2026-12-31', 2026, 12)).toBeNull()
  })

  it('retorna o mês do evento quando ele não está no período exibido', () => {
    expect(destinoDaDataEvento('2027-01-01', 2026, 12)).toEqual({ ano: 2027, mes: 1 })
  })

  it('não oferece navegação sem data de ocorrência', () => {
    expect(destinoDaDataEvento(undefined, 2026, 12)).toBeNull()
  })
})
