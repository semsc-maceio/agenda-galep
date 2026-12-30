import type { DataISO, IntervaloHorario, Minutos } from './tempo'

/**
 * Status de um evento (seção 6.1). A ordem de exibição/ordenação é a constante
 * `ORDEM_STATUS` (RT-3: Pendente, Autorizado, Indeferido, Desistente, Irregular).
 */
export const STATUSES_EVENTO = [
  'PENDENTE',
  'AUTORIZADO',
  'INDEFERIDO',
  'DESISTENTE',
  'IRREGULAR',
] as const

export type StatusEvento = (typeof STATUSES_EVENTO)[number]

export const ORDEM_STATUS: Readonly<Record<StatusEvento, number>> = {
  PENDENTE: 0,
  AUTORIZADO: 1,
  INDEFERIDO: 2,
  DESISTENTE: 3,
  IRREGULAR: 4,
}

/** Tipos de conflito (seção 7.6), em ordem de gravidade. */
export const TIPOS_CONFLITO = ['CRITICO', 'ATENCAO', 'COTACAO_MULTIPLA'] as const

export type TipoConflito = (typeof TIPOS_CONFLITO)[number]

export const ORDEM_GRAVIDADE_CONFLITO: Readonly<Record<TipoConflito, number>> = {
  CRITICO: 0,
  ATENCAO: 1,
  COTACAO_MULTIPLA: 2,
}

/**
 * Bloco de datas do campo "Datas" (seção 6.7): uma data isolada ou um intervalo
 * em que o local fica ocupado sem interrupção (seção 6.6).
 */
export type BlocoDatas =
  | { readonly tipo: 'UNICA'; readonly inicio: DataISO; readonly fim: DataISO }
  | { readonly tipo: 'INTERVALO'; readonly inicio: DataISO; readonly fim: DataISO }

/** Exceção de horário para uma data específica (seção 6.7). */
export interface ExcecaoHorario {
  readonly data: DataISO
  readonly horario: IntervaloHorario
}

/** Uma ocorrência: cada dia em que o evento acontece, com o horário do dia (seção 6.6). */
export interface Ocorrencia {
  readonly data: DataISO
  readonly horario: IntervaloHorario
}

/** Momento de montagem/desmontagem resolvido (seção 6.4). Sempre preenchido. */
export interface MomentoResolvido {
  /** Texto original digitado/importado; '' quando assumido. */
  readonly texto: string
  /** true quando o usuário informou; false quando foi assumido do evento. */
  readonly informado: boolean
  readonly data: DataISO
  readonly minutos: Minutos
}

/** Resultado da resolução de montagem/desmontagem, com erro de validação quando houver. */
export interface MomentoParseado {
  readonly momento: MomentoResolvido | null
  readonly erro: string | null
}

/** Auditoria automática (seção 6.1). */
export interface Auditoria {
  readonly criadoPor: string
  readonly criadoEm: string
  readonly atualizadoPor: string
  readonly atualizadoEm: string
}

/**
 * Evento (modelo lógico da seção 6.1). Campos derivados chegam do banco
 * (fonte da verdade) e não são editáveis pela interface.
 */
export interface Evento {
  readonly id: string
  readonly numeroProcesso: string
  readonly solicitacao: DataISO
  readonly nomeEvento: string
  readonly responsavel: string
  /** CPF ou CNPJ do responsável, usado nos documentos do processo. */
  readonly cpfCnpj: string
  readonly endereco: string
  /** Estrutura/espaço utilizado no evento, usado nos documentos do processo. */
  readonly estrutura: string
  /** Texto original do bairro, como digitado/importado. */
  readonly bairroTexto: string
  /** Vínculo ao catálogo de bairros; null = BAIRRO DESCONHECIDO. */
  readonly bairroId: string | null
  readonly montagemTexto: string
  readonly montagem: MomentoResolvido
  readonly datasTexto: string
  readonly blocosDatas: readonly BlocoDatas[]
  readonly horarioTexto: string
  readonly horarioPadrao: IntervaloHorario | null
  readonly excecoesHorario: readonly ExcecaoHorario[]
  readonly desmontagemTexto: string
  readonly desmontagem: MomentoResolvido
  readonly naturezaId: string
  /** Nome resolvido da natureza, para exibição e filtros. */
  readonly naturezaNome: string
  readonly tipoEspacoNome: string
  readonly bairroNome: string
  readonly publicoEstimado: number | null
  readonly status: StatusEvento
  readonly observacoes: string
  // Derivados (somente leitura):
  readonly tipoEspacoId: string | null
  readonly localChave: string
  readonly grandePorte: boolean
  readonly buscaTexto: string
  /** Primeira ocorrência do evento (derivada no banco, migração 0002). */
  readonly primeiraData: DataISO | null
  readonly auditoria: Auditoria
  /** Indica se o evento interdita a via pública (seção 6.1 / Marco 19). */
  readonly interdicaoVia: boolean
  /** Chaves de bairro derivadas do texto no banco (inclui aliases do catálogo). */
  readonly bairrosChave?: readonly string[]
}

/** Rascunho de evento em edição no formulário ou na linha nova da tabela. */
export type RascunhoEvento = Omit<
  Evento,
  | 'id'
  | 'auditoria'
  | 'tipoEspacoId'
  | 'localChave'
  | 'grandePorte'
  | 'buscaTexto'
  | 'primeiraData'
  | 'naturezaNome'
  | 'tipoEspacoNome'
  | 'bairroNome'
>
