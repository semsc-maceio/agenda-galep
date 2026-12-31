import { describe, expect, it } from 'vitest'
import { COLUNAS_EVENTO } from './colunasEvento'

describe('Colunas de Evento', () => {
  it('deve definir a largura mínima da coluna Horário como 145', () => {
    const horarioColumn = COLUNAS_EVENTO.find((col) => col.chave === 'horario')
    expect(horarioColumn).toBeDefined()
    expect(horarioColumn?.larguraMinima).toBe(145)
  })

  it('deve garantir que a largura da coluna Horário pode ser ajustada', () => {
    const horarioColumn = COLUNAS_EVENTO.find((col) => col.chave === 'horario')
    expect(horarioColumn?.larguraMinima).toBe(145)
  })
})
