import { computed, ref, shallowRef, watch, type ComputedRef, type Ref } from 'vue'
import { useRouter } from 'vue-router'
import { COLUNAS_EVENTO, COLUNA_POR_CHAVE } from '@/components/tabela/colunasEvento'
import { carregarEventosDoResponsavel } from '@/services/eventos'
import { useAuthStore } from '@/stores/auth'
import type { FiltrosDashboard } from '@/types/dashboard'
import type { Evento, Ocorrencia } from '@/types/evento'
import type { EstadoTabela, LinhaTabela } from '@/types/tabela'
import {
  ordenarLinhas,
  paginar,
  textoMostrando,
  type OrdenacaoTabela,
} from '@/utils/tabela'
import { montarLinhasContribuinte } from '@/utils/tabelaContribuinte'

/**
 * Tabela de eventos de um contribuinte no dashboard tributário: carrega os
 * eventos do responsável escolhido, aplica o mesmo recorte global do
 * dashboard, ordena, pagina e controla o modal de detalhe do evento.
 */

export interface TabelaContribuinteProps {
  readonly responsavel: string
  readonly filtros: FiltrosDashboard
  readonly eAdmin: boolean
}

export interface TabelaContribuinteEmits {
  (e: 'fechar'): void
  /** Disparado após excluir um evento no detalhe, para o dashboard recarregar. */
  (e: 'atualizado'): void
}

export interface TabelaContribuinteApi {
  readonly titulo: ComputedRef<string>
  readonly linhas: ComputedRef<readonly LinhaTabela<Evento>[]>
  readonly colunas: typeof COLUNAS_EVENTO
  readonly ordenacao: Ref<OrdenacaoTabela>
  readonly termos: readonly string[]
  readonly estado: ComputedRef<EstadoTabela>
  readonly textoMostrando: ComputedRef<string>
  readonly pagina: ComputedRef<number>
  readonly totalPaginas: ComputedRef<number>
  readonly mensagemErro: Ref<string>
  readonly eventoDetalhe: Ref<Evento | null>
  cicloOrdenacao(chave: string): void
  mudarPagina(pagina: number): void
  abrirDetalhe(evento: Evento): void
  fecharDetalhe(): void
  editarDetalhe(): void
  aoExcluir(): void
  fechar(): void
}

export function useTabelaContribuinte(
  props: TabelaContribuinteProps,
  emit: TabelaContribuinteEmits,
): TabelaContribuinteApi {
  const router = useRouter()
  const auth = useAuthStore()
  const podeEscrever = computed<boolean>(() => auth.podeEscrever)
  const eventos = shallowRef<readonly Evento[]>([])
  const ocorrencias = shallowRef<ReadonlyMap<string, readonly Ocorrencia[]>>(new Map())
  const carregando = ref(false)
  const mensagemErro = ref('')
  const pagina = ref(1)
  const ordenacao = ref<OrdenacaoTabela>({ chave: 'data', direcao: 'CRESCENTE' })
  const eventoDetalhe = ref<Evento | null>(null)
  const termos: readonly string[] = []

  let token = 0

  async function carregar(): Promise<void> {
    const meu = ++token
    carregando.value = true
    mensagemErro.value = ''
    try {
      const resultado = await carregarEventosDoResponsavel(props.responsavel)
      if (meu !== token) return
      eventos.value = resultado.eventos
      ocorrencias.value = resultado.ocorrencias
    } catch (e) {
      if (meu !== token) return
      mensagemErro.value =
        e instanceof Error ? e.message : 'Falha ao carregar os eventos do contribuinte.'
      eventos.value = []
      ocorrencias.value = new Map()
    } finally {
      if (meu === token) carregando.value = false
    }
  }

  watch(
    () => props.responsavel,
    () => {
      pagina.value = 1
      eventoDetalhe.value = null
      void carregar()
    },
    { immediate: true },
  )

  watch(
    () => props.filtros,
    () => {
      // O recorte é aplicado localmente sobre os eventos já carregados do
      // contribuinte; mudar filtros só volta à primeira página.
      pagina.value = 1
    },
    { deep: true },
  )

  const titulo = computed<string>(() => `Eventos de ${props.responsavel}`)

  const linhasBase = computed<readonly LinhaTabela<Evento>[]>(() =>
    montarLinhasContribuinte(eventos.value, ocorrencias.value, props.filtros),
  )

  const linhasOrdenadas = computed<readonly LinhaTabela<Evento>[]>(() =>
    ordenarLinhas(
      linhasBase.value,
      COLUNA_POR_CHAVE.get(ordenacao.value.chave),
      ordenacao.value.direcao,
    ),
  )

  const paginacao = computed(() => paginar(linhasOrdenadas.value, pagina.value))
  const linhas = computed<readonly LinhaTabela<Evento>[]>(() => paginacao.value.linhas)
  const paginaAtual = computed<number>(() => paginacao.value.pagina)
  const totalPaginas = computed<number>(() => paginacao.value.totalPaginas)
  const texto = computed<string>(() =>
    textoMostrando(linhasOrdenadas.value.length, paginaAtual.value),
  )

  const estado = computed<EstadoTabela>(() => {
    if (mensagemErro.value.length > 0) return 'ERRO'
    if (carregando.value) return 'CARREGANDO'
    if (eventos.value.length === 0) return 'VAZIO_TODOS'
    if (linhasBase.value.length === 0) return 'VAZIO_BUSCA'
    return 'PRONTO'
  })

  function cicloOrdenacao(chave: string): void {
    if (ordenacao.value.chave !== chave) {
      ordenacao.value = { chave, direcao: 'CRESCENTE' }
    } else {
      ordenacao.value = {
        chave,
        direcao:
          ordenacao.value.direcao === 'CRESCENTE'
            ? 'DECRESCENTE'
            : ordenacao.value.direcao === 'DECRESCENTE'
              ? 'NENHUMA'
              : 'CRESCENTE',
      }
    }
    pagina.value = 1
  }

  function mudarPagina(nova: number): void {
    if (nova >= 1 && nova <= totalPaginas.value) pagina.value = nova
  }

  function abrirDetalhe(evento: Evento): void {
    eventoDetalhe.value = evento
  }

  function fecharDetalhe(): void {
    eventoDetalhe.value = null
  }

  function editarDetalhe(): void {
    if (!podeEscrever.value) return
    const evento = eventoDetalhe.value
    if (evento === null) return
    eventoDetalhe.value = null
    void router.push({
      path: '/tabela',
      query: { q: evento.numeroProcesso, esc: 'TODOS' },
    })
  }

  function aoExcluir(): void {
    if (!podeEscrever.value) return
    eventoDetalhe.value = null
    emit('atualizado')
    void carregar()
  }

  function fechar(): void {
    eventoDetalhe.value = null
    emit('fechar')
  }

  return {
    titulo,
    linhas,
    colunas: COLUNAS_EVENTO,
    ordenacao,
    termos,
    estado,
    textoMostrando: texto,
    pagina: paginaAtual,
    totalPaginas,
    mensagemErro,
    eventoDetalhe,
    cicloOrdenacao,
    mudarPagina,
    abrirDetalhe,
    fecharDetalhe,
    editarDetalhe,
    aoExcluir,
    fechar,
  }
}
