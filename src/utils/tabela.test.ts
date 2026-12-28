import { describe, expect, it } from 'vitest'
import type { ColunaConfig, DirecaoOrdenacao, LinhaTabela } from '@/types/tabela'
import type { StatusEvento } from '@/types/evento'
import {
  assinaturaFiltroRascunho,
  buscarLinhas,
  destacar,
  encontrarTrecho,
  filtrarEventos,
  filtrarPorRascunho,
  ordenarLinhas,
  paginar,
  separarTermos,
  temFiltroAtivo,
  textoMostrando,
  POR_PAGINA,
} from './tabela'
import { FILTROS_VAZIOS, FILTRO_RASCUNHO_VAZIO, type FiltroRascunho } from '@/types/tabela'

interface ItemTeste {
  readonly id: string
  readonly nome: string
  readonly numero: number | null
  readonly status: StatusEvento
  readonly interdicaoVia?: boolean
}

function linha(
  id: string,
  nome: string,
  numero: number | null,
  status: StatusEvento = 'PENDENTE',
): LinhaTabela<ItemTeste> {
  return { item: { id, nome, numero, status }, indicadores: [], valorData: null }
}

const colunaNome: ColunaConfig<ItemTeste> = {
  chave: 'nome',
  rotulo: 'Nome',
  larguraMinima: 100,
  fixa: false,
  ordenavel: true,
  tipoOrdenacao: 'TEXTO',
  formatar: (l) => l.item.nome,
  valorOrdenacao: (l) => l.item.nome,
}

const colunaNumero: ColunaConfig<ItemTeste> = {
  chave: 'numero',
  rotulo: 'Número',
  larguraMinima: 80,
  fixa: false,
  ordenavel: true,
  tipoOrdenacao: 'NUMERO',
  formatar: (l) => String(l.item.numero ?? '—'),
  valorOrdenacao: (l) => l.item.numero,
}

const colunaStatus: ColunaConfig<ItemTeste> = {
  chave: 'status',
  rotulo: 'Status',
  larguraMinima: 80,
  fixa: false,
  ordenavel: true,
  tipoOrdenacao: 'STATUS',
  formatar: (l) => l.item.status,
  valorOrdenacao: (l) => l.item.status,
}

describe('ordenarLinhas', () => {
  const linhas = [
    linha('b', 'BANANA', 20),
    linha('a', 'abacaxi', null),
    linha('c', 'CAJU', 10),
  ]

  it('ordena texto ignorando caixa (RT-3)', () => {
    const r = ordenarLinhas(linhas, colunaNome, 'CRESCENTE')
    expect(r.map((l) => l.item.id)).toEqual(['a', 'b', 'c'])
  })

  it('vazios ficam por último mesmo decrescente', () => {
    const r = ordenarLinhas(linhas, colunaNumero, 'DECRESCENTE')
    expect(r[r.length - 1]?.item.id).toBe('a')
    expect(r[0]?.item.id).toBe('b')
  })

  it('ordena números', () => {
    const r = ordenarLinhas(linhas, colunaNumero, 'CRESCENTE')
    expect(r.map((l) => l.item.numero)).toEqual([10, 20, null])
  })

  it('ordena status pela ordem canônica (Pendente → Irregular)', () => {
    const misturadas = [
      linha('i', 'I', null, 'IRREGULAR'),
      linha('p', 'P', null, 'PENDENTE'),
      linha('d', 'D', null, 'DESISTENTE'),
      linha('au', 'AU', null, 'AUTORIZADO'),
    ]
    const r = ordenarLinhas(misturadas, colunaStatus, 'CRESCENTE')
    expect(r.map((l) => l.item.status)).toEqual([
      'PENDENTE', 'AUTORIZADO', 'DESISTENTE', 'IRREGULAR',
    ])
  })

  it('NENHUMA devolve a entrada sem ordenar', () => {
    expect(ordenarLinhas(linhas, colunaNome, 'NENHUMA' as DirecaoOrdenacao)).toBe(linhas)
  })

  it('não muta a entrada', () => {
    const copia = [...linhas]
    ordenarLinhas(linhas, colunaNome, 'DECRESCENTE')
    expect(linhas).toEqual(copia)
  })
})

describe('filtrarEventos', () => {
  const linhas = [
    linha('1', 'Festival A', null, 'AUTORIZADO'),
    linha('2', 'Feira B', null, 'PENDENTE'),
  ]
  const itens = linhas.map((l) => ({
    ...l,
    item: {
      ...l.item,
      naturezaId: 'n1',
      tipoEspacoId: 't1',
      grandePorte: true,
      interdicaoVia: l.item.id === '1',
    },
  })) as readonly LinhaTabela<ItemTeste & { naturezaId: string; tipoEspacoId: string; grandePorte: boolean }>[]

  it('sem filtros devolve tudo', () => {
    expect(filtrarEventos(itens, FILTROS_VAZIOS)).toHaveLength(2)
  })

  it('casa evento de trajeto com qualquer um dos bairros listados', () => {
    const trajeto = [
      {
        ...linha('3', 'Corrida', null, 'PENDENTE'),
        item: {
          id: '3',
          nome: 'Corrida',
          numero: null,
          status: 'PENDENTE' as const,
          bairroId: null,
          bairroTexto: 'PAJUÇARA, PONTA VERDE, JATIÚCA',
          naturezaId: 'n1',
          tipoEspacoId: 't1',
          grandePorte: true,
        },
      },
    ] as readonly LinhaTabela<ItemTeste & {
      naturezaId: string
      tipoEspacoId: string
      grandePorte: boolean
      bairroId: string | null
      bairroTexto: string
    }>[]

    const porPontaVerde = filtrarEventos(trajeto, {
      ...FILTROS_VAZIOS,
      bairroIds: ['PONTA VERDE'],
    })
    const porCentro = filtrarEventos(trajeto, {
      ...FILTROS_VAZIOS,
      bairroIds: ['CENTRO'],
    })

    expect(porPontaVerde).toHaveLength(1)
    expect(porCentro).toHaveLength(0)
  })

  it('grupo status filtra; grupos distintos combinam por E', () => {
    const r = filtrarEventos(itens, { ...FILTROS_VAZIOS, status: ['AUTORIZADO'] })
    expect(r).toHaveLength(1)
    expect(r[0]?.item.status).toBe('AUTORIZADO')
  })

  it('natureza sem correspondência esvazia', () => {
    const r = filtrarEventos(itens, { ...FILTROS_VAZIOS, naturezaIds: ['n2'] })
    expect(r).toHaveLength(0)
  })

  it('grande porte three-state', () => {
    expect(filtrarEventos(itens, { ...FILTROS_VAZIOS, grandePorte: true })).toHaveLength(2)
    expect(filtrarEventos(itens, { ...FILTROS_VAZIOS, grandePorte: false })).toHaveLength(0)
    expect(filtrarEventos(itens, { ...FILTROS_VAZIOS, grandePorte: null })).toHaveLength(2)
  })

  it('filtra somente eventos com interdição de via', () => {
    const r = filtrarEventos(itens, { ...FILTROS_VAZIOS, interdicaoVia: true })
    expect(r.map((linha) => linha.item.id)).toEqual(['1'])
    expect(temFiltroAtivo({ ...FILTROS_VAZIOS, interdicaoVia: true })).toBe(true)
  })

  it('temFiltroAtivo detecta qualquer grupo ativo', () => {
    expect(temFiltroAtivo(FILTROS_VAZIOS)).toBe(false)
    expect(temFiltroAtivo({ ...FILTROS_VAZIOS, status: ['PENDENTE'] })).toBe(true)
    expect(temFiltroAtivo({ ...FILTROS_VAZIOS, grandePorte: false })).toBe(true)
  })
})

describe('separarTermos', () => {
  it('separa por espaços e descarta vazios', () => {
    expect(separarTermos('  festa   junina  ')).toEqual(['festa', 'junina'])
    expect(separarTermos('')).toEqual([])
  })

  it('normaliza cada termo (minúsculo e sem acentos)', () => {
    expect(separarTermos('  Jaraguá   JATIÚCA ')).toEqual(['jaragua', 'jatiuca'])
  })
})

describe('buscarLinhas', () => {
  const linhas = [linha('1', 'Festival de Inverno', null), linha('2', 'Feira do Livro', null)]
  const textoDe = (l: LinhaTabela<ItemTeste>) => [l.item.nome]
  const obsDe = (l: LinhaTabela<ItemTeste>) =>
    l.item.id === '2' ? 'apoiado pela secretaria' : ''

  it('todos os termos devem casar (E lógico)', () => {
    const r = buscarLinhas(linhas, ['festival', 'inverno'], textoDe, obsDe)
    expect(r.linhas).toHaveLength(1)
    const nenhum = buscarLinhas(linhas, ['festival', 'livro'], textoDe, obsDe)
    expect(nenhum.linhas).toHaveLength(0)
  })

  it('correspondência só nas observações é marcada (8.3)', () => {
    const r = buscarLinhas(linhas, ['secretaria'], textoDe, obsDe)
    expect(r.linhas).toHaveLength(1)
    expect(r.nasObservacoes.has(linhas[1]!.item)).toBe(true)
  })

  it('ignora acentos e caixa', () => {
    const r = buscarLinhas(linhas, ['INVÊRNO'], textoDe, obsDe)
    expect(r.linhas).toHaveLength(1)
  })

  it('casa "jaragua" com "Jaraguá" e "jatiuca" com "JATIÚCA"', () => {
    const bairros = [
      linha('1', 'Jaraguá', null),
      linha('2', 'JATIÚCA', null),
    ]
    const textoBairro = (l: LinhaTabela<ItemTeste>) => [l.item.nome]
    expect(buscarLinhas(bairros, ['jaragua'], textoBairro, obsDe).linhas).toHaveLength(1)
    expect(buscarLinhas(bairros, ['jatiuca'], textoBairro, obsDe).linhas).toHaveLength(1)
    expect(buscarLinhas(bairros, ['jaraguá'], textoBairro, obsDe).linhas).toHaveLength(1)
    expect(buscarLinhas(bairros, ['jatiúca'], textoBairro, obsDe).linhas).toHaveLength(1)
  })

  it('sem termos devolve a entrada', () => {
    const r = buscarLinhas(linhas, [], textoDe, obsDe)
    expect(r.linhas).toBe(linhas)
  })
})

describe('encontrarTrecho e destacar', () => {
  it('acha termo ignorando acento e caixa, devolvendo índice original', () => {
    expect(encontrarTrecho('Festival de Inverno', 'invern')).toBe(12)
    expect(encontrarTrecho('Ação Social', 'acao')).toBe(0)
    expect(encontrarTrecho('Festival', 'xyz')).toBe(-1)
  })

  it('destaca cada ocorrência', () => {
    const r = destacar('Festival de inverno e festival de verão', ['festival'])
    expect(r.filter((s) => s.destacado)).toHaveLength(2)
    expect(r.map((s) => s.texto).join('')).toBe('Festival de inverno e festival de verão')
  })

  it('destaca JATIÚCA ao buscar com ou sem acento', () => {
    for (const termo of ['jatiuca', 'jatiúca', 'JATIÚCA']) {
      const r = destacar('JATIÚCA', [termo])
      expect(r).toEqual([{ texto: 'JATIÚCA', destacado: true }])
    }
  })

  it('sem termo devolve um único segmento', () => {
    expect(destacar('Texto simples', [])).toEqual([{ texto: 'Texto simples', destacado: false }])
  })
})

describe('paginar', () => {
  const linhas = Array.from({ length: 25 }, (_, i) => linha(String(i), `N${i}`, null))

  it('15 por página (RT-2)', () => {
    const r = paginar(linhas, 1)
    expect(r.linhas).toHaveLength(POR_PAGINA)
    expect(r.totalPaginas).toBe(2)
  })

  it('página fora do intervalo é aterrissada', () => {
    expect(paginar(linhas, 99).pagina).toBe(2)
    expect(paginar(linhas, 0).pagina).toBe(1)
    expect(paginar([], 5).pagina).toBe(1)
    expect(paginar([], 5).totalPaginas).toBe(1)
  })

  it('última página com sobras', () => {
    expect(paginar(linhas, 2).linhas).toHaveLength(10)
  })
})

describe('textoMostrando', () => {
  it('formata "Mostrando X–Y de N"', () => {
    expect(textoMostrando(25, 1)).toBe('Mostrando 1–15 de 25')
    expect(textoMostrando(25, 2)).toBe('Mostrando 16–25 de 25')
  })

  it('vazio', () => {
    expect(textoMostrando(0, 1)).toBe('Mostrando 0 de 0')
  })
})

describe('filtrarPorRascunho', () => {
  const linhas = [linha('a', 'A', 1), linha('b', 'B', 2), linha('c', 'C', 3)]
  const datas: Record<string, readonly string[]> = {
    a: ['2026-11-30'],
    b: ['2026-12-01', '2026-12-02'],
    c: ['2026-12-05'],
  }
  const datasDoEvento = (evento: ItemTeste): readonly string[] => datas[evento.id] ?? []
  const emPeriodo = (de: string, ate: string): FiltroRascunho => ({
    fase: 'PERIODO',
    ids: null,
    de,
    ate,
  })

  it('sem filtro devolve a entrada', () => {
    expect(filtrarPorRascunho(linhas, FILTRO_RASCUNHO_VAZIO, datasDoEvento)).toBe(linhas)
  })

  it('período mantém só quem cai nas datas do rascunho (inclusive)', () => {
    const filtradas = filtrarPorRascunho(linhas, emPeriodo('2026-12-01', '2026-12-02'), datasDoEvento)
    expect(filtradas.map((l) => l.item.id)).toEqual(['b'])
  })

  it('período cobre evento de várias datas', () => {
    const filtradas = filtrarPorRascunho(linhas, emPeriodo('2026-11-29', '2026-12-01'), datasDoEvento)
    expect(filtradas.map((l) => l.item.id)).toEqual(['a', 'b'])
  })

  it('período sem datas definidas não filtra', () => {
    const incompleto: FiltroRascunho = { fase: 'PERIODO', ids: null, de: null, ate: null }
    expect(filtrarPorRascunho(linhas, incompleto, datasDoEvento)).toBe(linhas)
  })

  it('local mantém só os eventos apontados pela prévia', () => {
    const filtro: FiltroRascunho = {
      fase: 'LOCAL',
      ids: new Set(['c']),
      de: '2026-11-30',
      ate: '2026-12-05',
    }
    expect(filtrarPorRascunho(linhas, filtro, datasDoEvento).map((l) => l.item.id)).toEqual(['c'])
  })

  it('local sem nenhum achado esvazia a tabela', () => {
    const filtro: FiltroRascunho = {
      fase: 'LOCAL',
      ids: new Set<string>(),
      de: '2026-11-30',
      ate: '2026-12-05',
    }
    expect(filtrarPorRascunho(linhas, filtro, datasDoEvento)).toEqual([])
  })

  it('não muta a entrada', () => {
    const antes = linhas.map((l) => l.item.id)
    filtrarPorRascunho(linhas, emPeriodo('2026-12-01', '2026-12-01'), datasDoEvento)
    expect(linhas.map((l) => l.item.id)).toEqual(antes)
  })
})

describe('assinaturaFiltroRascunho', () => {
  it('varia com fase e período', () => {
    expect(assinaturaFiltroRascunho(FILTRO_RASCUNHO_VAZIO)).toBe('NENHUMA|||')
    const periodo = assinaturaFiltroRascunho({
      fase: 'PERIODO',
      ids: null,
      de: '2026-11-30',
      ate: '2026-12-01',
    })
    expect(periodo).toBe('PERIODO|2026-11-30|2026-12-01|')
    const outro = assinaturaFiltroRascunho({
      fase: 'PERIODO',
      ids: null,
      de: '2026-11-30',
      ate: '2026-12-02',
    })
    expect(outro).not.toBe(periodo)
  })

  it('ordena os ids para a mesma lista ter a mesma assinatura', () => {
    const um: FiltroRascunho = { fase: 'LOCAL', ids: new Set(['b', 'a']), de: '2026-11-30', ate: '2026-12-01' }
    const outro: FiltroRascunho = { fase: 'LOCAL', ids: new Set(['a', 'b']), de: '2026-11-30', ate: '2026-12-01' }
    expect(assinaturaFiltroRascunho(um)).toBe(assinaturaFiltroRascunho(outro))
  })
})
