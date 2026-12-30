import { describe, expect, it, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, reactive } from 'vue'
import type { FiltrosDashboard } from '@/types/dashboard'
import type { Evento, Ocorrencia } from '@/types/evento'
import type { TabelaContribuinteEmits, TabelaContribuinteProps } from './useTabelaContribuinte'

const mockPush = vi.hoisted(() => vi.fn())

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush }),
}))

vi.mock('@/services/eventos', () => ({
  carregarEventosDoResponsavel: vi.fn(),
}))

import { carregarEventosDoResponsavel } from '@/services/eventos'
import { useTabelaContribuinte } from './useTabelaContribuinte'
import { useAuthStore } from '@/stores/auth'
import { usarAuthEquipe } from './test-utils/auth'

function evento(id: string, alteracoes: Partial<Evento> = {}): Evento {
  return {
    id,
    numeroProcesso: `13000/${id}/2026`,
    solicitacao: '2026-01-01',
    nomeEvento: `Evento ${id}`,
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
    ...alteracoes,
  }
}

function ocorrencia(data: string): Ocorrencia {
  return { data, horario: { inicio: 600, fim: 720 } }
}

const FILTROS: FiltrosDashboard = {
  ano: 2026,
  mes: null,
  dataInicio: null,
  dataFim: null,
  bairros: [],
  status: '',
  naturezaId: '',
  apenasInterdicao: false,
  apenasGrandePorte: false,
}

type PropsMutaveis = { -readonly [K in keyof TabelaContribuinteProps]: TabelaContribuinteProps[K] }

function montar(alteracoes: Partial<TabelaContribuinteProps> = {}) {
  const props = reactive<PropsMutaveis>({
    responsavel: 'CONTRIBUINTE',
    filtros: FILTROS,
    eAdmin: true,
    ...alteracoes,
  })
  const emit = vi.fn() as unknown as TabelaContribuinteEmits & ReturnType<typeof vi.fn>
  const scope = effectScope()
  const api = scope.run(() => useTabelaContribuinte(props, emit))
  if (api === undefined) throw new Error('Composable não inicializou')
  return { props, emit, api, scope }
}

describe('useTabelaContribuinte', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
    usarAuthEquipe()
  })

  it('carrega os eventos do responsável e aplica o recorte global', async () => {
    vi.mocked(carregarEventosDoResponsavel).mockResolvedValue({
      eventos: [
        evento('b', { status: 'PENDENTE' }),
        evento('a'),
        evento('c', { interdicaoVia: true }),
      ],
      ocorrencias: new Map([
        ['a', [ocorrencia('2026-02-10')]],
        ['b', [ocorrencia('2026-02-05')]],
        ['c', [ocorrencia('2026-02-12')]],
      ]),
    })
    const { api, scope } = montar()

    await vi.waitFor(() => expect(api.estado.value).toBe('PRONTO'))

    expect(carregarEventosDoResponsavel).toHaveBeenCalledWith('CONTRIBUINTE')
    expect(api.titulo.value).toBe('Eventos de CONTRIBUINTE')
    expect(api.linhas.value.map((linha) => linha.item.id)).toEqual(['b', 'a', 'c'])
    expect(api.totalPaginas.value).toBe(1)
    expect(api.textoMostrando.value).toBe('Mostrando 1–3 de 3')

    api.ordenacao.value = { chave: 'data', direcao: 'DECRESCENTE' }
    expect(api.linhas.value.map((linha) => linha.item.id)).toEqual(['c', 'a', 'b'])
    scope.stop()
  })

  it('filtra no cliente sem nova consulta e volta à primeira página', async () => {
    vi.mocked(carregarEventosDoResponsavel).mockResolvedValue({
      eventos: [evento('a'), evento('b', { status: 'PENDENTE' })],
      ocorrencias: new Map([
        ['a', [ocorrencia('2026-02-10')]],
        ['b', [ocorrencia('2026-02-10')]],
      ]),
    })
    const { props, api, scope } = montar()
    await vi.waitFor(() => expect(api.estado.value).toBe('PRONTO'))

    props.filtros = { ...FILTROS, status: 'PENDENTE' }
    await vi.waitFor(() =>
      expect(api.linhas.value.map((linha) => linha.item.id)).toEqual(['b']),
    )
    expect(carregarEventosDoResponsavel).toHaveBeenCalledTimes(1)

    props.filtros = { ...FILTROS, status: 'INDEFERIDO' }
    await vi.waitFor(() => expect(api.estado.value).toBe('VAZIO_BUSCA'))
    expect(api.linhas.value).toEqual([])
    scope.stop()
  })

  it('recarrega ao trocar o responsável e expõe erro de consulta', async () => {
    vi.mocked(carregarEventosDoResponsavel)
      .mockResolvedValueOnce({
        eventos: [evento('a')],
        ocorrencias: new Map([['a', [ocorrencia('2026-02-10')]]]),
      })
      .mockRejectedValueOnce(new Error('Falha ao carregar'))
    const { props, api, scope } = montar()
    await vi.waitFor(() => expect(api.estado.value).toBe('PRONTO'))

    props.responsavel = 'OUTRO CONTRIBUINTE'
    await vi.waitFor(() => expect(api.estado.value).toBe('ERRO'))

    expect(carregarEventosDoResponsavel).toHaveBeenLastCalledWith('OUTRO CONTRIBUINTE')
    expect(api.mensagemErro.value).toBe('Falha ao carregar')
    expect(api.linhas.value).toEqual([])
    scope.stop()
  })

  it('abre o detalhe, navega para a edição e recarrega após exclusão', async () => {
    vi.mocked(carregarEventosDoResponsavel).mockResolvedValue({
      eventos: [evento('a')],
      ocorrencias: new Map([['a', [ocorrencia('2026-02-10')]]]),
    })
    const { emit, api, scope } = montar()
    await vi.waitFor(() => expect(api.estado.value).toBe('PRONTO'))

    const alvo = evento('a')
    api.abrirDetalhe(alvo)
    expect(api.eventoDetalhe.value?.id).toBe(alvo.id)

    api.editarDetalhe()
    expect(mockPush).toHaveBeenCalledWith({
      path: '/tabela',
      query: { q: '13000/a/2026', esc: 'TODOS' },
    })
    expect(api.eventoDetalhe.value).toBeNull()

    api.aoExcluir()
    await vi.waitFor(() => expect(carregarEventosDoResponsavel).toHaveBeenCalledTimes(2))
    expect(emit).toHaveBeenCalledWith('atualizado')

    api.fechar()
    expect(emit).toHaveBeenCalledWith('fechar')
    scope.stop()
  })

  it('bloqueia edição para o perfil LEITURA', async () => {
    vi.mocked(carregarEventosDoResponsavel).mockResolvedValue({
      eventos: [evento('a')],
      ocorrencias: new Map([['a', [ocorrencia('2026-02-10')]]]),
    })
    useAuthStore().papel = 'LEITURA'
    const { api, scope } = montar()
    await vi.waitFor(() => expect(api.estado.value).toBe('PRONTO'))

    api.abrirDetalhe(evento('a'))
    api.editarDetalhe()
    expect(mockPush).not.toHaveBeenCalled()
    expect(api.eventoDetalhe.value?.id).toBe('a')
    scope.stop()
  })
})
