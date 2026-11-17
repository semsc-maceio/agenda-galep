import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import { detectarConflitos } from '@/services/conflitos'
import type { GrupoConflito } from '@/types/conflito'

/**
 * Cache de detecção de conflitos por ano/mês (RF-4.8/RF-4.9): o resultado do
 * RPC detectar_conflitos é compartilhado entre o kanban, os indicadores da
 * tabela, do calendário e do detalhe. Cada entrada é indexada por 'AAAA-MM';
 * a detecção não grava nada no banco e é recalculada a cada mudança de
 * status, datas, horário ou endereço (então este cache é invalidado nessas
 * operações). Uma detecção que termina depois de uma invalidação é descartada
 * para não repovoar o cache com dado velho.
 */

export type EstadoConflitos = 'CARREGANDO' | 'PRONTO' | 'ERRO'

export interface EntradaConflitos {
  readonly estado: EstadoConflitos
  readonly grupos: readonly GrupoConflito[]
  readonly erro: string
}

export function chaveMesConflitos(ano: number, mes: number): string {
  return `${ano}-${String(mes).padStart(2, '0')}`
}

export const useCacheConflitosStore = defineStore('cacheConflitos', () => {
  const entradas = shallowRef<Record<string, EntradaConflitos>>({})
  const emAndamento = new Map<string, Promise<readonly GrupoConflito[]>>()
  /** Sobe a cada invalidação: respostas de detecções antigas são ignoradas. */
  let geracao = 0

  function definir(chave: string, entrada: EntradaConflitos): void {
    entradas.value = { ...entradas.value, [chave]: entrada }
  }

  function entradaDe(ano: number, mes: number): EntradaConflitos | null {
    return entradas.value[chaveMesConflitos(ano, mes)] ?? null
  }

  /** Garante a detecção do período; deduplica chamadas simultâneas. */
  async function carregar(ano: number, mes: number): Promise<readonly GrupoConflito[]> {
    const chave = chaveMesConflitos(ano, mes)
    const atual = entradas.value[chave]
    if (atual !== undefined && atual.estado === 'PRONTO') return atual.grupos
    const promessaExistente = emAndamento.get(chave)
    if (promessaExistente !== undefined) return promessaExistente

    const minhaGeracao = geracao
    // A referência é preenchida no mesmo tick; o finally só roda após o await.
    let promessa: Promise<readonly GrupoConflito[]> = Promise.resolve([])
    promessa = (async () => {
      definir(chave, { estado: 'CARREGANDO', grupos: [], erro: '' })
      try {
        const grupos = await detectarConflitos(ano, mes)
        if (minhaGeracao === geracao) definir(chave, { estado: 'PRONTO', grupos, erro: '' })
        return grupos
      } catch (e) {
        const erro = e instanceof Error ? e.message : 'Falha ao detectar conflitos.'
        if (minhaGeracao === geracao) definir(chave, { estado: 'ERRO', grupos: [], erro })
        throw e
      } finally {
        if (emAndamento.get(chave) === promessa) emAndamento.delete(chave)
      }
    })()
    emAndamento.set(chave, promessa)
    return promessa
  }

  /** Após importação ou edição de evento: nenhuma visão pode mostrar conflito velho. */
  function invalidar(): void {
    geracao += 1
    emAndamento.clear()
    entradas.value = {}
  }

  function invalidarMes(ano: number, mes: number): void {
    geracao += 1
    emAndamento.delete(chaveMesConflitos(ano, mes))
    const novo = { ...entradas.value }
    delete novo[chaveMesConflitos(ano, mes)]
    entradas.value = novo
  }

  return { entradas, entradaDe, carregar, invalidar, invalidarMes }
})
