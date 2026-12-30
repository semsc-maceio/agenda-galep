import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import { COLUNA_POR_CHAVE, ROTULOS_STATUS, textosDaLinha } from '@/components/tabela/colunasEvento'
import type { EventosDoMes, TipoEspaco } from '@/services/eventos'
import type { Natureza } from '@/types/catalogo'
import { STATUSES_EVENTO } from '@/types/evento'
import type { Evento } from '@/types/evento'
import { useAuthStore } from '@/stores/auth'
import type { CampoEvento } from '@/types/formulario'
import type { RascunhoTabelaVisao } from '@/types/rascunho'
import type { DataISO } from '@/types/tempo'
import type {
  EstadoTabela,
  FiltrosEvento,
  LinhaTabela,
} from '@/types/tabela'
import { FILTROS_VAZIOS } from '@/types/tabela'
import { linhasDoDia } from '@/utils/calendario'
import { formatarDataBR } from '@/utils/formatacao'
import {
  buscarLinhas,
  filtrarEventos,
  ordenarLinhas,
  paginar,
  separarTermos,
  temFiltroAtivo,
  textoMostrando as calcularTextoMostrando,
  type OrdenacaoTabela,
} from '@/utils/tabela'
import { useRascunhoTabela } from './useRascunhoTabela'

/**
 * Modal do dia (RF-1.3): a tabela completa (seção 8) restrita aos eventos que
 * tocam o dia, com busca, filtros, ordenação e paginação próprias. O estado
 * vive aqui para que fechar o detalhe empilhado devolva o modal do dia no
 * mesmo ponto (RF-1.5). Os dados vêm do cache mensal compartilhado (RF-1.6).
 */

export interface ModalDiaProps {
  readonly data: DataISO
  readonly dados: EventosDoMes | null
  readonly estado: EstadoTabela
  readonly mensagemErro: string
  readonly naturezas: readonly Natureza[]
  readonly tiposEspaco: readonly TipoEspaco[]
}

export interface ModalDiaEmits {
  (e: 'fechar'): void
  (e: 'dia-anterior'): void
  (e: 'dia-seguinte'): void
  (e: 'abrir', evento: Evento): void
  /** Evento criado pela linha de rascunho, com a primeira data (RF-2.3). */
  (e: 'criado', dataPrimeira: DataISO): void
  /** Clique no indicador de conflito da linha (RF-4.8). */
  (e: 'conflito', eventoId: string): void
}

export interface ModalDiaApi {
  readonly busca: Ref<string>
  readonly ordem: Ref<OrdenacaoTabela>
  readonly filtros: Ref<FiltrosEvento>
  readonly pagina: Ref<number>
  readonly estado: ComputedRef<EstadoTabela>
  readonly mensagemErro: ComputedRef<string>
  readonly linhasPagina: ComputedRef<readonly LinhaTabela<Evento>[]>
  readonly termos: ComputedRef<readonly string[]>
  readonly totalPaginas: ComputedRef<number>
  readonly textoMostrando: ComputedRef<string>
  readonly textoData: ComputedRef<string>
  readonly totalDia: ComputedRef<number>
  readonly temFiltro: ComputedRef<boolean>
  readonly statuses: typeof STATUSES_EVENTO
  readonly rotulosStatus: typeof ROTULOS_STATUS
  readonly podeEscrever: ComputedRef<boolean>
  // Linha de rascunho no fim da tabela (RF-2.3)
  readonly rascunhoAtivo: Ref<boolean>
  readonly rascunhoVisao: ComputedRef<RascunhoTabelaVisao | null>
  readonly rascunhoSalvando: ComputedRef<boolean>
  abrirRascunho(): void
  salvarRascunho(): Promise<void>
  descartarRascunho(): void
  aoEditarCelulaRascunho(campo: CampoEvento, evento: Event): void
  aoFocarCelulaRascunho(campo: CampoEvento): void
  aoSairCelulaRascunho(campo: CampoEvento): void
  aoTeclarCelulaRascunho(campo: CampoEvento, evento: KeyboardEvent): void
  aoDigitarBusca(evento: Event): void
  aoMudarStatus(evento: Event): void
  aoMudarNatureza(evento: Event): void
  aoMudarTipoEspaco(evento: Event): void
  aoAlternarPorte(evento: Event): void
  limparFiltros(): void
  cicloOrdenacao(chave: string): void
  mudarPagina(pagina: number): void
  fechar(): void
  diaAnterior(): void
  diaSeguinte(): void
  abrir(evento: Evento): void
}

export function useModalDia(props: ModalDiaProps, emit: ModalDiaEmits): ModalDiaApi {
  const auth = useAuthStore()
  const podeEscrever = computed<boolean>(() => auth.podeEscrever)
  const busca = ref<string>('')
  const ordem = ref<OrdenacaoTabela>({ chave: 'horario', direcao: 'CRESCENTE' })
  const filtros = ref<FiltrosEvento>({ ...FILTROS_VAZIOS })
  const pagina = ref<number>(1)

  const linhasBase = computed<readonly LinhaTabela<Evento>[]>(() => {
    if (props.dados === null) return []
    return linhasDoDia(props.dados.eventos, props.dados.ocorrencias, props.data)
  })

  const linhasFiltradas = computed<readonly LinhaTabela<Evento>[]>(() =>
    filtrarEventos(linhasBase.value, filtros.value),
  )

  const termos = computed<readonly string[]>(() => separarTermos(busca.value))

  const linhasBuscadas = computed<readonly LinhaTabela<Evento>[]>(() => {
    const resultado = buscarLinhas(
      linhasFiltradas.value,
      termos.value,
      textosDaLinha,
      (linha) => linha.item.observacoes,
    )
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

  const linhasOrdenadas = computed<readonly LinhaTabela<Evento>[]>(() =>
    ordenarLinhas(
      linhasBuscadas.value,
      COLUNA_POR_CHAVE.get(ordem.value.chave),
      ordem.value.direcao,
    ),
  )

  const paginacao = computed(() => paginar(linhasOrdenadas.value, pagina.value))
  const linhasPagina = computed<readonly LinhaTabela<Evento>[]>(() => paginacao.value.linhas)
  const totalPaginas = computed<number>(() => paginacao.value.totalPaginas)
  const textoMostrando = computed<string>(() =>
    calcularTextoMostrando(linhasOrdenadas.value.length, paginacao.value.pagina),
  )
  const totalDia = computed<number>(() => linhasBase.value.length)
  const textoData = computed<string>(() => formatarDataBR(props.data))
  const temFiltro = computed<boolean>(() => temFiltroAtivo(filtros.value))
  const mensagemErro = computed<string>(() => props.mensagemErro)

  const estado = computed<EstadoTabela>(() => {
    if (props.estado === 'ERRO') return 'ERRO'
    if (props.estado === 'CARREGANDO') return 'CARREGANDO'
    if (linhasBase.value.length === 0) return 'VAZIO_PERIODO'
    if (linhasOrdenadas.value.length === 0) return 'VAZIO_BUSCA'
    return 'PRONTO'
  })

  // Trocar de dia, filtrar, buscar ou reordenar volta ao começo.
  watch([ordem, filtros, busca, () => props.data], () => {
    pagina.value = 1
  })

  function aoDigitarBusca(evento: Event): void {
    const alvo = evento.target as HTMLInputElement | null
    busca.value = alvo?.value ?? ''
  }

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

  function aoAlternarPorte(evento: Event): void {
    const alvo = evento.target as HTMLInputElement | null
    filtros.value = {
      ...filtros.value,
      grandePorte: alvo?.checked === true ? true : null,
    }
  }

  function limparFiltros(): void {
    filtros.value = { ...FILTROS_VAZIOS }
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

  function fechar(): void {
    emit('fechar')
  }

  function diaAnterior(): void {
    emit('dia-anterior')
  }

  function diaSeguinte(): void {
    emit('dia-seguinte')
  }

  function abrir(evento: Evento): void {
    emit('abrir', evento)
  }

  // -------------------------------------------------------------------------
  // Linha de rascunho no fim da tabela (RF-2.3): vive fora do pipeline de
  // dados; ao gravar, o calendário recarrega o mês e o dia (evento 'criado').
  // -------------------------------------------------------------------------

  const rascunho = useRascunhoTabela({
    naturezas: computed(() => props.naturezas),
    tiposEspaco: computed(() => props.tiposEspaco),
    aoCriado: (dataPrimeira) => emit('criado', dataPrimeira),
    buscarEventoPorId: (id) => props.dados?.eventos.find((e) => e.id === id),
  })

  function abrirRascunho(): void {
    if (!podeEscrever.value) return
    rascunho.abrir()
  }

  async function salvarRascunho(): Promise<void> {
    if (!podeEscrever.value) return
    await rascunho.salvar()
  }

  return {
    busca,
    ordem,
    filtros,
    pagina,
    estado,
    mensagemErro,
    linhasPagina,
    termos,
    totalPaginas,
    textoMostrando,
    textoData,
    totalDia,
    temFiltro,
    statuses: STATUSES_EVENTO,
    rotulosStatus: ROTULOS_STATUS,
    podeEscrever,
    rascunhoAtivo: rascunho.ativo,
    rascunhoVisao: rascunho.visao,
    rascunhoSalvando: computed<boolean>(() => rascunho.visao.value?.salvando === true),
    abrirRascunho,
    salvarRascunho,
    descartarRascunho: rascunho.descartar,
    aoEditarCelulaRascunho: rascunho.aoEditarCelula,
    aoFocarCelulaRascunho: rascunho.aoFocarCelula,
    aoSairCelulaRascunho: rascunho.aoSairCelula,
    aoTeclarCelulaRascunho: rascunho.aoTeclarCelula,
    aoDigitarBusca,
    aoMudarStatus,
    aoMudarNatureza,
    aoMudarTipoEspaco,
    aoAlternarPorte,
    limparFiltros,
    cicloOrdenacao,
    mudarPagina,
    fechar,
    diaAnterior,
    diaSeguinte,
    abrir,
  }
}
