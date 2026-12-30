import { computed, onScopeDispose, ref, watch, type ComputedRef, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  carregarEvento,
  anosDisponiveis,
  carregarTiposEspaco,
  type TipoEspaco,
} from '@/services/eventos'
import { carregarBairros, carregarNaturezas } from '@/services/importacao-db'
import { mudarStatus } from '@/services/conflitos'
import { useAuthStore } from '@/stores/auth'
import { useCacheConflitosStore } from '@/stores/cacheConflitos'
import { useCacheEventosStore } from '@/stores/cacheEventos'
import { useEdicaoEventos } from './useEdicaoEventos'
import type { DataISO } from '@/types/tempo'
import type { Evento } from '@/types/evento'
import type { EventoConflitanteResumo, GrupoConflito } from '@/types/conflito'
import type { Bairro, Natureza } from '@/types/catalogo'
import type { StatusEvento } from '@/types/evento'
import { createRpcCache, TTL } from './useRpcCache'
import type {
  ColunaKanban,
  ContadoresKanban,
  FiltrosKanban,
  RaiaKanban,
  RaiaVisao,
} from '@/types/kanban'
import { FILTROS_KANBAN_VAZIOS } from '@/types/kanban'
import {
  buscarRaias,
  colunasDaRaia,
  contadoresKanban,
  destinosDe,
  filtrarRaias,
  grupoResolvido,
  idDaRaia,
  montarRaias,
  textoDaJanela,
  textoDoBloco,
} from '@/utils/kanban'
import { hojeMaceio } from '@/utils/datas'

/**
 * Estado do kanban de conflitos (Feature 4, seção 7.6): detecção sob demanda
 * por mês (RF-4.9), raias com as quatro colunas de status (RF-4.1/RF-4.2),
 * movimentação de cards com confirmação e observação (RF-4.3/RF-4.10),
 * ofertas em lote após autorizar (RF-4.10), raias "Resolvida" como snapshot
 * da sessão (RF-4.4), filtros, busca e contadores (RF-4.6). O período ano/mês
 * fica sincronizado na URL (RF-G4), como na tabela mensal.
 */

const ATRASO_BUSCA_MS = 150
/** Observação padrão do indeferimento em lote (RF-4.10), em caixa alta. */
const OBSERVACAO_LOTE = 'INDEFERIDO EM LOTE APÓS AUTORIZAÇÃO'

export type EstadoKanban = 'CARREGANDO' | 'ERRO' | 'PRONTO'

/** Um movimento pendente de confirmação (de/para AUTORIZADO, RF-4.3). */
export interface PedidoMover {
  readonly raiaId: string
  readonly eventoId: string
  readonly destino: StatusEvento
}

export interface KanbanApi {
  // Período e estado
  readonly ano: Ref<number>
  readonly mes: Ref<number>
  readonly estado: Ref<EstadoKanban>
  readonly mensagemErro: Ref<string>
  readonly anos: Ref<readonly number[]>
  // Filtros e busca (RF-4.6)
  readonly filtros: Ref<FiltrosKanban>
  readonly busca: Ref<string>
  readonly temFiltro: ComputedRef<boolean>
  readonly naturezas: Ref<readonly Natureza[]>
  readonly tiposEspaco: Ref<readonly TipoEspaco[]>
  readonly bairros: Ref<readonly Bairro[]>
  /** Bairros presentes nos grupos do período, para o filtro (RF-4.6). */
  readonly bairrosOpcoes: ComputedRef<readonly string[]>
  // Dados
  readonly raias: ComputedRef<readonly RaiaVisao[]>
  readonly contadores: ComputedRef<ContadoresKanban>
  readonly totalRaias: ComputedRef<number>
  // Ações de navegação
  aoSelecionarMes(evento: Event): void
  aoSelecionarAno(evento: Event): void
  aoDigitarBusca(evento: Event): void
  aoMudarBairro(evento: Event): void
  aoMudarNatureza(evento: Event): void
  aoMudarTipoEspaco(evento: Event): void
  aoAlternarPorte(evento: Event): void
  aoMudarSituacao(evento: Event): void
  limparFiltros(): void
  mesAnterior(): void
  proximoMes(): void
  irParaHoje(): void
  recarregar(): void
  // Movimentação (RF-4.3/RF-4.10)
  readonly movendoId: Ref<string | null>
  readonly arrastandoId: Ref<string | null>
  readonly erroMovimento: Ref<string>
  readonly destinos: (evento: EventoConflitanteResumo) => readonly ColunaKanban[]
  pedirMover(raiaId: string, eventoId: string, destino: ColunaKanban): void
  aoArrastar(eventoId: string): void
  aoTerminarArrasto(): void
  aoSoltar(raiaId: string, eventoId: string, destino: ColunaKanban): void
  // Diálogos de movimento
  readonly confirmacao: Ref<PedidoMover | null>
  readonly textoConfirmacao: ComputedRef<string>
  readonly pedidoObservacao: Ref<PedidoMover | null>
  readonly textoObservacao: Ref<string>
  readonly lote: Ref<{ raiaId: string } | null>
  readonly textoLote: ComputedRef<string>
  confirmarMover(): void
  cancelarMover(): void
  salvarObservacao(): void
  cancelarObservacao(): void
  confirmarLote(): void
  cancelarLote(): void
  // Detalhe e edição (RF-4.2 → RF-1.4)
  readonly eAdmin: ComputedRef<boolean>
  readonly podeEscrever: ComputedRef<boolean>
  readonly eventoAtivo: Ref<Evento | null>
  readonly formularioAberto: ComputedRef<boolean>
  readonly detalheAberto: ComputedRef<boolean>
  readonly mensagemAcao: Ref<string>
  readonly tituloModal: ComputedRef<string>
  /** Foco por grupo (RF-4.8): id da raia vindo de outra tela, pela URL. */
  readonly grupoFoco: Ref<string | null>
  limparFoco(): void
  abrirDetalhe(evento: EventoConflitanteResumo): void
  editarEventoAtivo(): void
  fecharEdicao(): void
  aoSalvarEvento(mensagem: string, primeiraData?: DataISO): void
  aoExcluirEvento(mensagem: string): void
  limparMensagem(): void
}

export function useKanban(): KanbanApi {
  const route = useRoute()
  const router = useRouter()
  const cacheEventos = useCacheEventosStore()
  const cacheConflitos = useCacheConflitosStore()
  const auth = useAuthStore()

  const hoje = hojeMaceio()
  const ano = ref<number>(Number(hoje.slice(0, 4)))
  const mes = ref<number>(Number(hoje.slice(5, 7)))

  const estado = ref<EstadoKanban>('CARREGANDO')
  const mensagemErro = ref<string>('')
  const grupos = ref<readonly GrupoConflito[]>([])
  /** Snapshots "Resolvida" da sessão (RF-4.4): raia → grupo no instante da decisão. */
  const resolvidas = ref<ReadonlyMap<string, GrupoConflito>>(new Map())
  const anos = ref<readonly number[]>([ano.value])
  const naturezas = ref<readonly Natureza[]>([])
  const tiposEspaco = ref<readonly TipoEspaco[]>([])
  const bairros = ref<readonly Bairro[]>([])

  const filtros = ref<FiltrosKanban>({ ...FILTROS_KANBAN_VAZIOS })
  const busca = ref<string>('')
  const buscaAplicada = ref<string>('')
  /** Foco por grupo (RF-4.8): a URL ?grupo=<raia> mostra só aquela raia. */
  const grupoFoco = ref<string | null>(null)

  // -------------------------------------------------------------------------
  // URL (RF-G4): ano, mês, busca e foco por grupo
  // -------------------------------------------------------------------------

  function aplicarQuery(query: Record<string, unknown>): void {
    const anoQuery = Number(query.ano)
    if (Number.isInteger(anoQuery) && anoQuery >= 1970 && anoQuery <= 2999) ano.value = anoQuery
    const mesQuery = Number(query.mes)
    if (Number.isInteger(mesQuery) && mesQuery >= 1 && mesQuery <= 12) mes.value = mesQuery
    const qQuery = query.q
    if (typeof qQuery === 'string') {
      busca.value = qQuery
      buscaAplicada.value = qQuery
    }
    const grupoQuery = query.grupo
    grupoFoco.value = typeof grupoQuery === 'string' && grupoQuery.length > 0 ? grupoQuery : null
  }

  aplicarQuery(route.query as Record<string, unknown>)

  watch(
    () => route.query,
    (novo) => {
      aplicarQuery(novo as Record<string, unknown>)
    },
  )

  watch(
    [ano, mes, buscaAplicada],
    () => {
      const query: Record<string, string> = {
        ano: String(ano.value),
        mes: String(mes.value),
      }
      if (buscaAplicada.value.length > 0) query.q = buscaAplicada.value
      if (grupoFoco.value !== null) query.grupo = grupoFoco.value
      void router.replace({ query })
    },
  )

  // -------------------------------------------------------------------------
  // Detecção (RF-4.9): RPC via cache compartilhado + cache do mês (detalhe e
  // filtro de tipo de espaço)
  // -------------------------------------------------------------------------

  async function carregar(): Promise<void> {
    estado.value = 'CARREGANDO'
    mensagemErro.value = ''
    try {
      const [gruposNovos] = await Promise.all([
        cacheConflitos.carregar(ano.value, mes.value),
        cacheEventos.carregar(ano.value, mes.value).catch(() => null),
      ])
      grupos.value = gruposNovos
      resolvidas.value = new Map()
      estado.value = 'PRONTO'
    } catch (e) {
      estado.value = 'ERRO'
      mensagemErro.value = e instanceof Error ? e.message : 'Falha ao detectar conflitos.'
    }
  }

  /** Foco (RF-4.8): mostra só a raia indicada por outra tela. */
  function limparFoco(): void {
    grupoFoco.value = null
    void router.replace({ query: { ano: String(ano.value), mes: String(mes.value) } })
  }

  watch([ano, mes], () => {
    void carregar()
  }, { immediate: true })

  async function carregarAuxiliares(): Promise<void> {
    // Cache TTL: catálogos 5 min, anos 10 min
    const cacheNaturezas = createRpcCache<readonly Natureza[]>()
    const cacheBairros = createRpcCache<readonly Bairro[]>()
    const cacheTiposEspaco = createRpcCache<readonly TipoEspaco[]>()
    const cacheAnos = createRpcCache<readonly number[]>()

    const [listaNaturezas, listaTipos, listaAnos, listaBairros] = await Promise.allSettled([
      cacheNaturezas.getOrFetch({}, carregarNaturezas, TTL.CATALOGO),
      cacheTiposEspaco.getOrFetch({}, carregarTiposEspaco, TTL.CATALOGO),
      cacheAnos.getOrFetch({}, anosDisponiveis, TTL.ANOS),
      cacheBairros.getOrFetch({}, carregarBairros, TTL.CATALOGO),
    ])
    if (listaNaturezas.status === 'fulfilled') naturezas.value = listaNaturezas.value
    if (listaTipos.status === 'fulfilled') tiposEspaco.value = listaTipos.value
    if (listaAnos.status === 'fulfilled') anos.value = listaAnos.value
    if (listaBairros.status === 'fulfilled') bairros.value = listaBairros.value
  }
  void carregarAuxiliares()

  /** Tipo de espaço de cada evento do mês (filtro RF-4.6), do cache compartilhado. */
  const tipoEspacoPorEvento = computed<ReadonlyMap<string, string>>(() => {
    const mapa = new Map<string, string>()
    const entrada = cacheEventos.entradaDe(ano.value, mes.value)
    if (entrada !== null && entrada.estado === 'PRONTO' && entrada.dados !== null) {
      for (const evento of entrada.dados.eventos) {
        mapa.set(evento.id, evento.tipoEspacoId ?? '')
      }
    }
    return mapa
  })

  // Debounce da busca (150 ms), como na tabela mensal.
  let timerBusca: ReturnType<typeof setTimeout> | undefined
  watch(busca, (valor) => {
    if (timerBusca !== undefined) clearTimeout(timerBusca)
    timerBusca = setTimeout(() => {
      buscaAplicada.value = valor
    }, ATRASO_BUSCA_MS)
  })
  onScopeDispose(() => {
    if (timerBusca !== undefined) clearTimeout(timerBusca)
  })

  // -------------------------------------------------------------------------
  // Pipeline: grupos → raias → filtros → busca → visão
  // -------------------------------------------------------------------------

  const raiasFiltradas = computed<readonly RaiaKanban[]>(() => {
    const todas = montarRaias(grupos.value, resolvidas.value)
    // Foco por grupo (RF-4.8): a raia indicada aparece mesmo com outros filtros.
    if (grupoFoco.value !== null) return todas.filter((raia) => raia.id === grupoFoco.value)
    return buscarRaias(
      filtrarRaias(todas, filtros.value, tipoEspacoPorEvento.value),
      buscaAplicada.value,
    )
  })

  const raiasBase = computed<readonly RaiaVisao[]>(() =>
    raiasFiltradas.value.map((raia) => ({
      raia,
      textoJanela: textoDaJanela(raia.grupo),
      colunas: colunasDaRaia(raia),
    })),
  )

  const contadores = computed<ContadoresKanban>(() => contadoresKanban(raiasFiltradas.value))

  const totalRaias = computed<number>(() => raiasBase.value.length)

  /** Bairros distintos dos grupos do período (RF-4.6): a tabela bairros pode
   * estar vazia; o filtro segue o que realmente existe nos conflitos. */
  const bairrosOpcoes = computed<readonly string[]>(() => {
    const nomes = new Set<string>()
    for (const grupo of grupos.value) {
      // Trajetos de corrida listam vários bairros no mesmo campo; o filtro
      // deve oferecer cada um deles separadamente.
      for (const segmento of grupo.bairroTexto.split(',')) {
        const nome = segmento.trim()
        if (nome.length > 0) nomes.add(nome)
      }
    }
    return [...nomes].sort((a, b) => a.localeCompare(b))
  })

  const temFiltro = computed<boolean>(() => {
    const f = filtros.value
    return (
      f.bairro !== '' ||
      f.naturezaId !== '' ||
      f.tipoEspacoId !== '' ||
      f.grandePorte !== null ||
      f.situacao !== 'TODOS'
    )
  })

  function raiaPorId(raiaId: string): RaiaVisao['raia'] | null {
    return montarRaias(grupos.value, resolvidas.value).find((r) => r.id === raiaId) ?? null
  }

  function grupoPorRaia(raiaId: string): GrupoConflito | null {
    return raiaPorId(raiaId)?.grupo ?? null
  }

  // -------------------------------------------------------------------------
  // Movimentação de cards (RF-4.3, RF-4.10)
  // -------------------------------------------------------------------------

  const movendoId = ref<string | null>(null)
  const arrastandoId = ref<string | null>(null)
  const erroMovimento = ref<string>('')
  const confirmacao = ref<PedidoMover | null>(null)
  const pedidoObservacao = ref<PedidoMover | null>(null)
  const textoObservacao = ref<string>('')
  const lote = ref<{ raiaId: string } | null>(null)

  function eventoDaRaia(raiaId: string, eventoId: string): EventoConflitanteResumo | null {
    return grupoPorRaia(raiaId)?.eventos.find((e) => e.id === eventoId) ?? null
  }

  function destinos(evento: EventoConflitanteResumo): readonly ColunaKanban[] {
    if (!podeEscrever.value) return []
    return destinosDe(evento.status)
  }

  function pedirMover(raiaId: string, eventoId: string, destino: ColunaKanban): void {
    if (!podeEscrever.value) {
      erroMovimento.value = 'Perfil de leitura não pode movimentar eventos.'
      return
    }
    const evento = eventoDaRaia(raiaId, eventoId)
    if (evento === null || evento.status === destino) return
    erroMovimento.value = ''
    // De/para AUTORIZADO pede confirmação (RF-4.3); os demais indeferidos e
    // desistências pedem a observação opcional (RF-4.3); PENDENTE é direto.
    if (destino === 'AUTORIZADO' || evento.status === 'AUTORIZADO') {
      confirmacao.value = { raiaId, eventoId, destino }
      return
    }
    if (destino === 'INDEFERIDO' || destino === 'DESISTENTE') {
      textoObservacao.value = ''
      pedidoObservacao.value = { raiaId, eventoId, destino }
      return
    }
    void executarMover(raiaId, eventoId, destino, null)
  }

  function aoArrastar(eventoId: string): void {
    if (!podeEscrever.value) return
    arrastandoId.value = eventoId
  }

  function aoTerminarArrasto(): void {
    arrastandoId.value = null
  }

  function aoSoltar(raiaId: string, eventoId: string, destino: ColunaKanban): void {
    arrastandoId.value = null
    if (!podeEscrever.value) return
    pedirMover(raiaId, eventoId, destino)
  }

  /** Aplica o novo status localmente e decide se a raia vira "Resolvida". */
  function aplicarStatusLocal(raiaId: string, eventoId: string, destino: StatusEvento): void {
    const grupo = grupoPorRaia(raiaId)
    if (grupo === null) return
    const eventosNovos = grupo.eventos.map((e) =>
      e.id === eventoId ? { ...e, status: destino } : e,
    )
    const grupoNovo: GrupoConflito = { ...grupo, eventos: eventosNovos }
    grupos.value = grupos.value.map((g) => (g === grupo ? grupoNovo : g))

    if (grupoResolvido(grupoNovo)) {
      // Snapshot da raia resolvida (RF-4.4): permanece marcada até recarregar.
      const mapa = new Map(resolvidas.value)
      mapa.set(idDaRaia(grupoNovo), grupoNovo)
      resolvidas.value = mapa
      return
    }
    if (destino === 'AUTORIZADO') {
      const pendentes = grupoNovo.eventos.filter((e) => e.status === 'PENDENTE')
      if (pendentes.length > 0) lote.value = { raiaId } // RF-4.10
    }
    // O status mudou no banco: os caches (eventos e detecção, RF-4.9)
    // recarregam em background e a detecção confirma o estado local.
    cacheEventos.invalidarMes(ano.value, mes.value)
    void cacheEventos.carregar(ano.value, mes.value).catch(() => undefined)
    cacheConflitos.invalidarMes(ano.value, mes.value)
    void cacheConflitos
      .carregar(ano.value, mes.value)
      .then((gruposNovos) => {
        grupos.value = gruposNovos
      })
      .catch(() => undefined)
  }

  async function executarMover(
    raiaId: string,
    eventoId: string,
    destino: StatusEvento,
    observacao: string | null,
  ): Promise<void> {
    movendoId.value = eventoId
    erroMovimento.value = ''
    try {
      await mudarStatus(eventoId, destino, observacao)
      aplicarStatusLocal(raiaId, eventoId, destino)
    } catch (e) {
      erroMovimento.value = e instanceof Error ? e.message : 'Falha ao mover o card.'
    } finally {
      movendoId.value = null
    }
  }

  const textoConfirmacao = computed<string>(() => {
    const pedido = confirmacao.value
    if (pedido === null) return ''
    const evento = eventoDaRaia(pedido.raiaId, pedido.eventoId)
    if (evento === null) return ''
    if (pedido.destino === 'AUTORIZADO') {
      return (
        `Autorizar ${evento.numeroProcesso} — ${evento.nomeEvento}? ` +
        'Se outro evento já estiver AUTORIZADO para este local no mesmo período, ' +
        'a autorização será bloqueada pelo banco.'
      )
    }
    return (
      `Retirar a autorização de ${evento.numeroProcesso} — ${evento.nomeEvento} ` +
      `(mudar para ${pedido.destino})?`
    )
  })

  const textoLote = computed<string>(() => {
    const raia = lote.value === null ? null : grupoPorRaia(lote.value.raiaId)
    if (raia === null) return ''
    const pendentes = raia.eventos.filter((e) => e.status === 'PENDENTE')
    if (pendentes.length === 0) return ''
    const autorizado = raia.eventos.find((e) => e.status === 'AUTORIZADO') ?? null
    const blocosAutorizado =
      autorizado === null
        ? []
        : raia.blocos.filter((b) => b.eventoId === autorizado.id).map((b) => b.bloco)
    const datas = blocosAutorizado.map((b) => textoDoBloco(b.inicio, b.fim)).join('; ')
    const conflitantes = pendentes
      .filter((p) => {
        const blocos = raia.blocos
          .filter((b) => b.eventoId === p.id)
          .map((b) => b.bloco)
        return blocos.some((b) =>
          blocosAutorizado.some((a) => b.inicio < a.fim && a.inicio < b.fim),
        )
      })
      .map((p) => p.numeroProcesso)
    return (
      `Autorizar ${autorizado?.numeroProcesso ?? ''} ocupa o mesmo local e período (${datas}). ` +
      (conflitantes.length > 0
        ? `Conflito de período (dia e horário) no mesmo local com: ${conflitantes.join(', ')}. `
        : 'Nenhum pendente deste grupo conflita diretamente com ele. ') +
      'Os que continuarem pendente não poderão ser autorizados enquanto ele estiver autorizado. ' +
      'Indeferir é rejeitar formalmente o pedido — o cadastro segue ativo no histórico. ' +
      'Você pode cancelar e avaliar cada um individualmente.'
    )
  })

  function confirmarMover(): void {
    const pedido = confirmacao.value
    if (pedido === null || !podeEscrever.value) return
    confirmacao.value = null
    void executarMover(pedido.raiaId, pedido.eventoId, pedido.destino, null)
  }

  function cancelarMover(): void {
    confirmacao.value = null
  }

  function salvarObservacao(): void {
    const pedido = pedidoObservacao.value
    if (pedido === null || !podeEscrever.value) return
    const texto = textoObservacao.value.trim().toUpperCase()
    pedidoObservacao.value = null
    textoObservacao.value = ''
    void executarMover(pedido.raiaId, pedido.eventoId, pedido.destino, texto.length > 0 ? texto : null)
  }

  function cancelarObservacao(): void {
    pedidoObservacao.value = null
    textoObservacao.value = ''
  }

  async function confirmarLote(): Promise<void> {
    const raia = lote.value === null ? null : grupoPorRaia(lote.value.raiaId)
    lote.value = null
    if (raia === null || !podeEscrever.value) return
    const raiaId = idDaRaia(raia)
    movendoId.value = raiaId
    try {
      const pendentes = raia.eventos.filter((e) => e.status === 'PENDENTE')
      for (const pendente of pendentes) {
        await mudarStatus(pendente.id, 'INDEFERIDO', OBSERVACAO_LOTE)
      }
      // Aplica o resultado do lote de uma vez (o grupo pode ter resolvido).
      let grupoAtual = grupoPorRaia(raiaId) ?? raia
      grupoAtual = {
        ...grupoAtual,
        eventos: grupoAtual.eventos.map((e) =>
          e.status === 'PENDENTE' ? { ...e, status: 'INDEFERIDO' as StatusEvento } : e,
        ),
      }
      grupos.value = grupos.value.map((g) => (g === raia ? grupoAtual : g))
      if (grupoResolvido(grupoAtual)) {
        const mapa = new Map(resolvidas.value)
        mapa.set(idDaRaia(grupoAtual), grupoAtual)
        resolvidas.value = mapa
      }
      cacheEventos.invalidarMes(ano.value, mes.value)
      void cacheEventos.carregar(ano.value, mes.value).catch(() => undefined)
      cacheConflitos.invalidarMes(ano.value, mes.value)
      void cacheConflitos
        .carregar(ano.value, mes.value)
        .then((gruposNovos) => {
          grupos.value = gruposNovos
        })
        .catch(() => undefined)
    } catch (e) {
      erroMovimento.value = e instanceof Error ? e.message : 'Falha no indeferimento em lote.'
      void carregar()
    } finally {
      movendoId.value = null
    }
  }

  function cancelarLote(): void {
    lote.value = null
  }

  // -------------------------------------------------------------------------
  // Filtros e navegação
  // -------------------------------------------------------------------------

  function aoSelecionarMes(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement | null)?.value)
    if (Number.isInteger(valor) && valor >= 1 && valor <= 12) mes.value = valor
  }

  function aoSelecionarAno(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement | null)?.value)
    if (Number.isInteger(valor) && valor >= 1970 && valor <= 2999) ano.value = valor
  }

  function aoDigitarBusca(evento: Event): void {
    busca.value = (evento.target as HTMLInputElement | null)?.value ?? ''
  }

  function aoMudarBairro(evento: Event): void {
    filtros.value = {
      ...filtros.value,
      bairro: (evento.target as HTMLSelectElement | null)?.value ?? '',
    }
  }

  function aoMudarNatureza(evento: Event): void {
    filtros.value = {
      ...filtros.value,
      naturezaId: (evento.target as HTMLSelectElement | null)?.value ?? '',
    }
  }

  function aoMudarTipoEspaco(evento: Event): void {
    filtros.value = {
      ...filtros.value,
      tipoEspacoId: (evento.target as HTMLSelectElement | null)?.value ?? '',
    }
  }

  function aoAlternarPorte(evento: Event): void {
    const alvo = evento.target as HTMLInputElement | null
    filtros.value = {
      ...filtros.value,
      grandePorte: alvo?.checked === true ? true : null,
    }
  }

  function aoMudarSituacao(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement | null)?.value
    filtros.value = {
      ...filtros.value,
      situacao: valor === 'RESOLVIDOS' || valor === 'TODOS' ? valor : 'EM_CONFLITO',
    }
  }

  function limparFiltros(): void {
    filtros.value = { ...FILTROS_KANBAN_VAZIOS }
    busca.value = ''
    buscaAplicada.value = ''
  }

  function deslocarMes(delta: number): void {
    let novoMes = mes.value + delta
    let novoAno = ano.value
    if (novoMes < 1) {
      novoMes = 12
      novoAno -= 1
    }
    if (novoMes > 12) {
      novoMes = 1
      novoAno += 1
    }
    ano.value = novoAno
    mes.value = novoMes
  }

  function mesAnterior(): void {
    deslocarMes(-1)
  }

  function proximoMes(): void {
    deslocarMes(1)
  }

  function irParaHoje(): void {
    ano.value = Number(hoje.slice(0, 4))
    mes.value = Number(hoje.slice(5, 7))
  }

  function recarregar(): void {
    cacheConflitos.invalidarMes(ano.value, mes.value)
    void carregar()
  }

  // -------------------------------------------------------------------------
  // Detalhe e edição (RF-4.2 → RF-1.4): o card abre o modal de detalhe
  // -------------------------------------------------------------------------

  const edicao = useEdicaoEventos({
    aoConcluir: () => {
      cacheEventos.invalidar()
      // Datas/horário/endereço podem ter mudado: a detecção recomeça do zero.
      cacheConflitos.invalidar()
      void carregar()
      void carregarAuxiliares()
    },
  })

  function aoSalvarEvento(mensagem: string): void {
    edicao.aoSalvo(mensagem)
  }

  async function abrirDetalhe(evento: EventoConflitanteResumo): Promise<void> {
    const entrada = cacheEventos.entradaDe(ano.value, mes.value)
    const noCache = entrada?.dados?.eventos.find((e) => e.id === evento.id)
    if (noCache !== undefined) {
      edicao.abrirDetalhe(noCache)
      return
    }
    try {
      edicao.abrirDetalhe(await carregarEvento(evento.id))
    } catch (e) {
      erroMovimento.value = e instanceof Error ? e.message : 'Falha ao abrir o detalhe.'
    }
  }

  const eAdmin = computed<boolean>(() => auth.eAdmin)
  const podeEscrever = computed<boolean>(() => auth.podeEscrever)

  const tituloModal = computed<string>(() => {
    if (!edicao.formularioAberto.value) return 'Detalhe do evento'
    return edicao.eventoAtivo.value === null ? 'Novo evento' : 'Editar evento'
  })

  return {
    ano, mes, estado, mensagemErro, anos,
    filtros, busca, temFiltro, naturezas, tiposEspaco, bairros, bairrosOpcoes,
    raias: raiasBase,
    contadores,
    totalRaias,
    aoSelecionarMes, aoSelecionarAno, aoDigitarBusca, aoMudarBairro,
    aoMudarNatureza, aoMudarTipoEspaco, aoAlternarPorte, aoMudarSituacao,
    limparFiltros, mesAnterior, proximoMes, irParaHoje, recarregar,
    movendoId, arrastandoId, erroMovimento,
    destinos,
    pedirMover, aoArrastar, aoTerminarArrasto, aoSoltar,
    confirmacao, textoConfirmacao,
    pedidoObservacao, textoObservacao,
    lote, textoLote,
    confirmarMover, cancelarMover, salvarObservacao, cancelarObservacao,
    confirmarLote, cancelarLote,
    eAdmin,
    podeEscrever,
    eventoAtivo: edicao.eventoAtivo,
    formularioAberto: edicao.formularioAberto,
    detalheAberto: edicao.detalheAberto,
    mensagemAcao: edicao.mensagem,
    tituloModal,
    grupoFoco,
    limparFoco,
    abrirDetalhe,
    editarEventoAtivo: edicao.editar,
    fecharEdicao: edicao.fechar,
    aoSalvarEvento,
    aoExcluirEvento: edicao.aoExcluido,
    limparMensagem: edicao.limparMensagem,
  }
}
