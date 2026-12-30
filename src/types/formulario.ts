import type { StatusEvento } from './evento'
import type { DataISO, Instante } from './tempo'

/**
 * Modelo do formulário de evento (Marco 3). Guarda exatamente os campos
 * editáveis e no formato em que são digitados; os campos derivados
 * (ocorrências, ocupações, local, tipo de espaço, grande porte, busca) são
 * calculados pelo banco ao gravar (triggers da migração 0001).
 */

export interface CamposEvento {
  readonly numeroProcesso: string
  /** Solicitação no formato ISO 'AAAA-MM-DD' (input type=date). */
  readonly solicitacao: DataISO
  readonly nomeEvento: string
  readonly responsavel: string
  /** CPF/CNPJ do responsável, usado nos documentos do processo. */
  readonly cpfCnpj: string
  readonly endereco: string
  /** Estrutura/espaço utilizado no evento, usado nos documentos do processo. */
  readonly estrutura: string
  readonly bairroTexto: string
  /** Campo "Datas" da especificação: '20/11/2026, 25/11/2026 A 27/11/2026'. */
  readonly datasTexto: string
  /** Campo "Horário": '18:00 ÀS 22:00; 21/11/2026: 14:00 ÀS 20:00'. */
  readonly horarioTexto: string
  /** Montagem opcional: 'HH:MM' ou 'DD/MM/AAAA HH:MM'. */
  readonly montagemTexto: string
  /** Desmontagem opcional: 'HH:MM' ou 'DD/MM/AAAA HH:MM'. */
  readonly desmontagemTexto: string
  readonly naturezaId: string
  /** Texto do público ('' = não informado), para validar sem perder o que foi digitado. */
  readonly publicoEstimado: string
  readonly status: StatusEvento
  readonly observacoes: string
  /** Interdição de via: bloqueia a via pública durante o evento. */
  readonly interdicaoVia: boolean
}

export type CampoEvento = keyof CamposEvento

/** Erro por campo; só os campos inválidos aparecem. */
export type ErrosCampos = Readonly<Partial<Record<CampoEvento, string>>>

export interface ResultadoValidacao {
  readonly valido: boolean
  readonly erros: ErrosCampos
  readonly avisos: readonly string[]
  /** Primeiro campo com erro, para levar o foco até ele. */
  readonly primeiroErro: CampoEvento | null
}

/** Conflito de ocupação devolvido pela RPC `conflitos_previstos`. */
export interface ConflitoPrevisto {
  readonly eventoId: string
  readonly numeroProcesso: string
  readonly nomeEvento: string
  readonly status: StatusEvento
  /** Trecho sobreposto, em minutos absolutos de Maceió. */
  readonly inicio: Instante
  readonly fim: Instante
}

/**
 * Evento em local parecido devolvido pela RPC `locais_parecidos_previstos`.
 * Não é conflito exato: a normalização não uniu as grafias, então a prévia
 * pede confirmação humana e sugere cadastrar uma exceção de local.
 */
export interface LocalParecido {
  readonly eventoId: string
  readonly numeroProcesso: string
  readonly nomeEvento: string
  readonly status: StatusEvento
  /** Endereço como está gravado no evento encontrado. */
  readonly endereco: string
  /** Trecho sobreposto, em minutos absolutos de Maceió. */
  readonly inicio: Instante
  readonly fim: Instante
}
