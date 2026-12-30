import { describe, expect, it } from 'vitest'
import type { FiltrosDashboard } from '@/types/dashboard'
import type { Evento, Ocorrencia } from '@/types/evento'
import { diasDesdeEpoca } from './datas'
import { montarLinhasContribuinte } from './tabelaContribuinte'

function evento(alteracoes: Partial<Evento> = {}): Evento {
  const base: Evento = {
    id: 'e1',
    numeroProcesso: '13000/1/2026',
    solicitacao: '2026-01-01',
    nomeEvento: 'EVENTO TESTE',
    responsavel: 'CONTRIBUINTE',
    cpfCnpj: '123.456.789-01',
    endereco: 'RUA A',
    estrutura: 'PALCO E TENDAS',
    bairroTexto: 'PONTA VERDE',
    bairroId: null,
    bairroNome: 'PONTA VERDE',
    montagemTexto: '',
    montagem: { texto: '', informado: false, data: '2026-02-10', minutos: 0 },
    datasTexto: '10/02/2026',
    blocosDatas: [{ tipo: 'UNICA', inicio: '2026-02-10', fim: '2026-02-10' }],
    horarioTexto: '10:00 AS 12:00',
    horarioPadrao: { inicio: 600, fim: 720 },
    excecoesHorario: [],
    desmontagemTexto: '',
    desmontagem: { texto: '', informado: false, data: '2026-02-10', minutos: 0 },
    naturezaId: 'nat-1',
    naturezaNome: 'OUTROS',
    tipoEspacoId: null,
    tipoEspacoNome: 'OUTROS',
    localChave: 'RUA A',
    grandePorte: false,
    publicoEstimado: 100,
    status: 'AUTORIZADO',
    observacoes: '',
    buscaTexto: '',
    primeiraData: '2026-02-10',
    auditoria: {
      criadoPor: '',
      criadoEm: '2026-01-01T00:00:00Z',
      atualizadoPor: '',
      atualizadoEm: '2026-01-01T00:00:00Z',
    },
    interdicaoVia: false,
    bairrosChave: ['PONTA VERDE'],
  }
  return { ...base, ...alteracoes }
}

function ocorrencia(data: string): Ocorrencia {
  return { data, horario: { inicio: 600, fim: 720 } }
}

const FILTROS_VAZIOS: FiltrosDashboard = {
  ano: null,
  mes: null,
  dataInicio: null,
  dataFim: null,
  bairros: [],
  status: '',
  naturezaId: '',
  apenasInterdicao: false,
  apenasGrandePorte: false,
}

function filtros(alteracoes: Partial<FiltrosDashboard>): FiltrosDashboard {
  return { ...FILTROS_VAZIOS, ...alteracoes }
}

describe('montarLinhasContribuinte', () => {
  it('mantém as ocorrências do recorte e usa a primeira data como ordenação', () => {
    const e = evento()
    const mapa = new Map([['e1', [ocorrencia('2026-02-10'), ocorrencia('2026-02-15')]]])
    const [linha] = montarLinhasContribuinte([e], mapa, filtros({ ano: 2026, mes: 2 }))
    expect(linha?.item).toBe(e)
    expect(linha?.valorData).toBe(diasDesdeEpoca('2026-02-10'))
    expect(linha?.indicadores).toEqual([{ tipo: 'N_DATAS', texto: '2 datas' }])
  })

  it('descarta evento sem ocorrência no período e não marca N_DATAS com uma data', () => {
    const e = evento({ id: 'e2' })
    const mapa = new Map([
      ['e1', [ocorrencia('2026-03-01')]],
      ['e2', [ocorrencia('2026-02-10')]],
    ])
    const linhas = montarLinhasContribuinte(
      [e, evento({ id: 'e1' })],
      mapa,
      filtros({ ano: 2026, mes: 2 }),
    )
    expect(linhas.map((linha) => linha.item.id)).toEqual(['e2'])
    expect(linhas[0]?.indicadores).toEqual([])
  })

  it('respeita o intervalo customizado de datas no lugar do ano e mês', () => {
    const e = evento({ id: 'e-periodo' })
    const mapa = new Map([
      ['e-periodo', [
        ocorrencia('2026-12-27'),
        ocorrencia('2026-12-28'),
        ocorrencia('2027-01-04'),
        ocorrencia('2027-01-05'),
      ]],
    ])

    const [linha] = montarLinhasContribuinte(
      [e],
      mapa,
      filtros({
        ano: 2026,
        mes: 2,
        dataInicio: '2026-12-28',
        dataFim: '2027-01-04',
      }),
    )

    expect(linha?.valorData).toBe(diasDesdeEpoca('2026-12-28'))
    expect(linha?.indicadores).toEqual([{ tipo: 'N_DATAS', texto: '2 datas' }])
  })

  it('aplica status, natureza, porte e interdição do dashboard', () => {
    const autorizado = evento({ id: 'a' })
    const pendente = evento({ id: 'p', status: 'PENDENTE' })
    const grande = evento({ id: 'g', grandePorte: true })
    const interditado = evento({ id: 'i', interdicaoVia: true })
    const outraNatureza = evento({ id: 'n', naturezaId: 'nat-2' })
    const mapa = new Map<string, readonly Ocorrencia[]>([
      ['a', [ocorrencia('2026-02-10')]],
      ['p', [ocorrencia('2026-02-10')]],
      ['g', [ocorrencia('2026-02-10')]],
      ['i', [ocorrencia('2026-02-10')]],
      ['n', [ocorrencia('2026-02-10')]],
    ])
    const base = [autorizado, pendente, grande, interditado, outraNatureza]

    expect(
      montarLinhasContribuinte(base, mapa, filtros({ status: 'AUTORIZADO' })).map((l) => l.item.id),
    ).toEqual(['a', 'g', 'i', 'n'])
    expect(
      montarLinhasContribuinte(base, mapa, filtros({ naturezaId: 'nat-2' })).map((l) => l.item.id),
    ).toEqual(['n'])
    expect(
      montarLinhasContribuinte(base, mapa, filtros({ apenasGrandePorte: true })).map(
        (l) => l.item.id,
      ),
    ).toEqual(['g'])
    expect(
      montarLinhasContribuinte(base, mapa, filtros({ apenasInterdicao: true })).map(
        (l) => l.item.id,
      ),
    ).toEqual(['i'])
  })

  it('filtra por bairro usando as chaves do banco ou o texto como fallback', () => {
    const porChave = evento({ id: 'chave', bairroTexto: 'OUTRO', bairrosChave: ['JARAGUA'] })
    const porTexto = evento({
      id: 'texto',
      bairroTexto: 'Ponta Verde, JARAGUÁ',
      bairrosChave: [],
    })
    const mapa = new Map<string, readonly Ocorrencia[]>([
      ['chave', [ocorrencia('2026-02-10')]],
      ['texto', [ocorrencia('2026-02-10')]],
    ])
    const linhas = montarLinhasContribuinte(
      [porChave, porTexto],
      mapa,
      filtros({ bairros: ['JARAGUA'] }),
    )
    expect(linhas.map((linha) => linha.item.id)).toEqual(['chave', 'texto'])
  })
})
