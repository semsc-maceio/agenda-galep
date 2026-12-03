import { describe, expect, it } from 'vitest'
import { instante } from '@/utils/datas'
import type { GrupoConflito } from '@/types/conflito'
import type { ColunaKanban, RaiaKanban } from '@/types/kanban'
import {
  blocoDoEvento,
  buscarRaias,
  colunasDaRaia,
  contadoresKanban,
  destinosDe,
  filtrarRaias,
  grupoResolvido,
  idDaRaia,
  indiceDeConflitos,
  montarRaias,
  textoDaJanela,
  textoDoBloco,
} from './kanban'

const DIA = (data: string, minutos: number): number => instante(data, minutos as 0)

function grupo(dados: {
  chaveLocal: string
  tipo?: GrupoConflito['tipo']
  eventos: {
    id: string
    status: GrupoConflito['eventos'][number]['status']
    numeroProcesso?: string
    nomeEvento?: string
    responsavel?: string
    naturezaId?: string
    grandePorte?: boolean
  }[]
  blocos: { eventoId: string; inicio: [string, number]; fim: [string, number] }[]
}): GrupoConflito {
  return {
    chaveLocal: dados.chaveLocal,
    localExibivel: dados.chaveLocal,
    bairroTexto: 'PAJUÇARA',
    tipo: dados.tipo ?? 'ATENCAO',
    janela: {
      inicio: Math.min(...dados.blocos.map((b) => DIA(b.inicio[0], b.inicio[1]))),
      fim: Math.max(...dados.blocos.map((b) => DIA(b.fim[0], b.fim[1]))),
    },
    eventos: dados.eventos.map((e) => ({
      id: e.id,
      numeroProcesso: e.numeroProcesso ?? 'PROC/2026',
      nomeEvento: e.nomeEvento ?? 'EVENTO',
      status: e.status,
      data: '2026-11-14',
      horarioTexto: '18:00 ÀS 22:00',
      montagemTexto: '',
      desmontagemTexto: '',
      responsavel: e.responsavel ?? 'RESPONSAVEL',
      bairroTexto: 'PAJUÇARA',
      publicoEstimado: null,
      grandePorte: e.grandePorte ?? false,
      naturezaId: e.naturezaId ?? 'nat-1',
    })),
    blocos: dados.blocos.map((b) => ({
      eventoId: b.eventoId,
      bloco: {
        inicio: DIA(b.inicio[0], b.inicio[1]),
        fim: DIA(b.fim[0], b.fim[1]),
      },
      janelaSobreposicao: {
        inicio: DIA(b.inicio[0], b.inicio[1]),
        fim: DIA(b.fim[0], b.fim[1]),
      },
      tipo: dados.tipo ?? 'ATENCAO',
      eventos: [],
    })),
  }
}

describe('textoDoBloco', () => {
  it('mostra um único dia quando o bloco é de um dia', () => {
    expect(textoDoBloco(DIA('2026-11-14', 18 * 60), DIA('2026-11-15', 0))).toBe('14/11/2026')
  })

  it('mostra o intervalo com À quando o bloco cruza dias', () => {
    expect(
      textoDoBloco(DIA('2026-11-07', 8 * 60), DIA('2026-11-29', 0)),
    ).toBe('07/11/2026 À 28/11/2026')
  })
})

describe('montarRaias e idDaRaia', () => {
  const a = grupo({
    chaveLocal: 'PRACA A',
    tipo: 'CRITICO',
    eventos: [
      { id: 'e1', status: 'AUTORIZADO' },
      { id: 'e2', status: 'PENDENTE' },
    ],
    blocos: [
      { eventoId: 'e1', inicio: ['2026-11-14', 18 * 60], fim: ['2026-11-15', 0] },
      { eventoId: 'e2', inicio: ['2026-11-14', 20 * 60], fim: ['2026-11-15', 0] },
    ],
  })
  const b = grupo({
    chaveLocal: 'PRACA B',
    tipo: 'COTACAO_MULTIPLA',
    eventos: [
      { id: 'e3', status: 'PENDENTE' },
      { id: 'e4', status: 'PENDENTE' },
    ],
    blocos: [
      { eventoId: 'e3', inicio: ['2026-11-10', 8 * 60], fim: ['2026-11-11', 0] },
      { eventoId: 'e4', inicio: ['2026-11-10', 9 * 60], fim: ['2026-11-11', 0] },
    ],
  })

  it('identifica a raia por local e janela', () => {
    expect(idDaRaia(a)).toBe('PRACA A|2026-11-14|2026-11-15')
  })

  it('ordena por gravidade do tipo e depois pelo início da janela', () => {
    const raias = montarRaias([b, a], new Map())
    expect(raias.map((r) => r.grupo.chaveLocal)).toEqual(['PRACA A', 'PRACA B'])
  })

  it('inclui snapshots resolvidos e os marca', () => {
    const resolvidas = new Map([[idDaRaia(b), b]])
    const raias = montarRaias([a], resolvidas)
    expect(raias.map((r) => r.resolvida)).toEqual([false, true])
  })
})

describe('grupoResolvido', () => {
  const base = {
    chaveLocal: 'PRACA A',
    eventos: [
      { id: 'e1', status: 'AUTORIZADO' as const },
      { id: 'e2', status: 'PENDENTE' as const },
    ],
  }

  it('não está resolvida enquanto há sobreposição de ativos', () => {
    const g = grupo({
      ...base,
      blocos: [
        { eventoId: 'e1', inicio: ['2026-11-14', 18 * 60], fim: ['2026-11-15', 0] },
        { eventoId: 'e2', inicio: ['2026-11-14', 20 * 60], fim: ['2026-11-15', 0] },
      ],
    })
    expect(grupoResolvido(g)).toBe(false)
  })

  it('fica resolvida quando sobra um único ativo', () => {
    const g = grupo({
      ...base,
      eventos: [
        { id: 'e1', status: 'AUTORIZADO' as const },
        { id: 'e2', status: 'INDEFERIDO' as const },
      ],
      blocos: [
        { eventoId: 'e1', inicio: ['2026-11-14', 18 * 60], fim: ['2026-11-15', 0] },
        { eventoId: 'e2', inicio: ['2026-11-14', 20 * 60], fim: ['2026-11-15', 0] },
      ],
    })
    expect(grupoResolvido(g)).toBe(true)
  })

  it('fica resolvida quando os ativos deixam de se sobrepor', () => {
    const g = grupo({
      ...base,
      blocos: [
        { eventoId: 'e1', inicio: ['2026-11-14', 18 * 60], fim: ['2026-11-15', 0] },
        { eventoId: 'e2', inicio: ['2026-11-15', 2 * 60], fim: ['2026-11-16', 0] },
      ],
    })
    expect(grupoResolvido(g)).toBe(true)
  })
})

describe('colunasDaRaia', () => {
  const raia: RaiaKanban = {
    id: 'r1',
    resolvida: false,
    grupo: grupo({
      chaveLocal: 'PRACA A',
      eventos: [
        { id: 'e1', status: 'AUTORIZADO' },
        { id: 'e2', status: 'PENDENTE' },
        { id: 'e3', status: 'INDEFERIDO' },
      ],
      blocos: [
        { eventoId: 'e1', inicio: ['2026-11-14', 18 * 60], fim: ['2026-11-15', 0] },
        { eventoId: 'e2', inicio: ['2026-11-14', 20 * 60], fim: ['2026-11-15', 0] },
        { eventoId: 'e3', inicio: ['2026-11-14', 21 * 60], fim: ['2026-11-15', 0] },
      ],
    }),
  }

  it('distribui os cards por status e devolve o bloco do card', () => {
    const colunas = colunasDaRaia(raia)
    expect(colunas.AUTORIZADO.map((c) => c.evento.id)).toEqual(['e1'])
    expect(colunas.PENDENTE.map((c) => c.evento.id)).toEqual(['e2'])
    expect(colunas.INDEFERIDO.map((c) => c.evento.id)).toEqual(['e3'])
    expect(colunas.DESISTENTE).toEqual([])
    expect(colunas.PENDENTE[0]?.bloco.inicio).toBe(DIA('2026-11-14', 20 * 60))
  })

  it('ignora status sem coluna (IRREGULAR)', () => {
    const comIrregular: RaiaKanban = {
      ...raia,
      grupo: grupo({
        chaveLocal: 'PRACA B',
        eventos: [
          { id: 'e1', status: 'PENDENTE' },
          { id: 'e4', status: 'IRREGULAR' },
        ],
        blocos: [
          { eventoId: 'e1', inicio: ['2026-11-14', 18 * 60], fim: ['2026-11-15', 0] },
          { eventoId: 'e4', inicio: ['2026-11-14', 20 * 60], fim: ['2026-11-15', 0] },
        ],
      }),
    }
    const colunas = colunasDaRaia(comIrregular)
    expect(colunas.PENDENTE).toHaveLength(1)
  })
})

describe('blocoDoEvento', () => {
  it('devolve o primeiro bloco em ordem cronológica', () => {
    const g = grupo({
      chaveLocal: 'PRACA A',
      eventos: [{ id: 'e1', status: 'PENDENTE' }],
      blocos: [
        { eventoId: 'e1', inicio: ['2026-11-20', 8 * 60], fim: ['2026-11-21', 0] },
        { eventoId: 'e1', inicio: ['2026-11-14', 8 * 60], fim: ['2026-11-15', 0] },
      ],
    })
    expect(blocoDoEvento(g, 'e1')?.inicio).toBe(DIA('2026-11-14', 8 * 60))
  })
})

describe('filtrarRaias', () => {
  const critico = grupo({
    chaveLocal: 'PRACA A',
    tipo: 'CRITICO',
    eventos: [
      { id: 'e1', status: 'AUTORIZADO', naturezaId: 'nat-1', grandePorte: true },
      { id: 'e2', status: 'AUTORIZADO', naturezaId: 'nat-2' },
    ],
    blocos: [
      { eventoId: 'e1', inicio: ['2026-11-14', 18 * 60], fim: ['2026-11-15', 0] },
      { eventoId: 'e2', inicio: ['2026-11-14', 20 * 60], fim: ['2026-11-15', 0] },
    ],
  })
  const raias = montarRaias([critico], new Map())

  it('filtra por natureza quando algum evento casa', () => {
    const resultado = filtrarRaias(
      raias,
      { bairro: '', naturezaId: 'nat-2', tipoEspacoId: '', grandePorte: null, situacao: 'EM_CONFLITO' },
      new Map(),
    )
    expect(resultado).toHaveLength(1)
  })

  it('filtra por grande porte quando algum evento é de grande porte', () => {
    const resultado = filtrarRaias(
      raias,
      { bairro: '', naturezaId: '', tipoEspacoId: '', grandePorte: true, situacao: 'EM_CONFLITO' },
      new Map(),
    )
    expect(resultado).toHaveLength(1)
  })

  it('filtra por bairro exato', () => {
    const resultado = filtrarRaias(
      raias,
      { bairro: 'CENTRO', naturezaId: '', tipoEspacoId: '', grandePorte: null, situacao: 'TODOS' },
      new Map(),
    )
    expect(resultado).toHaveLength(0)
  })

  it('filtra por qualquer bairro de um trajeto de corrida', () => {
    const corrida = { ...critico, bairroTexto: 'PAJUÇARA, PONTA VERDE, JATIÚCA' }
    const raiasCorrida = montarRaias([corrida], new Map())
    const filtrosBase = {
      naturezaId: '',
      tipoEspacoId: '',
      grandePorte: null,
      situacao: 'TODOS' as const,
    }

    expect(
      filtrarRaias(raiasCorrida, { ...filtrosBase, bairro: 'PONTA VERDE' }, new Map()),
    ).toHaveLength(1)
    expect(
      filtrarRaias(raiasCorrida, { ...filtrosBase, bairro: 'CENTRO' }, new Map()),
    ).toHaveLength(0)
  })

  it('situacao EM_CONFLITO esconde as resolvidas', () => {
    const resolvidas = new Map([[idDaRaia(critico), critico]])
    const todas = montarRaias([], resolvidas)
    expect(
      filtrarRaias(
        todas,
        { bairro: '', naturezaId: '', tipoEspacoId: '', grandePorte: null, situacao: 'EM_CONFLITO' },
        new Map(),
      ),
    ).toHaveLength(0)
    expect(
      filtrarRaias(
        todas,
        { bairro: '', naturezaId: '', tipoEspacoId: '', grandePorte: null, situacao: 'RESOLVIDOS' },
        new Map(),
      ),
    ).toHaveLength(1)
  })

  it('filtra por tipo de espaço via mapa do cache', () => {
    const mapa = new Map([
      ['e1', 'te-1'],
      ['e2', 'te-2'],
    ])
    expect(
      filtrarRaias(
        raias,
        { bairro: '', naturezaId: '', tipoEspacoId: 'te-2', grandePorte: null, situacao: 'TODOS' },
        mapa,
      ),
    ).toHaveLength(1)
    expect(
      filtrarRaias(
        raias,
        { bairro: '', naturezaId: '', tipoEspacoId: 'te-9', grandePorte: null, situacao: 'TODOS' },
        mapa,
      ),
    ).toHaveLength(0)
  })
})

describe('buscarRaias', () => {
  const g = grupo({
    chaveLocal: 'PRACA MULTIEVENTOS',
    eventos: [
      { id: 'e1', status: 'AUTORIZADO', numeroProcesso: 'TESTE 07/2026', nomeEvento: 'FEIRA GASTRONOMICA' },
      { id: 'e2', status: 'PENDENTE', numeroProcesso: 'TESTE 21/2026', nomeEvento: 'SHOW DE ROCK' },
    ],
    blocos: [
      { eventoId: 'e1', inicio: ['2026-11-14', 18 * 60], fim: ['2026-11-15', 0] },
      { eventoId: 'e2', inicio: ['2026-11-14', 20 * 60], fim: ['2026-11-15', 0] },
    ],
  })
  const raias = montarRaias([g], new Map())

  it('exige que todos os termos casem (E-lógico)', () => {
    expect(buscarRaias(raias, 'teste 07')).toHaveLength(1)
    expect(buscarRaias(raias, 'teste 99')).toHaveLength(0)
    expect(buscarRaias(raias, 'rock')).toHaveLength(1)
    expect(buscarRaias(raias, '')).toHaveLength(1)
  })
})

describe('contadoresKanban', () => {
  it('conta por tipo e resolvidas', () => {
    const critico = grupo({
      chaveLocal: 'A',
      tipo: 'CRITICO',
      eventos: [
        { id: 'e1', status: 'AUTORIZADO' },
        { id: 'e2', status: 'AUTORIZADO' },
      ],
      blocos: [
        { eventoId: 'e1', inicio: ['2026-11-14', 18 * 60], fim: ['2026-11-15', 0] },
        { eventoId: 'e2', inicio: ['2026-11-14', 20 * 60], fim: ['2026-11-15', 0] },
      ],
    })
    const cotacao = grupo({
      chaveLocal: 'B',
      tipo: 'COTACAO_MULTIPLA',
      eventos: [
        { id: 'e3', status: 'PENDENTE' },
        { id: 'e4', status: 'PENDENTE' },
      ],
      blocos: [
        { eventoId: 'e3', inicio: ['2026-11-16', 18 * 60], fim: ['2026-11-17', 0] },
        { eventoId: 'e4', inicio: ['2026-11-16', 20 * 60], fim: ['2026-11-17', 0] },
      ],
    })
    const raias = montarRaias([critico], new Map([[idDaRaia(cotacao), cotacao]]))
    expect(contadoresKanban(raias)).toEqual({
      critico: 1,
      atencao: 0,
      cotacao: 1,
      resolvidos: 1,
    })
  })
})

describe('destinosDe', () => {
  it('oferece as outras três colunas', () => {
    expect(destinosDe('PENDENTE')).toEqual<readonly ColunaKanban[]>([
      'AUTORIZADO',
      'INDEFERIDO',
      'DESISTENTE',
    ])
    expect(destinosDe('DESISTENTE')).toEqual<readonly ColunaKanban[]>([
      'PENDENTE',
      'AUTORIZADO',
      'INDEFERIDO',
    ])
  })
})

describe('indiceDeConflitos', () => {
  const critico = grupo({
    chaveLocal: 'PRACA A',
    tipo: 'CRITICO',
    eventos: [
      { id: 'e1', status: 'AUTORIZADO' },
      { id: 'e2', status: 'PENDENTE' },
    ],
    blocos: [
      { eventoId: 'e1', inicio: ['2026-11-14', 18 * 60], fim: ['2026-11-15', 0] },
      { eventoId: 'e2', inicio: ['2026-11-14', 20 * 60], fim: ['2026-11-15', 0] },
    ],
  })
  const atencao = grupo({
    chaveLocal: 'PRACA B',
    tipo: 'ATENCAO',
    eventos: [
      { id: 'e3', status: 'PENDENTE' },
      { id: 'e4', status: 'PENDENTE' },
    ],
    blocos: [
      { eventoId: 'e3', inicio: ['2026-11-20', 8 * 60], fim: ['2026-11-21', 0] },
      { eventoId: 'e4', inicio: ['2026-11-20', 9 * 60], fim: ['2026-11-21', 0] },
    ],
  })

  it('mapeia cada evento para o tipo e a raia do seu grupo', () => {
    const indice = indiceDeConflitos([critico, atencao])
    expect(indice.get('e1')).toEqual({
      tipo: 'CRITICO',
      rotulo: 'Crítico',
      raiaId: idDaRaia(critico),
    })
    expect(indice.get('e3')?.rotulo).toBe('Atenção')
    expect(indice.get('e3')?.raiaId).toBe(idDaRaia(atencao))
  })

  it('não inventa conflito para evento fora dos grupos', () => {
    expect(indiceDeConflitos([critico]).get('e3')).toBeUndefined()
    expect(indiceDeConflitos([]).size).toBe(0)
  })
})

describe('textoDaJanela', () => {
  it('mostra a janela do grupo', () => {
    const g = grupo({
      chaveLocal: 'A',
      eventos: [
        { id: 'e1', status: 'PENDENTE' },
        { id: 'e2', status: 'PENDENTE' },
      ],
      blocos: [
        { eventoId: 'e1', inicio: ['2026-11-07', 8 * 60], fim: ['2026-11-29', 0] },
        { eventoId: 'e2', inicio: ['2026-11-14', 18 * 60], fim: ['2026-11-15', 0] },
      ],
    })
    expect(textoDaJanela(g)).toBe('07/11/2026 À 28/11/2026')
  })
})
