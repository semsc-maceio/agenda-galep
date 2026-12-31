import { computed, type ComputedRef } from 'vue'
import type { ColunaConfig, EstadoTabela, LinhaTabela } from '@/types/tabela'
import type { Evento } from '@/types/evento'
import type { CampoEvento } from '@/types/formulario'
import type { RascunhoTabelaVisao } from '@/types/rascunho'
import type { OrdenacaoTabela } from '@/utils/tabela'

/**
 * Contrato e lógica de apresentação do EventoTabela (burro). A ordenação, os
 * filtros, a busca e a paginação vivem na visão (useTabelaMensal); aqui ficam
 * apenas o ciclo de aria-sort e o encaminhamento dos cliques.
 */

export interface EventoTabelaProps {
  readonly colunas: readonly ColunaConfig<Evento>[]
  readonly linhas: readonly LinhaTabela<Evento>[]
  readonly ordenacao: OrdenacaoTabela
  readonly termos: readonly string[]
  readonly estado: EstadoTabela
  readonly textoMostrando: string
  readonly pagina: number
  readonly totalPaginas: number
  readonly mensagemErro: string
  /** Mostra a linha de rascunho no fim da tabela (RF-2.3). */
  readonly permiteNovo: boolean
  /** Rascunho aberto na tabela; null = linha só de convite. */
  readonly rascunho: RascunhoTabelaVisao | null
  /** Coluna de seleção para exportação (TabelaView; desligada no modal do dia). */
  readonly selecionavel?: boolean | undefined
  readonly selecionados?: ReadonlySet<string> | undefined
}

export interface EventoTabelaEmits {
  (e: 'ordenar', chave: string): void
  (e: 'mudar-pagina', pagina: number): void
  (e: 'abrir', evento: Evento): void
  (e: 'novo'): void
  /** Clique no indicador de conflito da linha (RF-4.8). */
  (e: 'conflito', eventoId: string): void
  (e: 'rascunho-editar', campo: CampoEvento, evento: Event): void
  (e: 'rascunho-focar', campo: CampoEvento): void
  (e: 'rascunho-sair', campo: CampoEvento): void
  (e: 'rascunho-teclar', campo: CampoEvento, evento: KeyboardEvent): void
  (e: 'rascunho-salvar'): void
  (e: 'rascunho-descartar'): void
  (e: 'selecionar', evento: Evento, marcado: boolean): void
  (e: 'selecionar-pagina', linhas: readonly LinhaTabela<Evento>[], marcado: boolean): void
}

export interface EventoTabelaApi {
  readonly listaPaginas: ComputedRef<readonly number[]>
  readonly rascunhoAtual: ComputedRef<RascunhoTabelaVisao | null>
  readonly rascunhoAtivo: ComputedRef<boolean>
  readonly mostrarTabela: ComputedRef<boolean>
  readonly selecaoAtiva: ComputedRef<boolean>
  readonly selecionados: ComputedRef<ReadonlySet<string>>
  readonly todosDaPaginaSelecionados: ComputedRef<boolean>
  readonly algumDaPaginaSelecionado: ComputedRef<boolean>
  estaSelecionado(eventoId: string): boolean
  aoSelecionarLinha(evento: Evento, domEvento: Event): void
  aoSelecionarPagina(domEvento: Event): void
  ariaSort(coluna: ColunaConfig<Evento>): 'ascending' | 'descending' | 'none'
  classeColuna(coluna: ColunaConfig<Evento>): string
  rotuloOrdenacao(coluna: ColunaConfig<Evento>): string
  rotuloAbrir(evento: Evento): string
  aoClicarColuna(coluna: ColunaConfig<Evento>): void
  aoTeclarColuna(domEvento: KeyboardEvent, coluna: ColunaConfig<Evento>): void
  aoClicarPagina(pagina: number): void
  aoClicarLinha(evento: Evento): void
  aoClicarProcesso(domEvento: Event, evento: Evento): void
  aoNovo(): void
  aoEditarRascunho(campo: CampoEvento, evento: Event): void
  aoFocarRascunho(campo: CampoEvento): void
  aoSairRascunho(campo: CampoEvento): void
  aoTeclarRascunho(campo: CampoEvento, evento: KeyboardEvent): void
  aoSalvarRascunho(): void
  aoDescartarRascunho(): void
  mensagemVazia(estado: EstadoTabela): string
}

const MAX_PAGINAS_LISTADAS = 7

export function useEventoTabela(
  props: EventoTabelaProps,
  emit: EventoTabelaEmits,
): EventoTabelaApi {
  const rascunhoAtual = computed<RascunhoTabelaVisao | null>(() => props.rascunho)
  const rascunhoAtivo = computed<boolean>(() => rascunhoAtual.value !== null)
  /** Com rascunho aberto a tabela aparece mesmo em período vazio. */
  const mostrarTabela = computed<boolean>(
    () => props.estado === 'PRONTO' || rascunhoAtivo.value,
  )

  const selecaoAtiva = computed<boolean>(() => props.selecionavel === true)
  const selecionados = computed<ReadonlySet<string>>(
    () => props.selecionados ?? new Set<string>(),
  )
  const todosDaPaginaSelecionados = computed<boolean>(
    () =>
      selecaoAtiva.value &&
      props.linhas.length > 0 &&
      props.linhas.every((linha) => selecionados.value.has(linha.item.id)),
  )
  const algumDaPaginaSelecionado = computed<boolean>(
    () =>
      selecaoAtiva.value &&
      props.linhas.some((linha) => selecionados.value.has(linha.item.id)),
  )

  function estaSelecionado(eventoId: string): boolean {
    return selecionados.value.has(eventoId)
  }

  function aoSelecionarLinha(evento: Evento, domEvento: Event): void {
    const alvo = domEvento.target as HTMLInputElement | null
    emit('selecionar', evento, alvo?.checked === true)
  }

  function aoSelecionarPagina(domEvento: Event): void {
    const alvo = domEvento.target as HTMLInputElement | null
    emit('selecionar-pagina', props.linhas, alvo?.checked === true)
  }

  /** Janela de páginas ao redor da atual, com a primeira e a última fixas. */
  const listaPaginas = computed<readonly number[]>(() => {
    const total = props.totalPaginas
    if (total <= MAX_PAGINAS_LISTADAS) {
      const todas: number[] = []
      for (let p = 1; p <= total; p += 1) todas.push(p)
      return todas
    }
    const atual = props.pagina
    const de = Math.max(2, atual - 2)
    const ate = Math.min(total - 1, Math.max(de + MAX_PAGINAS_LISTADAS - 3, atual + 2))
    const paginas: number[] = [1]
    if (de > 2) paginas.push(-1) // -1 = reticências
    for (let p = de; p <= ate; p += 1) paginas.push(p)
    if (ate < total - 1) paginas.push(-2)
    paginas.push(total)
    return paginas
  })

  function ariaSort(coluna: ColunaConfig<Evento>): 'ascending' | 'descending' | 'none' {
    if (!coluna.ordenavel || coluna.chave !== props.ordenacao.chave) return 'none'
    return props.ordenacao.direcao === 'CRESCENTE'
      ? 'ascending'
      : props.ordenacao.direcao === 'DECRESCENTE'
        ? 'descending'
        : 'none'
  }

  function classeColuna(coluna: ColunaConfig<Evento>): string {
    const classes = ['tabela__celula']
    if (coluna.fixa) classes.push('tabela__celula--fixa')
    if (coluna.ordenavel) classes.push('tabela__celula--ordenavel')
    if (coluna.chave === 'numeroProcesso') classes.push('tabela__celula--processo')
    if (coluna.chave === 'nomeEvento') classes.push('tabela__celula--nome')
    if (coluna.chave === 'horario') classes.push('tabela__celula--horario')
    if (coluna.chave === 'responsavel') classes.push('tabela__celula--responsavel')
    if (coluna.ordenavel && coluna.chave === props.ordenacao.chave && props.ordenacao.direcao !== 'NENHUMA') {
      classes.push('tabela__celula--ordenada')
    }
    return classes.join(' ')
  }

  function rotuloOrdenacao(coluna: ColunaConfig<Evento>): string {
    if (!coluna.ordenavel) return coluna.rotulo
    if (coluna.chave === props.ordenacao.chave) {
      if (props.ordenacao.direcao === 'CRESCENTE') return `${coluna.rotulo} (ordenada de A a Z; clique para inverter)`
      if (props.ordenacao.direcao === 'DECRESCENTE') return `${coluna.rotulo} (ordenada de Z a A; clique para remover)`
    }
    return `${coluna.rotulo} (clique para ordenar)`
  }

  function aoClicarColuna(coluna: ColunaConfig<Evento>): void {
    if (coluna.ordenavel) emit('ordenar', coluna.chave)
  }

  /** Cabeçalho ordenável também por teclado (Enter/Espaço). */
  function aoTeclarColuna(domEvento: KeyboardEvent, coluna: ColunaConfig<Evento>): void {
    if (domEvento.key !== 'Enter' && domEvento.key !== ' ') return
    domEvento.preventDefault()
    aoClicarColuna(coluna)
  }

  function rotuloAbrir(evento: Evento): string {
    return `Abrir o evento ${evento.numeroProcesso} — ${evento.nomeEvento}`
  }

  function aoClicarLinha(evento: Evento): void {
    // Com rascunho aberto o detalhe é acessado pelo botão do processo/
    // expandir; clicar na linha não interrompe a edição (RF-2.4).
    if (rascunhoAtivo.value) return
    emit('abrir', evento)
  }

  /** O botão do processo abre o detalhe sem disparar também o clique da linha. */
  function aoClicarProcesso(domEvento: Event, evento: Evento): void {
    domEvento.stopPropagation()
    emit('abrir', evento)
  }

  function aoNovo(): void {
    emit('novo')
  }

  function aoEditarRascunho(campo: CampoEvento, evento: Event): void {
    emit('rascunho-editar', campo, evento)
  }

  function aoFocarRascunho(campo: CampoEvento): void {
    emit('rascunho-focar', campo)
  }

  function aoSairRascunho(campo: CampoEvento): void {
    emit('rascunho-sair', campo)
  }

  function aoTeclarRascunho(campo: CampoEvento, evento: KeyboardEvent): void {
    emit('rascunho-teclar', campo, evento)
  }

  function aoSalvarRascunho(): void {
    emit('rascunho-salvar')
  }

  function aoDescartarRascunho(): void {
    emit('rascunho-descartar')
  }

  function aoClicarPagina(pagina: number): void {
    if (pagina >= 1 && pagina <= props.totalPaginas) emit('mudar-pagina', pagina)
  }

  function mensagemVazia(estado: EstadoTabela): string {
    if (estado === 'CARREGANDO') return 'Carregando eventos…'
    if (estado === 'VAZIO_PERIODO') return 'Nenhum evento neste período.'
    if (estado === 'VAZIO_TODOS') return 'Nenhum evento cadastrado.'
    if (estado === 'VAZIO_RASCUNHO') {
      return 'Nenhum evento corresponde às datas e ao Local do rascunho.'
    }
    if (estado === 'VAZIO_BUSCA') return 'Nenhum evento corresponde à busca e aos filtros atuais.'
    if (estado === 'ERRO') return props.mensagemErro.length > 0 ? props.mensagemErro : 'Falha ao carregar os eventos.'
    return ''
  }

  return {
    listaPaginas,
    rascunhoAtual,
    rascunhoAtivo,
    mostrarTabela,
    selecaoAtiva,
    selecionados,
    todosDaPaginaSelecionados,
    algumDaPaginaSelecionado,
    estaSelecionado,
    aoSelecionarLinha,
    aoSelecionarPagina,
    ariaSort,
    classeColuna,
    rotuloOrdenacao,
    rotuloAbrir,
    aoClicarColuna,
    aoTeclarColuna,
    aoClicarPagina,
    aoClicarLinha,
    aoClicarProcesso,
    aoNovo,
    aoEditarRascunho,
    aoFocarRascunho,
    aoSairRascunho,
    aoTeclarRascunho,
    aoSalvarRascunho,
    aoDescartarRascunho,
    mensagemVazia,
  }
}
