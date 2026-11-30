import { describe, expect, it, vi } from 'vitest'
import type { Evento, StatusEvento } from '@/types/evento'
import type { LinhaTabela } from '@/types/tabela'
import type { DataISO } from '@/types/tempo'
import { useSelecaoEventos } from './useSelecaoEventos'

vi.mock('@/services/eventos', () => ({
  carregarEvento: vi.fn(),
}))

function evento(id: string, status: StatusEvento = 'AUTORIZADO'): Evento {
  return {
    id,
    numeroProcesso: id,
    nomeEvento: `Evento ${id}`,
    status,
  } as unknown as Evento
}

function linha(item: Evento): LinhaTabela<Evento> {
  return { item, indicadores: [], valorData: null }
}

describe('useSelecaoEventos', () => {
  it('mantém a seleção ao trocar de página e de filtro', () => {
    const primeiraPagina = [linha(evento('a')), linha(evento('b'))]
    const segundaPagina = [linha(evento('c'))]
    const selecao = useSelecaoEventos({
      linhasFiltradas: () => primeiraPagina,
      datasDoEvento: () => [],
    })

    selecao.alternar(primeiraPagina[0]!.item, true)
    selecao.alternarPagina(primeiraPagina, true)
    // A página muda: o composable continua com os ids já marcados.
    selecao.alternar(segundaPagina[0]!.item, true)

    expect(selecao.quantidade.value).toBe(3)
    expect(selecao.estaSelecionado('a')).toBe(true)
    expect(selecao.estaSelecionado('c')).toBe(true)

    selecao.alternar(segundaPagina[0]!.item, false)
    expect(selecao.quantidade.value).toBe(2)
    expect(selecao.estaSelecionado('c')).toBe(false)
  })

  it('seleciona somente AUTORIZADOS do filtro atual', () => {
    const linhas = [
      linha(evento('autorizado-1', 'AUTORIZADO')),
      linha(evento('pendente', 'PENDENTE')),
      linha(evento('autorizado-2', 'AUTORIZADO')),
      linha(evento('indeferido', 'INDEFERIDO')),
    ]
    const selecao = useSelecaoEventos({
      linhasFiltradas: () => linhas,
      datasDoEvento: () => [],
    })

    const total = selecao.selecionarAutorizadosDoFiltro()

    expect(total).toBe(2)
    expect([...selecao.idsSelecionados.value].sort()).toEqual([
      'autorizado-1',
      'autorizado-2',
    ])
    expect(selecao.naoAutorizados.value).toBe(0)
  })

  it('remove os não AUTORIZADOS com um clique', () => {
    const linhas = [
      linha(evento('autorizado', 'AUTORIZADO')),
      linha(evento('pendente', 'PENDENTE')),
    ]
    const selecao = useSelecaoEventos({
      linhasFiltradas: () => linhas,
      datasDoEvento: () => [],
    })

    selecao.alternarPagina(linhas, true)
    expect(selecao.naoAutorizados.value).toBe(1)

    selecao.manterApenasAutorizados()

    expect(selecao.quantidade.value).toBe(1)
    expect(selecao.estaSelecionado('autorizado')).toBe(true)
    expect(selecao.estaSelecionado('pendente')).toBe(false)
  })

  it('no atalho de fim de semana aceita só AUTORIZADOS que acontecem sex–dom', () => {
    const datas = new Map<string, readonly DataISO[]>([
      ['sexta', ['2026-11-27']],
      ['sabado', ['2026-11-28']],
      ['domingo', ['2026-11-29']],
      ['segunda', ['2026-11-30']],
      ['pendente-fim-semana', ['2026-11-28']],
    ])
    const linhas = [
      linha(evento('sexta', 'AUTORIZADO')),
      linha(evento('sabado', 'AUTORIZADO')),
      linha(evento('domingo', 'AUTORIZADO')),
      linha(evento('segunda', 'AUTORIZADO')),
      linha(evento('pendente-fim-semana', 'PENDENTE')),
    ]
    const selecao = useSelecaoEventos({
      linhasFiltradas: () => linhas,
      datasDoEvento: (item) => datas.get(item.id) ?? [],
      hoje: () => '2026-11-28',
    })

    const total = selecao.selecionarAutorizadosFimDeSemana()

    expect(total).toBe(3)
    expect([...selecao.idsSelecionados.value].sort()).toEqual([
      'domingo',
      'sabado',
      'sexta',
    ])
  })
})
