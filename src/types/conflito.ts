import type { DataISO, IntervaloAbsoluto } from './tempo'
import type { StatusEvento, TipoConflito } from './evento'

/** Resumo do evento exibido em cards e avisos de conflito (RF-4.2). */
export interface EventoConflitanteResumo {
  readonly id: string
  readonly numeroProcesso: string
  readonly nomeEvento: string
  readonly status: StatusEvento
  readonly data: DataISO
  readonly horarioTexto: string
  readonly montagemTexto: string
  readonly desmontagemTexto: string
  readonly responsavel: string
  readonly bairroTexto: string
  readonly publicoEstimado: number | null
  readonly grandePorte: boolean
  /** Natureza, para o filtro do kanban (RF-4.6). */
  readonly naturezaId: string
}

/** Um bloco de ocupação em conflito, dentro de um grupo (RF-4.10). */
export interface ConflitoBloco {
  readonly eventoId: string
  /** Data isolada ou intervalo do bloco em conflito. */
  readonly bloco: IntervaloAbsoluto
  readonly janelaSobreposicao: IntervaloAbsoluto
  readonly tipo: TipoConflito
  readonly eventos: readonly EventoConflitanteResumo[]
}

/** Grupo de eventos que disputam o mesmo local (sobreposição encadeada). */
export interface GrupoConflito {
  readonly chaveLocal: string
  readonly localExibivel: string
  readonly bairroTexto: string
  readonly tipo: TipoConflito
  readonly janela: IntervaloAbsoluto
  readonly eventos: readonly EventoConflitanteResumo[]
  readonly blocos: readonly ConflitoBloco[]
}

/** Consequência da verificação prévia para o rascunho (RF-4.11). */
export type ConsequenciaRascunho = 'SEM_CONFLITO' | 'AVISO' | 'BLOQUEIO'

export interface ResultadoVerificacaoPrevia {
  readonly localReconhecido: string
  readonly tipoEspaco: string
  readonly consequencia: ConsequenciaRascunho
  readonly conflitos: readonly ConflitoBloco[]
}
