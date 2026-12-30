import { computed, type ComputedRef } from 'vue'
import { destinosDe, textoDoBloco } from '@/utils/kanban'
import type { ColunaKanban, CardKanban } from '@/types/kanban'
import type { EventoConflitanteResumo } from '@/types/conflito'

/**
 * Dados prontos do card de conflito (RF-4.2): texto do bloco destacado,
 * destinos do menu "Mover para…" e as linhas exibidas só quando existem
 * (montagem/desmontagem, público, selo de grande porte).
 */

export interface CardConflitoProps {
  readonly card: CardKanban
  readonly coluna: ColunaKanban
  readonly movendo: boolean
  readonly arrastando: boolean
  readonly podeEscrever: boolean
}

export interface CardConflitoApi {
  readonly evento: ComputedRef<EventoConflitanteResumo>
  readonly textoBloco: ComputedRef<string>
  readonly destinos: ComputedRef<readonly ColunaKanban[]>
  readonly temMontagem: ComputedRef<boolean>
  readonly temDesmontagem: ComputedRef<boolean>
  readonly textoPublico: ComputedRef<string>
}

export function useCardConflito(props: CardConflitoProps): CardConflitoApi {
  const evento = computed<EventoConflitanteResumo>(() => props.card.evento)

  const textoBloco = computed<string>(() =>
    textoDoBloco(props.card.bloco.inicio, props.card.bloco.fim),
  )

  const destinos = computed<readonly ColunaKanban[]>(() =>
    props.podeEscrever ? destinosDe(evento.value.status) : [],
  )

  // Montagem/desmontagem aparecem no card só quando informadas (RF-4.2):
  // a ocupação padrão é a derivada do horário.
  const temMontagem = computed<boolean>(() => evento.value.montagemTexto.length > 0)
  const temDesmontagem = computed<boolean>(() => evento.value.desmontagemTexto.length > 0)

  const textoPublico = computed<string>(
    () => `${evento.value.publicoEstimado ?? 0} pessoas`,
  )

  return {
    evento,
    textoBloco,
    destinos,
    temMontagem,
    temDesmontagem,
    textoPublico,
  }
}
