import type { GrupoConflito } from '@/types/conflito'
import type { StatusEvento } from '@/types/evento'
import type { Instante } from '@/types/tempo'
import { contadoresKanban, grupoResolvido, montarRaias } from './kanban'

/**
 * Cálculos puros do toast de atenção operacional. Reaproveitam a mesma
 * classificação do kanban de conflitos (CRITICO/ATENCAO/COTACAO_MULTIPLA) e
 * a definição de grupo ainda ativo (`grupoResolvido`).
 */

export interface ResumoConflitosAtivos {
  readonly total: number
  readonly critico: number
  readonly atencao: number
  readonly cotacao: number
}

export interface EntradaResumoAlerta {
  readonly conflitos: ResumoConflitosAtivos
  /** Pendentes com ocorrência nos próximos 7 dias (contagem do dashboard). */
  readonly pendentes7Dias: number
  /** Eventos pendentes em conflito ativo com bloco na janela de 7 dias. */
  readonly conflitos7Pendentes: number
  /** Eventos autorizados em conflito ativo com bloco na janela de 7 dias. */
  readonly conflitos7Autorizados: number
}

export type NivelAlertaAtencao = 'critico' | 'atencao'

export interface ResumoAlertaAtencao extends EntradaResumoAlerta {
  readonly conflitos7Dias: number
  /** União dos pendentes dos próximos 7 dias com os eventos em conflito na janela. */
  readonly eventosAtencao7Dias: number
  readonly nivel: NivelAlertaAtencao | null
}

/** Conta os grupos em conflito ainda ativos e os classifica como no kanban. */
export function resumirConflitosAtivos(
  grupos: readonly GrupoConflito[],
): ResumoConflitosAtivos {
  const ativos = grupos.filter((grupo) => !grupoResolvido(grupo))
  const contadores = contadoresKanban(montarRaias(ativos, new Map()))
  return {
    total: ativos.length,
    critico: contadores.critico,
    atencao: contadores.atencao,
    cotacao: contadores.cotacao,
  }
}

/**
 * Eventos únicos envolvidos em conflitos ativos cujo bloco de ocupação
 * intersecta a janela [inicio, fim). O mapa evita contar o mesmo evento duas
 * vezes quando ele aparece em mais de um mês/grupo.
 */
export function eventosEmConflitoNaJanela(
  grupos: readonly GrupoConflito[],
  inicio: Instante,
  fim: Instante,
): ReadonlyMap<string, StatusEvento> {
  const encontrados = new Map<string, StatusEvento>()
  for (const grupo of grupos) {
    if (grupoResolvido(grupo)) continue
    const statusPorEvento = new Map(grupo.eventos.map((evento) => [evento.id, evento.status]))
    for (const bloco of grupo.blocos) {
      const status = statusPorEvento.get(bloco.eventoId)
      if (status === undefined) continue
      if (bloco.bloco.inicio < fim && inicio < bloco.bloco.fim) {
        encontrados.set(bloco.eventoId, status)
      }
    }
  }
  return encontrados
}

/** Monta o resumo exibido no toast e define a severidade visual. */
export function montarResumoAlerta(entrada: EntradaResumoAlerta): ResumoAlertaAtencao {
  const conflitos7Dias = entrada.conflitos7Pendentes + entrada.conflitos7Autorizados
  const eventosAtencao7Dias =
    Math.max(entrada.pendentes7Dias, entrada.conflitos7Pendentes) + entrada.conflitos7Autorizados
  const semAtencao = entrada.conflitos.total === 0 && eventosAtencao7Dias === 0
  const nivel: NivelAlertaAtencao | null = semAtencao
    ? null
    : entrada.conflitos.critico > 0
      ? 'critico'
      : 'atencao'
  return {
    ...entrada,
    conflitos7Dias,
    eventosAtencao7Dias,
    nivel,
  }
}
