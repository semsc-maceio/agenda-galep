import { computed, onMounted, onScopeDispose, ref, shallowRef, watch, type ComputedRef, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { COLUNA_POR_CHAVE, ROTULOS_STATUS, textosDaLinha } from '@/components/tabela/colunasEvento'
import {
  anosDisponiveis,
  buscarEmTodos,
  carregarDadosDoPeriodo,
  carregarTiposEspaco,
  type EventosDoMes,
  primeiraDataNoMes,
  type PeriodoEventos,
  type TipoEspaco,
} from '@/services/eventos'
import { carregarBairros, carregarNaturezas } from '@/services/importacao-db'
import { useAuthStore } from '@/stores/auth'
import { useCacheConflitosStore } from '@/stores/cacheConflitos'
import { useCacheEventosStore } from '@/stores/cacheEventos'
import { destinoDaDataEvento, useEdicaoEventos } from './useEdicaoEventos'
import type { DestinoMensagem, ModoEdicao } from './useEdicaoEventos'
import { useRascunhoTabela } from './useRascunhoTabela'
import { useMaximizado } from './useMaximizado'
import { useSelecaoEventos } from './useSelecaoEventos'
import { useExportacaoEventos } from './useExportacaoEventos'
import type { FormatoExportacao } from '@/services/auditoria'
import {
  adicionarDias,
  diasDaOcorrencia,
  diasDesdeEpoca,
  hojeMaceio,
} from '@/utils/datas'
import { formatarDataBR, formatarMesAno, nomeMes } from '@/utils/formatacao'
import { createRpcCache, TTL } from './useRpcCache'
import {
  assinaturaFiltroRascunho,
  buscarLinhas,
  filtrarEventos,
  filtrarPorRascunho,
  ordenarLinhas,
  paginar,
  separarTermos,
  temFiltroAtivo,
  textoMostrando,
  type OrdenacaoTabela,
} from '@/utils/tabela'
import { STATUSES_EVENTO } from '@/types/evento'
import type { Evento, StatusEvento } from '@/types/evento'
import type { DataISO, IntervaloDatas } from '@/types/tempo'
import type { Bairro, Natureza } from '@/types/catalogo'
import type { CampoEvento } from '@/types/formulario'
import type { RascunhoTabelaVisao } from '@/types/rascunho'
import type {
  EstadoTabela,
  FiltroRascunho,
  FiltrosEvento,
  IndicadorLinha,
  LinhaTabela,
} from '@/types/tabela'
import { FILTROS_VAZIOS, FILTRO_RASCUNHO_VAZIO } from '@/types/tabela'
import { indiceDeConflitos, ROTULOS_TIPO_CONFLITO } from '@/utils/kanban'

/**
 * Estado completo da TabelaView (seção 8 + RF-G4/RT-8): navegação mensal com
 * escopo "Neste mês"/"Todos", busca com debounce de 150 ms e cancelamento por
 * token, filtros combináveis, ordenação em ciclo e sincronização da URL.
 * A fonte de dados do mês é o cache compartilhado (RF-1.6).
 */

export type EscopoBusca = 'MES' | 'TODOS'

const ATRASO_BUSCA_MS = 150

export interface TabelaMensalApi {
  // Estado exposto à visão
  readonly ano: Ref<number>
  readonly mes: Ref<number>
  readonly pagina: Ref<number>
  readonly escopo: Ref<EscopoBusca>
  readonly busca: Ref<string>
  readonly ordem: Ref<OrdenacaoTabela>
  readonly filtros: Ref<FiltrosEvento>
  readonly inicioPeriodoFiltro: Ref<string>
  readonly fimPeriodoFiltro: Ref<string>
  readonly periodoFiltroAtivo: ComputedRef<boolean>
  readonly periodoFiltroIncompleto: ComputedRef<boolean>
  readonly periodoFiltroInvalido: ComputedRef<boolean>
  readonly erroPeriodoFiltro: Ref<string>
  readonly estado: ComputedRef<EstadoTabela>
  readonly mensagemErro: Ref<string>
  readonly temFiltro: ComputedRef<boolean>
  // Dados derivados
  readonly linhasPagina: ComputedRef<readonly LinhaTabela<Evento>[]>
  readonly termos: ComputedRef<readonly string[]>
  readonly totalPaginas: ComputedRef<number>
  readonly textoResultados: ComputedRef<string>
  readonly totalRegistros: ComputedRef<number>
  readonly rotuloPeriodo: ComputedRef<string>
  // Opções dos controles
  readonly statuses: typeof STATUSES_EVENTO
  readonly rotulosStatus: typeof ROTULOS_STATUS
  readonly anos: Ref<readonly number[]>
  readonly naturezas: Ref<readonly Natureza[]>
  readonly tiposEspaco: Ref<readonly TipoEspaco[]>
  // Ações
  aoDigitarBusca(evento: Event): void
  aoSelecionarMes(evento: Event): void
  aoSelecionarAno(evento: Event): void
  aoMudarStatus(evento: Event): void
  aoMudarNatureza(evento: Event): void
  aoMudarTipoEspaco(evento: Event): void
  aoAlternarPorte(evento: Event): void
  aoAlternarInterdicao(evento: Event): void
  limparFiltros(): void
  definirEscopo(novo: EscopoBusca): void
  cicloOrdenacao(chave: string): void
  mudarPagina(pagina: number): void
  mesAnterior(): void
  proximoMes(): void
  irParaMes(novoAno: number, novoMes: number): void
  // Edição de eventos (Marco 3)
  readonly eAdmin: ComputedRef<boolean>
  readonly podeEscrever: ComputedRef<boolean>
  readonly bairros: Ref<readonly Bairro[]>
  readonly modoEdicao: Ref<ModoEdicao>
  readonly eventoAtivo: Ref<Evento | null>
  readonly formularioAberto: ComputedRef<boolean>
  readonly detalheAberto: ComputedRef<boolean>
  readonly mensagemAcao: Ref<string>
  readonly tituloModal: ComputedRef<string>
  abrirNovoEvento(): void
  abrirDetalheEvento(evento: Evento): void
  editarEventoAtivo(): void
  fecharEdicao(): void
  aoSalvarEvento(mensagem: string, primeiraData?: DataISO): void
  aoExcluirEvento(mensagem: string): void
  limparMensagem(): void
  // Linha de rascunho na tabela (RF-2.3)
  readonly rascunhoAtivo: Ref<boolean>
  readonly rascunhoVisao: ComputedRef<RascunhoTabelaVisao | null>
  /** Filtro progressivo do rascunho sobre as linhas da tabela. */
  readonly filtroRascunhoAtivo: ComputedRef<boolean>
  readonly filtroRascunhoSuspenso: Ref<boolean>
  readonly filtroRascunhoTexto: ComputedRef<string>
  alternarFiltroRascunho(): void
  readonly destinoMensagem: Ref<DestinoMensagem | null>
  salvarRascunho(): Promise<void>
  descartarRascunho(): void
  aoEditarCelulaRascunho(campo: CampoEvento, evento: Event): void
  aoFocarCelulaRascunho(campo: CampoEvento): void
  aoSairCelulaRascunho(campo: CampoEvento): void
  aoTeclarCelulaRascunho(campo: CampoEvento, evento: KeyboardEvent): void
  /** Abre o kanban filtrado no grupo do evento (RF-4.8). */
  abrirConflito(eventoId: string): Promise<void>
  irParaMesDaMensagem(): void
  /** true quando a tabela ocupa a viewport inteira (Esc desfaz). */
  readonly maximizado: Readonly<Ref<boolean>>
  alternarMaximizar(): void
  // Seleção e exportação institucional.
  readonly idsSelecionados: Readonly<Ref<ReadonlySet<string>>>
  readonly selecionadosCount: ComputedRef<number>
  readonly naoAutorizadosSelecionados: ComputedRef<number>
  alternarSelecao(evento: Evento, marcado: boolean): void
  alternarSelecaoPagina(linhas: readonly LinhaTabela<Evento>[], marcado: boolean): void
  limparSelecao(): void
  selecionarAutorizadosDoFiltro(): void
  selecionarAutorizadosFimDeSemana(): void
  manterApenasAutorizados(): void
  readonly painelExportacaoAberto: Ref<boolean>
  readonly exportando: Ref<boolean>
  readonly mensagemExportacao: Ref<string>
  readonly mensagemExportacaoErro: Ref<boolean>
  readonly imprimindo: Ref<boolean>
  readonly eventosImpressao: Readonly<Ref<readonly Evento[]>>
  readonly periodoImpressao: Readonly<Ref<IntervaloDatas | null>>
  abrirPainelExportacao(): void
  fecharPainelExportacao(): void
  exportarAgenda(formato: FormatoExportacao, periodo?: PeriodoEventos): Promise<void>
}

export function useTabelaMensal(): TabelaMensalApi {
  const route = useRoute()
  const router = useRouter()
  const { maximizado, alternarMaximizar } = useMaximizado()
  const cacheEventos = useCacheEventosStore()
  const cacheConflitos = useCacheConflitosStore()
  const auth = useAuthStore()

  const hoje = hojeMaceio()
  const ano = ref<number>(Number(hoje.slice(0, 4)))
  const mes = ref<number>(Number(hoje.slice(5, 7)))

  const escopo = ref<EscopoBusca>('MES')
  const busca = ref<string>('')
  const buscaAplicada = ref<string>('')
  const ordem = ref<OrdenacaoTabela>({ chave: 'data', direcao: 'CRESCENTE' })
  const filtros = ref<FiltrosEvento>({ ...FILTROS_VAZIOS })
  const inicioPeriodoFiltro = ref<string>('')
  const fimPeriodoFiltro = ref<string>('')
  const periodoFiltroInformado = computed<boolean>(
    () => inicioPeriodoFiltro.value.length > 0 || fimPeriodoFiltro.value.length > 0,
  )
  const periodoFiltroInvalido = computed<boolean>(
    () =>
      inicioPeriodoFiltro.value.length > 0 &&
      fimPeriodoFiltro.value.length > 0 &&
      inicioPeriodoFiltro.value > fimPeriodoFiltro.value,
  )
  const periodoFiltroAtivo = computed<boolean>(
    () =>
      inicioPeriodoFiltro.value.length > 0 &&
      fimPeriodoFiltro.value.length > 0 &&
      !periodoFiltroInvalido.value,
  )
  const periodoFiltroIncompleto = computed<boolean>(
    () =>
      periodoFiltroInformado.value &&
      (inicioPeriodoFiltro.value.length === 0 || fimPeriodoFiltro.value.length === 0),
  )

  const pagina = ref<number>(1)
  const mensagemErro = ref<string>('')
  const erroPeriodoFiltro = ref<string>('')
  const carregandoMes = ref<boolean>(false)
  const carregandoTodos = ref<boolean>(false)
  const carregandoPeriodoFiltro = ref<boolean>(false)
  const resultadosTodos = shallowRef<readonly Evento[]>([])
  const dadosPeriodoFiltro = shallowRef<EventosDoMes | null>(null)

  const anos = ref<readonly number[]>([ano.value])
  const naturezas = ref<readonly Natureza[]>([])
  const tiposEspaco = ref<readonly TipoEspaco[]>([])
  const bairros = ref<readonly Bairro[]>([])

  // -------------------------------------------------------------------------
  // Estado da URL (RF-G4/RT-8): mes/ano/p/ord/dir/q/esc
  // -------------------------------------------------------------------------

  function aplicarQuery(query: Record<string, unknown>): void {
    const anoQuery = Number(query.ano)
    if (Number.isInteger(anoQuery) && anoQuery >= 1970 && anoQuery <= 2999) ano.value = anoQuery
    const mesQuery = Number(query.mes)
    if (Number.isInteger(mesQuery) && mesQuery >= 1 && mesQuery <= 12) mes.value = mesQuery
    else if (mes.value === null) mes.value = new Date().getMonth() + 1
    const pQuery = Number(query.p)
    if (Number.isInteger(pQuery) && pQuery >= 1) pagina.value = pQuery
    const escQuery = query.esc
    if (escQuery === 'MES' || escQuery === 'TODOS') escopo.value = escQuery
    const qQuery = query.q
    if (typeof qQuery === 'string') {
      busca.value = qQuery
      buscaAplicada.value = qQuery
    }
    const statusQuery = query.status
    if (typeof statusQuery === 'string' && statusQuery.length > 0) {
      const statuses = statusQuery
        .split(',')
        .filter((s): s is StatusEvento => (STATUSES_EVENTO as readonly string[]).includes(s))
      filtros.value = { ...filtros.value, status: statuses }
    }
    const bairroQuery = query.bairro
    if (typeof bairroQuery === 'string' && bairroQuery.length > 0) {
      filtros.value = { ...filtros.value, bairroIds: [bairroQuery] }
    }
    if (query.interdicao === '1') {
      filtros.value = { ...filtros.value, interdicaoVia: true }
    }
    const ordQuery = query.ord
    const dirQuery = query.dir
    if (typeof ordQuery === 'string' && COLUNA_POR_CHAVE.has(ordQuery)) {
      ordem.value = {
        chave: ordQuery,
        direcao: dirQuery === 'DECRESCENTE' || dirQuery === 'NENHUMA' ? dirQuery : 'CRESCENTE',
      }
    }
  }

  aplicarQuery(route.query as Record<string, unknown>)

  watch(
    () => route.query,
    (novo) => {
      aplicarQuery(novo as Record<string, unknown>)
    },
  )

  watch(
    [ano, mes, pagina, ordem, buscaAplicada, escopo, filtros],
    () => {
      const query: Record<string, string> = {
        ano: String(ano.value),
        mes: String(mes.value),
        esc: escopo.value,
      }
      if (pagina.value > 1) query.p = String(pagina.value)
      if (ordem.value.chave !== 'data' || ordem.value.direcao !== 'CRESCENTE') {
        query.ord = ordem.value.chave
        query.dir = ordem.value.direcao
      }
      if (buscaAplicada.value.length > 0) query.q = buscaAplicada.value
      if (filtros.value.status.length > 0) query.status = filtros.value.status.join(',')
      if (filtros.value.bairroIds.length > 0) query.bairro = filtros.value.bairroIds.join(',')
      if (filtros.value.interdicaoVia === true) query.interdicao = '1'
      void router.replace({ query })
    },
  )

  // -------------------------------------------------------------------------
  // Carregamento do mês (cache compartilhado) e da busca em Todos
  // -------------------------------------------------------------------------

  let tokenBusca = 0

  async function carregarMes(): Promise<void> {
    if (cacheEventos.entradaDe(ano.value, mes.value)?.estado === 'PRONTO') return
    carregandoMes.value = true
    mensagemErro.value = ''
    try {
      await cacheEventos.carregar(ano.value, mes.value)
    } catch (e) {
      mensagemErro.value = e instanceof Error ? e.message : 'Falha ao carregar os eventos.'
    } finally {
      carregandoMes.value = false
    }
  }

  /**
   * Carrega os eventos de todos os períodos. Sem texto de busca, traz a lista
   * completa; com texto, filtra no servidor. Só a última resposta vale.
   */
  async function executarBuscaTodos(): Promise<void> {
    const termosAtuais = separarTermos(buscaAplicada.value)
    const meuToken = ++tokenBusca
    carregandoTodos.value = true
    mensagemErro.value = ''
    try {
      const eventos = await buscarEmTodos(termosAtuais)
      if (meuToken !== tokenBusca) return
      resultadosTodos.value = eventos
    } catch (e) {
      if (meuToken !== tokenBusca) return
      mensagemErro.value = e instanceof Error ? e.message : 'Falha ao carregar os eventos.'
    } finally {
      if (meuToken === tokenBusca) carregandoTodos.value = false
    }
  }

  watch([ano, mes], () => {
    void carregarMes()
  }, { immediate: true })

  let tokenPeriodoFiltro = 0
  watch(
    [inicioPeriodoFiltro, fimPeriodoFiltro],
    ([inicio, fim]) => {
      const meuToken = ++tokenPeriodoFiltro
      erroPeriodoFiltro.value = ''
      dadosPeriodoFiltro.value = null
      if (!periodoFiltroAtivo.value) {
        carregandoPeriodoFiltro.value = false
        return
      }

      carregandoPeriodoFiltro.value = true
      void carregarDadosDoPeriodo(inicio, fim)
        .then((dados) => {
          if (meuToken === tokenPeriodoFiltro) dadosPeriodoFiltro.value = dados
        })
        .catch((erro: unknown) => {
          if (meuToken !== tokenPeriodoFiltro) return
          erroPeriodoFiltro.value =
            erro instanceof Error ? erro.message : 'Falha ao carregar o período informado.'
        })
        .finally(() => {
          if (meuToken === tokenPeriodoFiltro) carregandoPeriodoFiltro.value = false
        })
    },
    { immediate: true },
  )

  // Escopo "Todos": carrega a lista completa (ou já filtrada pelo texto
  // aplicado, inclusive o que vem da URL) assim que o escopo é selecionado.
  watch(
    [buscaAplicada, escopo, periodoFiltroAtivo],
    () => {
      if (escopo.value === 'TODOS' && !periodoFiltroAtivo.value) {
        void executarBuscaTodos()
      } else {
        tokenBusca += 1
        carregandoTodos.value = false
      }
    },
    { immediate: true },
  )

  // Debounce da busca (150 ms): o input atualiza `busca`; a aplicada segue atrás.
  let timerBusca: ReturnType<typeof setTimeout> | undefined
  watch(busca, (valor) => {
    if (timerBusca !== undefined) clearTimeout(timerBusca)
    timerBusca = setTimeout(() => {
      buscaAplicada.value = valor
    }, ATRASO_BUSCA_MS)
  })
  onScopeDispose(() => {
    if (timerBusca !== undefined) clearTimeout(timerBusca)
    tokenPeriodoFiltro += 1
  })

  // Catálogos dos filtros e do formulário: cada consulta é independente para
  // que a falha de uma (rede, RLS) não esvazie as demais listas.
  // Cache TTL: catálogos 5 min, anos 10 min
  const cacheNaturezas = createRpcCache<readonly Natureza[]>()
  const cacheBairros = createRpcCache<readonly Bairro[]>()
  const cacheTiposEspaco = createRpcCache<readonly TipoEspaco[]>()
  const cacheAnos = createRpcCache<readonly number[]>()

  async function carregarAuxiliares(): Promise<void> {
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

  // -------------------------------------------------------------------------
  // Edição de eventos (Marco 3): modais de novo/detalhe/edição
  // -------------------------------------------------------------------------

  const edicao = useEdicaoEventos({
    aoConcluir: () => {
      // Datas podem mudar de mês: invalida o cache inteiro e recarrega.
      cacheEventos.invalidar()
      void carregarMes()
      if (escopo.value === 'TODOS') void executarBuscaTodos()
      void carregarAuxiliares()
      // A detecção de conflitos depende de status/datas/horário/endereço.
      cacheConflitos.invalidar()
      void cacheConflitos.carregar(ano.value, mes.value).catch(() => undefined)
    },
  })

  function aoSalvarEvento(mensagem: string, primeiraData?: DataISO): void {
    const destino = destinoDaDataEvento(primeiraData, ano.value, mes.value)
    if (destino === null) {
      edicao.aoSalvo(mensagem)
      return
    }
    edicao.aoSalvo(
      `Evento salvo em ${formatarMesAno(destino.mes, destino.ano)}.`,
      destino,
    )
  }

  // -------------------------------------------------------------------------
  // Linha de rascunho da tabela (RF-2.3): vive fora do pipeline de dados
  // -------------------------------------------------------------------------

  const rascunho = useRascunhoTabela({
    naturezas,
    tiposEspaco,
    aoCriado: (dataPrimeira) => {
      cacheEventos.invalidar()
      void carregarMes()
      if (escopo.value === 'TODOS') void executarBuscaTodos()
      void carregarAuxiliares()
      cacheConflitos.invalidar()
      void cacheConflitos.carregar(ano.value, mes.value).catch(() => undefined)
      const partes = dataPrimeira.split('-')
      const anoEvento = Number(partes[0])
      const mesEvento = Number(partes[1])
      if (!Number.isInteger(anoEvento) || !Number.isInteger(mesEvento)) {
        edicao.notificar('Evento criado com sucesso.')
        return
      }
      if (anoEvento !== ano.value || mesEvento !== mes.value) {
        edicao.notificar(`Evento salvo em ${formatarMesAno(mesEvento, anoEvento)}.`, {
          ano: anoEvento,
          mes: mesEvento,
        })
        void carregarMes()
      } else {
        edicao.notificar('Evento criado com sucesso.')
      }
    },
    buscarEventoPorId: (id) => {
      const mapa = cacheEventos.eventosPorId(ano.value, mes.value)
      if (!mapa) return undefined
      return mapa.get(id)
    },
  })

  function abrirNovoEvento(): void {
    if (!podeEscrever.value) return
    rascunho.abrir()
  }

  function irParaMesDaMensagem(): void {
    const destino = edicao.destino.value
    if (destino === null) return
    escopo.value = 'MES'
    irParaMes(destino.ano, destino.mes)
    edicao.limparMensagem()
  }

  const eAdmin = computed<boolean>(() => auth.eAdmin)
  const podeEscrever = computed<boolean>(() => auth.podeEscrever)

  const tituloModal = computed<string>(() => {
    if (!edicao.formularioAberto.value) return 'Detalhe do evento'
    return edicao.eventoAtivo.value === null ? 'Novo evento' : 'Editar evento'
  })

  // -------------------------------------------------------------------------
  // Pipeline de dados: base → filtros → busca → ordenação → paginação
  // -------------------------------------------------------------------------

  const cacheEntrada = computed(() => cacheEventos.entradaDe(ano.value, mes.value))

  // -------------------------------------------------------------------------
  // Indicadores de conflito (RF-4.8): detecção sob demanda do mês exibido,
  // compartilhada com o kanban via cacheConflitos.
  // -------------------------------------------------------------------------

  const indiceConflitos = computed(() =>
    indiceDeConflitos(cacheConflitos.entradaDe(ano.value, mes.value)?.grupos ?? []),
  )

  watch([ano, mes], () => {
    void cacheConflitos.carregar(ano.value, mes.value).catch(() => undefined)
  }, { immediate: true })

  /** Abre o kanban já filtrado no grupo do evento (RF-4.8). */
  async function abrirConflito(eventoId: string): Promise<void> {
    let conflito = indiceConflitos.value.get(eventoId)
    if (conflito === undefined && cacheConflitos.entradaDe(ano.value, mes.value)?.estado !== 'PRONTO') {
      // Detecção ainda em andamento: espera o mês ficar pronto para não perder o clique.
      await cacheConflitos.carregar(ano.value, mes.value).catch(() => [])
      conflito = indiceConflitos.value.get(eventoId)
    }
    if (conflito === undefined) return
    void router.push({
      path: '/kanban',
      query: { ano: String(ano.value), mes: String(mes.value), grupo: conflito.raiaId },
    })
  }

  /** Indicadores RT-10 no contexto do mês em exibição. */
  function linhasDoMes(): readonly LinhaTabela<Evento>[] {
    const dados = cacheEntrada.value
    if (dados === null || dados.estado !== 'PRONTO' || dados.dados === null) return []
    const prefixo = `${ano.value}-${String(mes.value).padStart(2, '0')}-`
    return dados.dados.eventos.map((evento) => {
      const ocorrencias = dados.dados?.ocorrencias.get(evento.id) ?? []
      const indicadores: IndicadorLinha[] = []
      const iniciaFora = ocorrencias.some(
        (o) => !o.data.startsWith(prefixo) &&
          diasDaOcorrencia(o).some((d) => d.startsWith(prefixo)),
      )
      if (iniciaFora) {
        indicadores.push({ tipo: 'INICIA_EM_OUTRO_MES', texto: 'Inicia no mês anterior' })
      } else {
        // Ocorrência que termina após a meia-noite: "continua em DD/MM/AAAA".
        const primeiraNoMes = ocorrencias.find((o) => o.data.startsWith(prefixo))
        if (primeiraNoMes !== undefined && primeiraNoMes.horario.fim >= 1440) {
          indicadores.push({
            tipo: 'CONTINUA_EM',
            texto: `continua em ${formatarDataBR(adicionarDias(primeiraNoMes.data, 1))}`,
          })
        }
      }
      const noMes = ocorrencias.filter((o) => o.data.startsWith(prefixo)).length
      if (noMes > 1) indicadores.push({ tipo: 'N_DATAS', texto: `${noMes} datas` })
      // Conflito do evento neste período (RF-4.8): ícone clicável com o tipo.
      const conflito = indiceConflitos.value.get(evento.id)
      if (conflito !== undefined) {
        indicadores.push({ tipo: 'CONFLITO', texto: ROTULOS_TIPO_CONFLITO[conflito.tipo] ?? '' })
      }
      return {
        item: evento,
        indicadores,
        valorData: primeiraDataNoMes(ocorrencias, prefixo),
      }
    })
  }

  function linhasDeTodos(): readonly LinhaTabela<Evento>[] {
    return resultadosTodos.value.map((evento) => ({
      item: evento,
      indicadores: [],
      valorData:
        evento.primeiraData === null || evento.primeiraData === undefined
          ? null
          : diasDesdeEpoca(evento.primeiraData),
    }))
  }

  function datasNoPeriodo(evento: Evento): readonly DataISO[] {
    const inicio = inicioPeriodoFiltro.value
    const fim = fimPeriodoFiltro.value
    const ocorrencias = dadosPeriodoFiltro.value?.ocorrencias.get(evento.id) ?? []
    const datas = new Set<DataISO>()
    for (const ocorrencia of ocorrencias) {
      for (const data of diasDaOcorrencia(ocorrencia)) {
        if (data >= inicio && data <= fim) datas.add(data)
      }
    }
    return [...datas].sort()
  }

  function linhasDoPeriodo(): readonly LinhaTabela<Evento>[] {
    const eventos = dadosPeriodoFiltro.value?.eventos ?? []
    return eventos.map((evento) => {
      const datas = datasNoPeriodo(evento)
      return {
        item: evento,
        indicadores:
          datas.length > 1
            ? [{ tipo: 'N_DATAS' as const, texto: `${datas.length} datas` }]
            : [],
        valorData: datas[0] === undefined ? null : diasDesdeEpoca(datas[0]),
      }
    })
  }

  const termos = computed<readonly string[]>(() => separarTermos(buscaAplicada.value))

  /**
   * Escopo "Todos": a tabela usa a lista completa (eventos de todos os
   * períodos), sem exigir texto de busca. O texto digitado apenas refina.
   */
  const buscaGlobalAtiva = computed<boolean>(
    () => escopo.value === 'TODOS' && !periodoFiltroAtivo.value,
  )

  const linhasBase = computed<readonly LinhaTabela<Evento>[]>(() => {
    if (periodoFiltroAtivo.value) return linhasDoPeriodo()
    return buscaGlobalAtiva.value ? linhasDeTodos() : linhasDoMes()
  })

  // -------------------------------------------------------------------------
  // Filtro progressivo do rascunho (RF-2.3): enquanto a linha é preenchida a
  // tabela estreita para as datas do rascunho e, com o endereço conferido,
  // para os eventos apontados (igual ou parecido). "Mostrar tudo" pausa.
  // -------------------------------------------------------------------------

  const filtroRascunho = computed<FiltroRascunho>(() => rascunho.filtro.value)
  const filtroRascunhoSuspenso = ref<boolean>(false)
  const filtroRascunhoAtivo = computed<boolean>(() => filtroRascunho.value.fase !== 'NENHUMA')

  // Filtro novo (outra data/local) reativa a filtragem que o usuário pausou.
  watch(
    () => assinaturaFiltroRascunho(filtroRascunho.value),
    () => {
      filtroRascunhoSuspenso.value = false
    },
  )

  const filtroEfetivo = computed<FiltroRascunho>(() =>
    filtroRascunhoAtivo.value && !filtroRascunhoSuspenso.value
      ? filtroRascunho.value
      : FILTRO_RASCUNHO_VAZIO,
  )

  const filtroRascunhoTexto = computed<string>(() => {
    const atual = filtroRascunho.value
    if (atual.fase === 'NENHUMA' || atual.de === null || atual.ate === null) return ''
    if (filtroRascunhoSuspenso.value) {
      return 'filtragem do rascunho pausada (busca e filtros continuam valendo).'
    }
    const periodo =
      atual.de === atual.ate
        ? `em ${formatarDataBR(atual.de)}`
        : `de ${formatarDataBR(atual.de)} a ${formatarDataBR(atual.ate)}`
    if (atual.fase === 'PERIODO') return `eventos ${periodo} (datas do rascunho).`
    const achados = atual.ids?.size ?? 0
    if (achados === 0) return `nenhum evento ${periodo} com Local igual ou parecido ao digitado.`
    return `eventos ${periodo} com Local igual ou parecido ao digitado.`
  })

  function alternarFiltroRascunho(): void {
    filtroRascunhoSuspenso.value = !filtroRascunhoSuspenso.value
  }

  /** Datas cobertas pelo evento: cache do mês; fora dele, a primeira data. */
  function datasDoEvento(evento: Evento): readonly DataISO[] {
    if (periodoFiltroAtivo.value) return datasNoPeriodo(evento)
    const noMes = cacheEntrada.value?.dados?.ocorrencias.get(evento.id)
    if (noMes !== undefined) {
      const datas: DataISO[] = []
      for (const ocorrencia of noMes) datas.push(...diasDaOcorrencia(ocorrencia))
      return datas
    }
    return evento.primeiraData === null || evento.primeiraData === undefined
      ? []
      : [evento.primeiraData]
  }

  const linhasFiltradas = computed<readonly LinhaTabela<Evento>[]>(() =>
    filtrarPorRascunho(
      filtrarEventos(linhasBase.value, filtros.value),
      filtroEfetivo.value,
      datasDoEvento,
    ),
  )

  const linhasBuscadas = computed<readonly LinhaTabela<Evento>[]>(() => {
    if (buscaGlobalAtiva.value) return linhasFiltradas.value // busca feita no servidor
    const resultado = buscarLinhas(linhasFiltradas.value, termos.value, textosDaLinha, (l) => l.item.observacoes)
    if (resultado.nasObservacoes.size === 0) return resultado.linhas
    return resultado.linhas.map((linha) =>
      resultado.nasObservacoes.has(linha.item)
        ? {
            ...linha,
            indicadores: [
              ...linha.indicadores,
              { tipo: 'NAS_OBSERVACOES' as const, texto: 'Achado nas observações' },
            ],
          }
        : linha,
    )
  })

  // -------------------------------------------------------------------------
  // Seleção institucional e exportação (Excel/PDF/resumo)
  // -------------------------------------------------------------------------

  const selecao = useSelecaoEventos({
    linhasFiltradas: () => linhasBuscadas.value,
    datasDoEvento,
  })
  const exportacao = useExportacaoEventos({ selecao })

  function alternarSelecao(evento: Evento, marcado: boolean): void {
    if (!podeEscrever.value) return
    selecao.alternar(evento, marcado)
  }

  function alternarSelecaoPagina(linhas: readonly LinhaTabela<Evento>[], marcado: boolean): void {
    if (!podeEscrever.value) return
    selecao.alternarPagina(linhas, marcado)
  }

  const linhasOrdenadas = computed<readonly LinhaTabela<Evento>[]>(() =>
    ordenarLinhas(linhasBuscadas.value, COLUNA_POR_CHAVE.get(ordem.value.chave), ordem.value.direcao),
  )

  const paginacao = computed(() => paginar(linhasOrdenadas.value, pagina.value))
  const linhasPagina = computed(() => paginacao.value.linhas)
  const totalPaginas = computed(() => paginacao.value.totalPaginas)
  const textoResultados = computed(() => textoMostrando(linhasOrdenadas.value.length, paginacao.value.pagina))
  const totalRegistros = computed<number>(() => linhasOrdenadas.value.length)
  const rotuloPeriodo = computed<string>(() => {
    if (periodoFiltroAtivo.value) {
      return `entre ${formatarDataBR(inicioPeriodoFiltro.value)} e ${formatarDataBR(fimPeriodoFiltro.value)}`
    }
    return buscaGlobalAtiva.value
      ? 'em todos os períodos'
      : `em ${nomeMes(mes.value)} de ${ano.value}`
  })

  const estado = computed<EstadoTabela>(() => {
    if (periodoFiltroAtivo.value && erroPeriodoFiltro.value.length > 0) return 'ERRO'
    if (!periodoFiltroAtivo.value && mensagemErro.value.length > 0) return 'ERRO'
    const ocupado = periodoFiltroAtivo.value
      ? carregandoPeriodoFiltro.value
      : buscaGlobalAtiva.value
        ? carregandoTodos.value
        : carregandoMes.value || cacheEntrada.value?.estado === 'CARREGANDO'
    if (ocupado) return 'CARREGANDO'
    if (linhasBase.value.length === 0) {
      if (periodoFiltroAtivo.value) {
        return termos.value.length > 0 ? 'VAZIO_BUSCA' : 'VAZIO_PERIODO'
      }
      if (buscaGlobalAtiva.value) {
        return termos.value.length > 0 ? 'VAZIO_BUSCA' : 'VAZIO_TODOS'
      }
      return 'VAZIO_PERIODO'
    }
    if (linhasOrdenadas.value.length === 0) {
      return filtroEfetivo.value.fase !== 'NENHUMA' ? 'VAZIO_RASCUNHO' : 'VAZIO_BUSCA'
    }
    return 'PRONTO'
  })

  // Paginação volta ao início quando o conjunto muda.
  watch(
    [
      ordem,
      filtros,
      buscaAplicada,
      escopo,
      ano,
      mes,
      inicioPeriodoFiltro,
      fimPeriodoFiltro,
      () => assinaturaFiltroRascunho(filtroEfetivo.value),
    ],
    () => {
      pagina.value = 1
    },
  )

  // -------------------------------------------------------------------------
  // Ações
  // -------------------------------------------------------------------------

  function aoDigitarBusca(evento: Event): void {
    const alvo = evento.target as HTMLInputElement | null
    busca.value = alvo?.value ?? ''
  }

  function aoSelecionarMes(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement | null)?.value)
    if (Number.isInteger(valor) && valor >= 1 && valor <= 12) mes.value = valor
  }

  function aoSelecionarAno(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement | null)?.value)
    if (Number.isInteger(valor) && valor >= 1970 && valor <= 2999) ano.value = valor
  }

  /** Filtro de status do desenho: um select de escolha única. */
  function aoMudarStatus(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement | null)?.value ?? ''
    const status = STATUSES_EVENTO.find((s) => s === valor)
    filtros.value = { ...filtros.value, status: status === undefined ? [] : [status] }
  }

  function aoMudarNatureza(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement | null)?.value ?? ''
    filtros.value = { ...filtros.value, naturezaIds: valor === '' ? [] : [valor] }
  }

  function aoMudarTipoEspaco(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement | null)?.value ?? ''
    filtros.value = { ...filtros.value, tipoEspacoIds: valor === '' ? [] : [valor] }
  }

  /** Caixa "Grande porte" do desenho: marcada = só eventos de grande porte. */
  function aoAlternarPorte(evento: Event): void {
    const alvo = evento.target as HTMLInputElement | null
    filtros.value = {
      ...filtros.value,
      grandePorte: alvo?.checked === true ? true : null,
    }
  }

  function aoAlternarInterdicao(evento: Event): void {
    const alvo = evento.target as HTMLInputElement | null
    filtros.value = {
      ...filtros.value,
      interdicaoVia: alvo?.checked === true ? true : null,
    }
  }

  function limparFiltros(): void {
    filtros.value = { ...FILTROS_VAZIOS }
    inicioPeriodoFiltro.value = ''
    fimPeriodoFiltro.value = ''
    erroPeriodoFiltro.value = ''
  }

  function definirEscopo(novo: EscopoBusca): void {
    if (escopo.value !== novo) escopo.value = novo
  }

  function cicloOrdenacao(chave: string): void {
    if (ordem.value.chave !== chave) {
      ordem.value = { chave, direcao: 'CRESCENTE' }
      return
    }
    ordem.value = {
      chave,
      direcao:
        ordem.value.direcao === 'CRESCENTE'
          ? 'DECRESCENTE'
          : ordem.value.direcao === 'DECRESCENTE'
            ? 'NENHUMA'
            : 'CRESCENTE',
    }
  }

  function mudarPagina(nova: number): void {
    if (nova >= 1 && nova <= totalPaginas.value) pagina.value = nova
  }

  function irParaMes(novoAno: number, novoMes: number): void {
    ano.value = novoAno
    mes.value = novoMes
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
    irParaMes(novoAno, novoMes)
  }

  function mesAnterior(): void {
    deslocarMes(-1)
  }

  function proximoMes(): void {
    deslocarMes(1)
  }

  // Atalho Ctrl+K / ⌘K: leva o foco ao campo de busca (desenho da barra).
  function aoTeclaGlobal(evento: KeyboardEvent): void {
    if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'k') {
      evento.preventDefault()
      document.getElementById('busca-eventos')?.focus()
    }
  }
  onMounted(() => {
    window.addEventListener('keydown', aoTeclaGlobal)
  })
  onScopeDispose(() => {
    window.removeEventListener('keydown', aoTeclaGlobal)
  })

  return {
    ano, mes, pagina, escopo, busca, ordem, filtros,
    estado,
    mensagemErro,
    temFiltro: computed(
      () => temFiltroAtivo(filtros.value) || periodoFiltroInformado.value,
    ),
    inicioPeriodoFiltro,
    fimPeriodoFiltro,
    periodoFiltroAtivo,
    periodoFiltroIncompleto,
    periodoFiltroInvalido,
    erroPeriodoFiltro,
    linhasPagina, termos, totalPaginas, textoResultados, totalRegistros, rotuloPeriodo,
    statuses: STATUSES_EVENTO, rotulosStatus: ROTULOS_STATUS,
    anos, naturezas, tiposEspaco,
    aoDigitarBusca, aoSelecionarMes, aoSelecionarAno, aoMudarStatus,
    aoMudarNatureza, aoMudarTipoEspaco, aoAlternarPorte, aoAlternarInterdicao,
    limparFiltros, definirEscopo, cicloOrdenacao, mudarPagina,
    mesAnterior, proximoMes, irParaMes,
    eAdmin, podeEscrever, bairros,
    modoEdicao: edicao.modo,
    eventoAtivo: edicao.eventoAtivo,
    formularioAberto: edicao.formularioAberto,
    detalheAberto: edicao.detalheAberto,
    mensagemAcao: edicao.mensagem,
    tituloModal,
    abrirNovoEvento,
    abrirDetalheEvento: edicao.abrirDetalhe,
    editarEventoAtivo: edicao.editar,
    fecharEdicao: edicao.fechar,
    aoSalvarEvento,
    aoExcluirEvento: edicao.aoExcluido,
    limparMensagem: edicao.limparMensagem,
    rascunhoAtivo: rascunho.ativo,
    rascunhoVisao: rascunho.visao,
    filtroRascunhoAtivo,
    filtroRascunhoSuspenso,
    filtroRascunhoTexto,
    alternarFiltroRascunho,
    destinoMensagem: edicao.destino,
    salvarRascunho: rascunho.salvar,
    descartarRascunho: rascunho.descartar,
    aoEditarCelulaRascunho: rascunho.aoEditarCelula,
    aoFocarCelulaRascunho: rascunho.aoFocarCelula,
    aoSairCelulaRascunho: rascunho.aoSairCelula,
    aoTeclarCelulaRascunho: rascunho.aoTeclarCelula,
    abrirConflito,
    irParaMesDaMensagem,
    maximizado,
    alternarMaximizar,
    idsSelecionados: selecao.idsSelecionados,
    selecionadosCount: selecao.quantidade,
    naoAutorizadosSelecionados: selecao.naoAutorizados,
    alternarSelecao,
    alternarSelecaoPagina,
    limparSelecao: selecao.limpar,
    selecionarAutorizadosDoFiltro: () => {
      if (!podeEscrever.value) return
      selecao.selecionarAutorizadosDoFiltro()
    },
    selecionarAutorizadosFimDeSemana: () => {
      if (!podeEscrever.value) return
      selecao.selecionarAutorizadosFimDeSemana()
    },
    manterApenasAutorizados: () => {
      if (!podeEscrever.value) return
      selecao.manterApenasAutorizados()
    },
    painelExportacaoAberto: exportacao.painelAberto,
    exportando: exportacao.gerando,
    mensagemExportacao: exportacao.mensagem,
    mensagemExportacaoErro: exportacao.mensagemErro,
    imprimindo: exportacao.imprimindo,
    eventosImpressao: exportacao.eventosImpressao,
    periodoImpressao: exportacao.periodoImpressao,
    abrirPainelExportacao: exportacao.abrirPainel,
    fecharPainelExportacao: exportacao.fecharPainel,
    exportarAgenda: exportacao.exportar,
  }
}
