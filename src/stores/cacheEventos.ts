import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import { carregarEventosDoMes, type EventosDoMes } from '@/services/eventos'
import type { Evento } from '@/types/evento'

/**
 * Cache de eventos por ano/mês (RF-1.6): o resultado de uma consulta é
 * compartilhado entre calendário, tabela, kanban e o modal do dia. Cada
 * entrada é indexada por 'AAAA-MM'; a importação invalida tudo (os triggers
 * do banco recalculam os derivados e nenhuma visão pode mostrar dado velho).
 */

export type EstadoCache = 'CARREGANDO' | 'PRONTO' | 'ERRO'

export interface EntradaCache {
  readonly estado: EstadoCache
  readonly dados: EventosDoMes | null
  readonly erro: string
}

export function chaveMes(ano: number, mes: number): string {
  return `${ano}-${String(mes).padStart(2, '0')}`
}

export const useCacheEventosStore = defineStore('cacheEventos', () => {
  // shallowRef: os Map<>s dos dados não precisam de reatividade profunda.
  const entradas = shallowRef<Record<string, EntradaCache>>({})
  const emAndamento = new Map<string, Promise<EventosDoMes>>()

  function definir(chave: string, entrada: EntradaCache): void {
    entradas.value = { ...entradas.value, [chave]: entrada }
  }

  /** Entrada atual (reativa: computeds que a leem se atualizam). */
  function entradaDe(ano: number, mes: number): EntradaCache | null {
    return entradas.value[chaveMes(ano, mes)] ?? null
  }

  /** Mapa O(1) de eventos por ID para o mês atual (evita .find() O(N)). */
  function eventosPorId(ano: number, mes: number): ReadonlyMap<string, Evento> | null {
    const entrada = entradas.value[chaveMes(ano, mes)]
    if (!entrada || entrada.estado !== 'PRONTO' || !entrada.dados) return null
    const map = new Map<string, Evento>()
    for (const evento of entrada.dados.eventos) map.set(evento.id, evento)
    return map
  }

  /** Garante o mês carregado; deduplica chamadas simultâneas. */
  async function carregar(ano: number, mes: number): Promise<EventosDoMes> {
    const chave = chaveMes(ano, mes)
    const atual = entradas.value[chave]
    if (atual !== undefined && atual.estado === 'PRONTO' && atual.dados !== null) {
      return atual.dados
    }
    const promessaExistente = emAndamento.get(chave)
    if (promessaExistente !== undefined) return promessaExistente

    const promessa = (async () => {
      definir(chave, { estado: 'CARREGANDO', dados: null, erro: '' })
      try {
        const dados = await carregarEventosDoMes(ano, mes)
        definir(chave, { estado: 'PRONTO', dados, erro: '' })
        return dados
      } catch (e) {
        definir(chave, {
          estado: 'ERRO',
          dados: null,
          erro: e instanceof Error ? e.message : 'Falha ao carregar os eventos.',
        })
        throw e
      } finally {
        emAndamento.delete(chave)
      }
    })()
    emAndamento.set(chave, promessa)
    return promessa
  }

  /** Após a importação: nenhuma visão pode mostrar dado velho. */
  function invalidar(): void {
    emAndamento.clear()
    entradas.value = {}
  }

  function invalidarMes(ano: number, mes: number): void {
    const novo = { ...entradas.value }
    delete novo[chaveMes(ano, mes)]
    entradas.value = novo
  }

  return { entradas, entradaDe, eventosPorId, carregar, invalidar, invalidarMes }
})
