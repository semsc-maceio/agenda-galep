import type { Natureza } from './catalogo'
import type { StatusEvento } from './evento'
import type { CampoEvento, CamposEvento } from './formulario'
import type { Instante } from './tempo'
import type { ImpedimentoPrevisto } from '../services/eventos-mutacoes'

/**
 * Contrato de apresentação da linha de rascunho da tabela (RF-2.3). É um
 * retrato pronto para render: o componente .vue não calcula validação, prévia
 * de tipo de espaço nem conflitos — apenas exibe o que chega aqui.
 */
export interface RascunhoTabelaVisao {
  readonly campos: CamposEvento
  /** Erros visíveis (campos tocados ou tentativa de salvar). */
  readonly erros: Readonly<Partial<Record<CampoEvento, string>>>
  readonly naturezas: readonly Natureza[]
  readonly statuses: readonly StatusEvento[]
  readonly rotulosStatus: Readonly<Record<StatusEvento, string>>
  readonly tipoEspaco: string
  readonly grandePorte: boolean
  readonly ocorrencias: string
  readonly resumo: string
  readonly mensagemConflito: string
  /** Eventos em conflito exato de bairro e período (bloqueia o ocupante atual). */
  readonly conflitos: readonly string[]
  /** Eventos em local parecido, como aviso (não bloqueiam a gravação). */
  readonly locaisParecidos: readonly string[]
  /**
   * Detalhes estruturados dos eventos em conflito exato. Usados para render o
   * card de ciência de conflito com processo, bairro, data/hora e data de
   * solicitação do evento encontrado.
   */
  readonly conflitosDetalhados: readonly ConflitoDetalhado[]
  /**
   * Detalhes estruturados dos eventos em local parecido. Usados para render o
   * card de ciência de conflito com processo, local, data/hora e data de
   * solicitação do evento encontrado.
   */
  readonly locaisParecidosDetalhados: readonly LocalParecidoDetalhado[]
  readonly salvando: boolean
  readonly erroGeral: string
  /** Erro de impedimento de local (bloqueio crítico, impede o salvamento). */
  readonly erroImpedimento: string
  /** Impedimentos ativos que cobrem o local/período digitado (prévia). */
  readonly impedimentosPrevistos: readonly ImpedimentoPrevisto[]
  readonly precisaConfirmar: boolean
  readonly valido: boolean
}

/** Evento em conflito exato de bairro e período. */
export interface ConflitoDetalhado {
  readonly eventoId: string
  readonly numeroProcesso: string
  readonly nomeEvento: string
  readonly status: StatusEvento
  readonly endereco: string
  readonly inicio: Instante
  readonly fim: Instante
  /** Data de solicitação do evento encontrado (para comparação cronológica). */
  readonly solicitacao: string
}

/** Evento em local parecido (não é conflito exato). */
export interface LocalParecidoDetalhado {
  readonly eventoId: string
  readonly numeroProcesso: string
  readonly nomeEvento: string
  readonly status: StatusEvento
  /** Endereço como está gravado no evento encontrado. */
  readonly endereco: string
  readonly inicio: Instante
  readonly fim: Instante
  /** Data de solicitação do evento encontrado (para comparação cronológica). */
  readonly solicitacao: string
}
