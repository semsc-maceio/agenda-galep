import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ICONES_STATUS, ROTULOS_STATUS } from '@/components/tabela/colunasEvento'
import { anosDisponiveis, carregarTiposEspaco, type EventosDoMes, type TipoEspaco } from '@/services/eventos'
import { carregarBairros, carregarNaturezas } from '@/services/importacao-db'
import { useAuthStore } from '@/stores/auth'
import { useCacheConflitosStore } from '@/stores/cacheConflitos'
import { useCacheEventosStore, type EntradaCache } from '@/stores/cacheEventos'
import { destinoDaDataEvento, useEdicaoEventos } from './useEdicaoEventos'
import type { DestinoMensagem, ModoEdicao } from './useEdicaoEventos'
import { useMaximizado } from './useMaximizado'
import type { DiaCalendario, MarcadorStatus, ResumoDia } from '@/types/calendario'
import { RESUMO_DIA_VAZIO } from '@/types/calendario'
import type { Bairro, Natureza } from '@/types/catalogo'
import { ORDEM_GRAVIDADE_CONFLITO, STATUSES_EVENTO } from '@/types/evento'
import type { Evento, StatusEvento, TipoConflito } from '@/types/evento'
import type { DataISO } from '@/types/tempo'
import type { EstadoTabela } from '@/types/tabela'
import {
  construirCalendario,
  filtrarEventosPorVisualizacao,
  VISUALIZACOES_CALENDARIO,
  type VisualizacaoCalendario,
} from '@/utils/calendario'
import { indiceDeConflitos, ROTULOS_TIPO_CONFLITO } from '@/utils/kanban'
import { adicionarDias, deInstante, hojeMaceio } from '@/utils/datas'
import { DIAS_SEMANA_PT, formatarDataBR, formatarMesAno, MESES_PT, nomeMes } from '@/utils/formatacao'
import { createRpcCache, TTL } from './useRpcCache'
import { bairrosDoTexto, chaveComparacao } from '@/utils/normalizacao'

/**
 * Estado da visão Calendário (RF-1): grade mensal com navegação por mês/ano,
 * resumo por dia, modal do dia reutilizando a tabela e modais empilhados de
 * detalhe/formulário. O mês vem do cache compartilhado (RF-1.6); os dias de
 * meses vizinhos ficam atenuados e, ao serem abertos, carregam o cache do seu
 * próprio mês sem tirar a grade do lugar.
 */

export interface ItemLegenda {
  readonly status: StatusEvento
  readonly rotulo: string
  readonly icone: string
}

export interface CalendarioApi {
  // Navegação e grade
  readonly ano: Ref<number>
  readonly mes: Ref<number>
  readonly meses: typeof MESES_PT
  readonly diasSemana: typeof DIAS_SEMANA_PT
  readonly anosOpcoes: ComputedRef<readonly number[]>
  readonly tituloMes: ComputedRef<string>
  readonly totalEventosMes: ComputedRef<number>
  readonly semanas: ComputedRef<readonly (readonly DiaCalendario[])[]>
  /** Classe da grade: `calendario` ou `calendario calendario--compacto` (mês com 6 semanas). */
  readonly classeGrade: ComputedRef<string>
  readonly legenda: readonly ItemLegenda[]
  readonly estado: ComputedRef<EstadoTabela>
  readonly mensagemErro: ComputedRef<string>
  /** true quando o calendário ocupa a viewport inteira (Esc desfaz). */
  readonly maximizado: Readonly<Ref<boolean>>
  alternarMaximizar(): void
  mesAnterior(): void
  proximoMes(): void
  aoSelecionarMes(evento: Event): void
  aoSelecionarAno(evento: Event): void
  irParaHoje(): void
  classeDia(dia: DiaCalendario): string
  rotuloDia(dia: DiaCalendario): string
  classeMarcador(status: StatusEvento): string
  rotuloMarcador(marcador: MarcadorStatus): string
  iconeStatus(status: StatusEvento): string
  rotuloStatus(status: StatusEvento): string
  /** Rótulo do conflito mais grave do dia ('' quando não há), RF-4.8. */
  rotuloConflitoDia(data: DataISO): string
  /** Abre o kanban filtrado no grupo do evento (RF-4.8). */
  abrirConflito(eventoId: string): Promise<void>
  // Modal do dia
  readonly diaAberto: Ref<DataISO | null>
  readonly dadosDia: ComputedRef<EventosDoMes | null>
  readonly estadoDia: ComputedRef<EstadoTabela>
  readonly mensagemErroDia: ComputedRef<string>
  abrirDia(data: DataISO): void
  fecharDia(): void
  diaAnterior(): void
  diaSeguinte(): void
  // Catálogos e edição (modais empilhados)
  readonly naturezas: Ref<readonly Natureza[]>
  readonly visualizacao: Ref<VisualizacaoCalendario>
  selecionarVisualizacao(visualizacao: VisualizacaoCalendario): void
  readonly tiposEspaco: Ref<readonly TipoEspaco[]>
  readonly bairros: Ref<readonly Bairro[]>
  readonly bairroIdSelecionado: Ref<string>
  readonly eAdmin: ComputedRef<boolean>
  readonly podeEscrever: ComputedRef<boolean>
  readonly dataInicial: Ref<DataISO>
  readonly modoEdicao: Ref<ModoEdicao>
  readonly eventoAtivo: Ref<Evento | null>
  readonly formularioAberto: ComputedRef<boolean>
  readonly detalheAberto: ComputedRef<boolean>
  readonly mensagemAcao: Ref<string>
  readonly destinoMensagem: Ref<DestinoMensagem | null>
  readonly tituloModal: ComputedRef<string>
  readonly nivelEdicao: ComputedRef<number>
  abrirNovoEvento(): void
  abrirDetalheEvento(evento: Evento): void
  editarEventoAtivo(): void
  fecharEdicao(): void
  aoSalvarEvento(mensagem: string, primeiraData?: DataISO): void
  aoExcluirEvento(mensagem: string): void
  limparMensagem(): void
  /** Chamado quando a linha de rascunho do dia grava um evento (RF-2.3). */
  aoCriadoNoDia(dataPrimeira: DataISO): void
  irParaMesDaMensagem(): void
}

function capitalizar(texto: string): string {
  return texto.length === 0 ? texto : texto[0]!.toUpperCase() + texto.slice(1)
}

export function useCalendario(): CalendarioApi {
  const route = useRoute()
  const router = useRouter()
  const cacheEventos = useCacheEventosStore()
  const cacheConflitos = useCacheConflitosStore()
  const auth = useAuthStore()
  const { maximizado, alternarMaximizar } = useMaximizado()

  const hoje = hojeMaceio()
  const ano = ref<number>(Number(hoje.slice(0, 4)))
  const mes = ref<number>(Number(hoje.slice(5, 7)))

  const anos = ref<readonly number[]>([ano.value])
  const naturezas = ref<readonly Natureza[]>([])
  const tiposEspaco = ref<readonly TipoEspaco[]>([])
  const bairros = ref<readonly Bairro[]>([])
  const bairroIdSelecionado = ref<string>('')
  const visualizacao = ref<VisualizacaoCalendario>('todos')

  function ehVisualizacaoCalendario(valor: unknown): valor is VisualizacaoCalendario {
    return typeof valor === 'string'
      && VISUALIZACOES_CALENDARIO.some((opcao) => opcao.valor === valor)
  }

  const diaAberto = ref<DataISO | null>(null)
  const erroDia = ref<string>('')
  const dataInicial = ref<DataISO>(hoje)

  // -------------------------------------------------------------------------
  // Navegação e URL (RF-G4): ano/mes sobrevivem a recarregar e voltar
  // -------------------------------------------------------------------------

  function aplicarQuery(query: Record<string, unknown>): void {
    const anoQuery = Number(query.ano)
    if (Number.isInteger(anoQuery) && anoQuery >= 1970 && anoQuery <= 2999) ano.value = anoQuery
    const mesQuery = Number(query.mes)
    if (Number.isInteger(mesQuery) && mesQuery >= 1 && mesQuery <= 12) mes.value = mesQuery
    else if (mes.value === null) mes.value = new Date().getMonth() + 1
    const bairroQuery = query.bairro
    if (typeof bairroQuery === 'string' && bairroQuery.length > 0) {
      bairroIdSelecionado.value = bairroQuery
    }
    const visualizacaoQuery = query.visualizacao
    visualizacao.value = ehVisualizacaoCalendario(visualizacaoQuery)
      ? visualizacaoQuery
      : 'todos'
  }

  aplicarQuery(route.query as Record<string, unknown>)

  watch(
    () => route.query,
    (novo) => {
      aplicarQuery(novo as Record<string, unknown>)
    },
  )

  watch([ano, mes, bairroIdSelecionado, visualizacao], () => {
    const query = { ...route.query }
    if (visualizacao.value === 'todos') delete query.visualizacao
    else query.visualizacao = visualizacao.value
    void router.replace({
      query: { ...query, ano: String(ano.value), mes: String(mes.value) },
    })
  })

  // -------------------------------------------------------------------------
  // Dados do mês (cache compartilhado)
  // -------------------------------------------------------------------------

  const carregandoMes = ref<boolean>(false)
  const mensagemErro = ref<string>('')
  let tokenMes = 0

  async function carregarMes(): Promise<void> {
    const alvoAno = ano.value
    const alvoMes = mes.value
    if (cacheEventos.entradaDe(alvoAno, alvoMes)?.estado === 'PRONTO') return
    const meuToken = ++tokenMes
    carregandoMes.value = true
    mensagemErro.value = ''
    try {
      await cacheEventos.carregar(alvoAno, alvoMes)
    } catch (e) {
      if (meuToken !== tokenMes) return
      mensagemErro.value = e instanceof Error ? e.message : 'Falha ao carregar os eventos.'
    } finally {
      if (meuToken === tokenMes) carregandoMes.value = false
    }
  }

  watch([ano, mes], () => {
    void carregarMes()
  }, { immediate: true })

  const entradaMes = computed<EntradaCache | null>(() =>
    cacheEventos.entradaDe(ano.value, mes.value),
  )
  const dadosMes = computed(() => {
    const entrada = entradaMes.value
    return entrada !== null && entrada.estado === 'PRONTO' ? entrada.dados : null
  })

  const estado = computed<EstadoTabela>(() => {
    if (mensagemErro.value.length > 0) return 'ERRO'
    const entrada = entradaMes.value
    if (carregandoMes.value || entrada === null || entrada.estado === 'CARREGANDO') {
      return 'CARREGANDO'
    }
    if (entrada.estado === 'ERRO') return 'ERRO'
    return 'PRONTO'
  })

  const mensagemErroExibida = computed<string>(() => {
    if (mensagemErro.value.length > 0) return mensagemErro.value
    if (entradaMes.value?.estado === 'ERRO') return entradaMes.value.erro
    return ''
  })

  // -------------------------------------------------------------------------
  // Catálogos (filtros do modal do dia e formulário)
  // -------------------------------------------------------------------------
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

  const anosOpcoes = computed<readonly number[]>(() => {
    const conjunto = new Set<number>(anos.value)
    conjunto.add(ano.value)
    return [...conjunto].sort((a, b) => a - b)
  })

  // -------------------------------------------------------------------------
  // Grade e resumo dos dias (RF-1.1/RF-1.2)
  // -------------------------------------------------------------------------

  const calendario = computed(() =>
    construirCalendario(
      ano.value,
      mes.value,
      eventosFiltrados.value,
      dadosMes.value?.ocorrencias ?? new Map(),
    ),
  )

  /** Eventos do mês, filtrados por bairro quando há ?bairro= na URL. */
  const eventosFiltrados = computed<readonly Evento[]>(() => {
    const eventos = filtrarEventosPorVisualizacao(dadosMes.value?.eventos ?? [], visualizacao.value)
    if (!bairroIdSelecionado.value) return eventos
    const chaveBairro = chaveComparacao(bairroIdSelecionado.value)
    return eventos.filter((e) =>
      e.bairroId === bairroIdSelecionado.value
      || bairrosDoTexto(e.bairroTexto).includes(chaveBairro),
    )
  })

  const semanas = computed<readonly (readonly DiaCalendario[])[]>(() => {
    const prefixo = `${ano.value}-${String(mes.value).padStart(2, '0')}-`
    return calendario.value.semanas.map((semana) =>
      semana.map((data): DiaCalendario => {
        const resumo: ResumoDia = calendario.value.resumos.get(data) ?? RESUMO_DIA_VAZIO
        return {
          data,
          dia: Number(data.slice(8, 10)),
          noMes: data.startsWith(prefixo),
          hoje: data === hoje,
          resumo,
        }
      }),
    )
  })

  const tituloMes = computed<string>(() => `${capitalizar(nomeMes(mes.value))} de ${ano.value}`)
  /** Meses com 6 linhas da grade usam o modo compacto do CSS. */
  const classeGrade = computed<string>(() =>
    semanas.value.length >= 6 ? 'calendario calendario--compacto' : 'calendario',
  )
  const totalEventosMes = computed<number>(() => eventosFiltrados.value.length)

  function selecionarVisualizacao(nova: VisualizacaoCalendario): void {
    visualizacao.value = nova
  }

  // -------------------------------------------------------------------------
  // Conflitos (RF-4.8): detecção do mês da grade, compartilhada com o kanban.
  // O indicador das células é informativo; o clique do indicador na linha
  // (modal do dia) abre o kanban já filtrado no grupo.
  // -------------------------------------------------------------------------

  watch([ano, mes], () => {
    void cacheConflitos.carregar(ano.value, mes.value).catch(() => undefined)
  }, { immediate: true })

  /**
   * Tipo de conflito mais grave por dia da grade (indicador informativo da
   * célula, RF-4.8). Só o trecho de sobreposição conta: é ali que a disputa
   * realmente acontece.
   */
  const conflitoPorDia = computed<ReadonlyMap<DataISO, TipoConflito>>(() => {
    const grupos = cacheConflitos.entradaDe(ano.value, mes.value)?.grupos ?? []
    const dias = new Map<DataISO, TipoConflito>()
    for (const grupo of grupos) {
      for (const bloco of grupo.blocos) {
        let dia = deInstante(bloco.janelaSobreposicao.inicio).data
        const fim = deInstante(
          Math.max(bloco.janelaSobreposicao.fim - 1, bloco.janelaSobreposicao.inicio),
        ).data
        let guardas = 0
        while (guardas < 400) {
          const atual = dias.get(dia)
          if (
            atual === undefined ||
            ORDEM_GRAVIDADE_CONFLITO[grupo.tipo] < ORDEM_GRAVIDADE_CONFLITO[atual]
          ) {
            dias.set(dia, grupo.tipo)
          }
          if (dia >= fim) break
          dia = adicionarDias(dia, 1)
          guardas += 1
        }
      }
    }
    return dias
  })

  /** Rótulo do conflito do dia ('' quando não há), para a célula da grade. */
  function rotuloConflitoDia(data: DataISO): string {
    const tipo = conflitoPorDia.value.get(data)
    return tipo === undefined ? '' : ROTULOS_TIPO_CONFLITO[tipo] ?? ''
  }

  /** Abre o kanban já filtrado no grupo do evento (RF-4.8). */
  async function abrirConflito(eventoId: string): Promise<void> {
    // O modal do dia pode estar num mês vizinho: usa o mês do dia aberto.
    const data = diaAberto.value
    const anoAlvo = data !== null ? Number(data.slice(0, 4)) : ano.value
    const mesAlvo = data !== null ? Number(data.slice(5, 7)) : mes.value
    let grupos = cacheConflitos.entradaDe(anoAlvo, mesAlvo)?.grupos ?? []
    if (cacheConflitos.entradaDe(anoAlvo, mesAlvo)?.estado !== 'PRONTO') {
      grupos = await cacheConflitos.carregar(anoAlvo, mesAlvo).catch(() => [])
    }
    const conflito = indiceDeConflitos(grupos).get(eventoId)
    if (conflito === undefined) return
    fecharDia()
    void router.push({
      path: '/kanban',
      query: { ano: String(anoAlvo), mes: String(mesAlvo), grupo: conflito.raiaId },
    })
  }

  const legenda: readonly ItemLegenda[] = STATUSES_EVENTO.map((status) => ({
    status,
    rotulo: ROTULOS_STATUS[status],
    icone: ICONES_STATUS[status],
  }))

  function classeDia(dia: DiaCalendario): string {
    const classes = ['calendario__dia']
    if (!dia.noMes) classes.push('calendario__dia--fora')
    if (dia.hoje) classes.push('calendario__dia--hoje')
    if (dia.resumo.total > 0) classes.push('calendario__dia--com-eventos')
    return classes.join(' ')
  }

  function rotuloDia(dia: DiaCalendario): string {
    if (dia.resumo.total === 0) return `${formatarDataBR(dia.data)}: sem eventos`
    const partes = dia.resumo.marcadores.map(
      (m) => `${m.total} ${ROTULOS_STATUS[m.status].toLowerCase()}${m.total === 1 ? '' : 's'}`,
    )
    const extras =
      dia.resumo.statusesExtras > 0
        ? ` e mais ${dia.resumo.statusesExtras} status`
        : ''
    const continuacao = dia.resumo.continuacao ? '; com continuação do dia anterior' : ''
    const total = `${dia.resumo.total} ${dia.resumo.total === 1 ? 'evento' : 'eventos'}`
    return `${formatarDataBR(dia.data)}: ${total} (${partes.join(', ')}${extras})${continuacao}`
  }

  function classeMarcador(status: StatusEvento): string {
    return `calendario__marcador calendario__marcador--${status.toLowerCase()}`
  }

  function rotuloMarcador(marcador: MarcadorStatus): string {
    return `${ROTULOS_STATUS[marcador.status]}: ${marcador.total} ${
      marcador.total === 1 ? 'evento' : 'eventos'
    }`
  }

  function iconeStatus(status: StatusEvento): string {
    return ICONES_STATUS[status]
  }

  function rotuloStatus(status: StatusEvento): string {
    return ROTULOS_STATUS[status]
  }

  // -------------------------------------------------------------------------
  // Navegação mensal
  // -------------------------------------------------------------------------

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

  function aoSelecionarMes(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement | null)?.value)
    if (Number.isInteger(valor) && valor >= 1 && valor <= 12) mes.value = valor
  }

  function aoSelecionarAno(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement | null)?.value)
    if (Number.isInteger(valor) && valor >= 1970 && valor <= 2999) ano.value = valor
  }

  function irParaHoje(): void {
    irParaMes(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)))
  }

  // -------------------------------------------------------------------------
  // Modal do dia (RF-1.3): carrega o mês do dia sem mudar a grade
  // -------------------------------------------------------------------------

  async function garantirMesDe(data: DataISO): Promise<void> {
    const alvoAno = Number(data.slice(0, 4))
    const alvoMes = Number(data.slice(5, 7))
    // Indicadores do dia (RF-4.8): o mês vizinho também precisa da detecção.
    void cacheConflitos.carregar(alvoAno, alvoMes).catch(() => undefined)
    if (cacheEventos.entradaDe(alvoAno, alvoMes)?.estado === 'PRONTO') return
    try {
      await cacheEventos.carregar(alvoAno, alvoMes)
    } catch (e) {
      erroDia.value = e instanceof Error ? e.message : 'Falha ao carregar o dia.'
    }
  }

  function abrirDia(data: DataISO): void {
    erroDia.value = ''
    diaAberto.value = data
    void garantirMesDe(data)
  }

  function fecharDia(): void {
    edicao.fechar()
    diaAberto.value = null
    erroDia.value = ''
  }

  function mudarDia(delta: number): void {
    const atual = diaAberto.value
    if (atual === null) return
    const novo = adicionarDias(atual, delta)
    erroDia.value = ''
    diaAberto.value = novo
    void garantirMesDe(novo)
  }

  function diaAnterior(): void {
    mudarDia(-1)
  }

  function diaSeguinte(): void {
    mudarDia(1)
  }

  const entradaDia = computed<EntradaCache | null>(() => {
    const data = diaAberto.value
    if (data === null) return null
    return cacheEventos.entradaDe(Number(data.slice(0, 4)), Number(data.slice(5, 7)))
  })

  const dadosDia = computed(() => {
    const entrada = entradaDia.value
    if (entrada === null || entrada.estado !== 'PRONTO') return null
    const dados = entrada.dados
    if (dados === null) return null
    return {
      ...dados,
      eventos: filtrarEventosPorVisualizacao(dados.eventos, visualizacao.value),
    }
  })

  const estadoDia = computed<EstadoTabela>(() => {
    if (diaAberto.value === null) return 'PRONTO'
    const entrada = entradaDia.value
    if (entrada === null || entrada.estado === 'CARREGANDO') return 'CARREGANDO'
    if (entrada.estado === 'ERRO') return 'ERRO'
    return 'PRONTO'
  })

  const mensagemErroDia = computed<string>(() => {
    if (erroDia.value.length > 0) return erroDia.value
    return entradaDia.value?.erro ?? ''
  })

  // -------------------------------------------------------------------------
  // Edição de eventos e modais empilhados (RF-1.4/RF-1.5)
  // -------------------------------------------------------------------------

  /** Recarrega a detecção do mês da grade e do mês do dia aberto (RF-4.9). */
  function recarregarConflitos(): void {
    cacheConflitos.invalidar()
    void cacheConflitos.carregar(ano.value, mes.value).catch(() => undefined)
    const data = diaAberto.value
    if (data === null) return
    const anoDia = Number(data.slice(0, 4))
    const mesDia = Number(data.slice(5, 7))
    if (anoDia !== ano.value || mesDia !== mes.value) {
      void cacheConflitos.carregar(anoDia, mesDia).catch(() => undefined)
    }
  }

  const edicao = useEdicaoEventos({
    aoConcluir: () => {
      cacheEventos.invalidar()
      void carregarMes()
      const data = diaAberto.value
      if (data !== null) void garantirMesDe(data)
      void carregarAuxiliares()
      recarregarConflitos()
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

  const eAdmin = computed<boolean>(() => auth.eAdmin)
  const podeEscrever = computed<boolean>(() => auth.podeEscrever)

  const tituloModal = computed<string>(() => {
    if (!edicao.formularioAberto.value) return 'Detalhe do evento'
    return edicao.eventoAtivo.value === null ? 'Novo evento' : 'Editar evento'
  })

  const nivelEdicao = computed<number>(() => (diaAberto.value === null ? 1 : 2))

  function abrirNovoEvento(): void {
    if (!podeEscrever.value) return
    dataInicial.value = hoje
    edicao.abrirNovo()
  }

  /** Evento gravado pela linha de rascunho do modal do dia (RF-2.3). */
  function aoCriadoNoDia(dataPrimeira: DataISO): void {
    if (!podeEscrever.value) return
    cacheEventos.invalidar()
    void carregarMes()
    const data = diaAberto.value
    if (data !== null) void garantirMesDe(data)
    void carregarAuxiliares()
    recarregarConflitos()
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
      return
    }
    edicao.notificar('Evento criado com sucesso.')
  }

  function irParaMesDaMensagem(): void {
    const destino = edicao.destino.value
    if (destino === null) return
    fecharDia()
    ano.value = destino.ano
    mes.value = destino.mes
    edicao.limparMensagem()
  }

  function abrirDetalheEvento(evento: Evento): void {
    edicao.abrirDetalhe(evento)
  }

  return {
    ano,
    mes,
    meses: MESES_PT,
    diasSemana: DIAS_SEMANA_PT,
    anosOpcoes,
    tituloMes,
    totalEventosMes,
    semanas,
    classeGrade,
    legenda,
    estado,
    mensagemErro: mensagemErroExibida,
    maximizado,
    alternarMaximizar,
    mesAnterior,
    proximoMes,
    aoSelecionarMes,
    aoSelecionarAno,
    irParaHoje,
    classeDia,
    rotuloDia,
    classeMarcador,
    rotuloMarcador,
    iconeStatus,
    rotuloStatus,
    rotuloConflitoDia,
    abrirConflito,
    diaAberto,
    dadosDia,
    estadoDia,
    mensagemErroDia,
    abrirDia,
    fecharDia,
    diaAnterior,
    diaSeguinte,
    naturezas,
    visualizacao,
    selecionarVisualizacao,
    tiposEspaco,
    bairros,
    eAdmin,
    podeEscrever,
    dataInicial,
    modoEdicao: edicao.modo,
    eventoAtivo: edicao.eventoAtivo,
    formularioAberto: edicao.formularioAberto,
    detalheAberto: edicao.detalheAberto,
    mensagemAcao: edicao.mensagem,
    destinoMensagem: edicao.destino,
    tituloModal,
    nivelEdicao,
    abrirNovoEvento,
    abrirDetalheEvento,
    editarEventoAtivo: edicao.editar,
    fecharEdicao: edicao.fechar,
    aoSalvarEvento,
    aoExcluirEvento: edicao.aoExcluido,
    limparMensagem: edicao.limparMensagem,
    aoCriadoNoDia,
    irParaMesDaMensagem,
    bairroIdSelecionado,
  }
}
