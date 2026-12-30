import type { PapelUsuario } from './usuario'

/**
 * Tipos da área administrativa (Marco 8, seção 4 e 6.2 da especificação).
 * Visível para usuários com papel ADMIN ou SUDO.
 */

export type AbaAdmin =
  | 'importacao'
  | 'bairros'
  | 'naturezas'
  | 'tipos-espaco'
  | 'excecoes'
  | 'abreviacoes'
  | 'impedimentos'
  | 'documentos'
  | 'usuarios'

export interface AbaAdminInfo {
  readonly id: AbaAdmin
  readonly rotulo: string
}

export const ABAS_ADMIN: readonly AbaAdminInfo[] = [
  { id: 'importacao', rotulo: 'Importação' },
  { id: 'bairros', rotulo: 'Bairros' },
  { id: 'naturezas', rotulo: 'Naturezas' },
  { id: 'tipos-espaco', rotulo: 'Tipos de espaço' },
  { id: 'excecoes', rotulo: 'Exceções de local' },
  { id: 'abreviacoes', rotulo: 'Abreviações' },
  { id: 'impedimentos', rotulo: 'Impedimentos' },
  { id: 'documentos', rotulo: 'Documentos' },
  { id: 'usuarios', rotulo: 'Usuários' },
]

/** Impedimento (fase 2 da especificação, adiantado): bloqueio de eventos por local e período. */
export interface Impedimento {
  readonly id: string
  /** Endereço como digitado pelo administrador (ex.: "RUA DESEMBARGADOR JOSÉ BATISTA DE MELO, 120"). */
  readonly enderecoBase: string
  /** Chave derivada pelo banco (chave_local); mesma regra dos eventos. */
  readonly localChave: string
  readonly motivo: string
  /** ISO timestamptz. */
  readonly inicio: string
  readonly fim: string
  readonly ativo: boolean
}

/** Perfil visto pela administração (o e-mail é a identidade de login). */
export interface PerfilAdmin {
  readonly id: string
  readonly email: string
  readonly papel: PapelUsuario
  readonly nomeCompleto: string
  readonly cpf: string
  /** Iniciais personalizadas para identificar documentos emitidos (até 5 caracteres). */
  readonly identificadorDoc: string
  /** ISO timestamptz. */
  readonly criadoEm: string
}

/** Dados pessoais usados na assinatura da declaração (usuário logado). */
export interface DadosPessoais {
  readonly nomeCompleto: string
  readonly cpf: string
  /** Identificador do administrador emissor dos documentos. */
  readonly identificadorDoc: string
}

/** Bloco de assinatura do alvará (ordem 1 a 4), editável em Administração → Documentos. */
export interface DiretorAlvara {
  readonly ordem: number
  readonly nome: string
  readonly cargo: string
  readonly matricula: string
}

/** Linha do relatório "prefixos classificados como OUTROS" (seção 6.3). */
export interface PrefixoOutros {
  readonly prefixo: string
  readonly quantidade: number
}

/** Abreviação de logradouro: abreviacao → expandido (AV → AVENIDA). */
export interface AbreviacaoLogradouro {
  readonly abreviacao: string
  readonly expandido: string
}
