import { computed, shallowRef, type ComputedRef, type Ref } from 'vue'
import { carregarEvento } from '@/services/eventos'
import type { Evento } from '@/types/evento'
import type { LinhaTabela } from '@/types/tabela'
import type { DataISO } from '@/types/tempo'
import { datasFimDeSemana } from '@/utils/agenda-exportacao'
import { hojeMaceio } from '@/utils/datas'

/**
 * Seleção institucional de eventos da TabelaView. Os ids vivem em um Set
 * imutável (cada mudança substitui o Set), então a seleção sobrevive à troca
 * de página e ao refino de filtros. Os objetos ficam em um registro interno
 * para que a exportação não dependa de a página atual ainda estar carregada.
 */

export interface SelecaoEventosOpcoes {
  /** Linhas já filtradas/buscadas (todas as páginas), usadas pelos atalhos. */
  readonly linhasFiltradas: () => readonly LinhaTabela<Evento>[]
  /** Datas em que o evento acontece, para o atalho de sexta a domingo. */
  readonly datasDoEvento: (evento: Evento) => readonly DataISO[]
  /** Data corrente injetável nos testes. */
  readonly hoje?: () => DataISO
}

export interface SelecaoEventosApi {
  readonly idsSelecionados: Readonly<Ref<ReadonlySet<string>>>
  readonly quantidade: ComputedRef<number>
  readonly eventosSelecionados: ComputedRef<readonly Evento[]>
  readonly naoAutorizados: ComputedRef<number>
  estaSelecionado(eventoId: string): boolean
  alternar(evento: Evento, marcado: boolean): void
  alternarPagina(linhas: readonly LinhaTabela<Evento>[], marcado: boolean): void
  limpar(): void
  selecionarAutorizadosDoFiltro(): number
  selecionarAutorizadosFimDeSemana(): number
  manterApenasAutorizados(): number
  /** Resolve objetos de ids que porventura não estejam mais no cache. */
  obterSelecionados(): Promise<readonly Evento[]>
}

export function useSelecaoEventos(opcoes: SelecaoEventosOpcoes): SelecaoEventosApi {
  const idsSelecionados = shallowRef<ReadonlySet<string>>(new Set())
  const registro = new Map<string, Evento>()

  const quantidade = computed<number>(() => idsSelecionados.value.size)

  const eventosSelecionados = computed<readonly Evento[]>(() => {
    const eventos: Evento[] = []
    for (const id of idsSelecionados.value) {
      const evento = registro.get(id)
      if (evento !== undefined) eventos.push(evento)
    }
    return eventos
  })

  const naoAutorizados = computed<number>(() => {
    let total = 0
    for (const id of idsSelecionados.value) {
      if (registro.get(id)?.status !== 'AUTORIZADO') total += 1
    }
    return total
  })

  function estaSelecionado(eventoId: string): boolean {
    return idsSelecionados.value.has(eventoId)
  }

  function alternar(evento: Evento, marcado: boolean): void {
    const novos = new Set(idsSelecionados.value)
    if (marcado) {
      registro.set(evento.id, evento)
      novos.add(evento.id)
    } else {
      novos.delete(evento.id)
      registro.delete(evento.id)
    }
    idsSelecionados.value = novos
  }

  function alternarPagina(linhas: readonly LinhaTabela<Evento>[], marcado: boolean): void {
    const novos = new Set(idsSelecionados.value)
    for (const linha of linhas) {
      if (marcado) {
        registro.set(linha.item.id, linha.item)
        novos.add(linha.item.id)
      } else {
        novos.delete(linha.item.id)
        registro.delete(linha.item.id)
      }
    }
    idsSelecionados.value = novos
  }

  function limpar(): void {
    registro.clear()
    idsSelecionados.value = new Set()
  }

  /** Substitui a seleção pelos AUTORIZADOS do conjunto filtrado/buscado. */
  function selecionarAutorizadosDoFiltro(): number {
    const eventos = opcoes
      .linhasFiltradas()
      .map((linha) => linha.item)
      .filter((evento) => evento.status === 'AUTORIZADO')
    registro.clear()
    for (const evento of eventos) registro.set(evento.id, evento)
    idsSelecionados.value = new Set(eventos.map((evento) => evento.id))
    return eventos.length
  }

  /** Substitui a seleção pelos AUTORIZADOS que acontecem de sexta a domingo. */
  function selecionarAutorizadosFimDeSemana(): number {
    const dias = new Set(datasFimDeSemana((opcoes.hoje ?? hojeMaceio)()))
    const eventos = opcoes
      .linhasFiltradas()
      .map((linha) => linha.item)
      .filter(
        (evento) =>
          evento.status === 'AUTORIZADO' &&
          opcoes.datasDoEvento(evento).some((data) => dias.has(data)),
      )
    registro.clear()
    for (const evento of eventos) registro.set(evento.id, evento)
    idsSelecionados.value = new Set(eventos.map((evento) => evento.id))
    return eventos.length
  }

  /** Remove da seleção tudo que não está AUTORIZADO. */
  function manterApenasAutorizados(): number {
    const novos = new Set<string>()
    for (const id of idsSelecionados.value) {
      if (registro.get(id)?.status === 'AUTORIZADO') novos.add(id)
      else registro.delete(id)
    }
    idsSelecionados.value = novos
    return novos.size
  }

  async function obterSelecionados(): Promise<readonly Evento[]> {
    for (const id of idsSelecionados.value) {
      if (!registro.has(id)) registro.set(id, await carregarEvento(id))
    }
    return eventosSelecionados.value
  }

  return {
    idsSelecionados,
    quantidade,
    eventosSelecionados,
    naoAutorizados,
    estaSelecionado,
    alternar,
    alternarPagina,
    limpar,
    selecionarAutorizadosDoFiltro,
    selecionarAutorizadosFimDeSemana,
    manterApenasAutorizados,
    obterSelecionados,
  }
}
