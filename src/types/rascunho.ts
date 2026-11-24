import type { Natureza } from './catalogo'
import type { StatusEvento } from './evento'
import type { CampoEvento, CamposEvento } from './formulario'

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
  readonly conflitos: readonly string[]
  /** Eventos em local parecido, como aviso (não bloqueiam a gravação). */
  readonly locaisParecidos: readonly string[]
  readonly salvando: boolean
  readonly erroGeral: string
  readonly precisaConfirmar: boolean
  readonly valido: boolean
}
