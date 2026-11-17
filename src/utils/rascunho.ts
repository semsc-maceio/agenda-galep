import type { TipoEspaco } from '@/types/catalogo'
import type { CampoEvento } from '@/types/formulario'
import { derivarTipoEspaco } from './normalizacao'

/**
 * Configuração da linha de rascunho da tabela (RF-2.3): cada coluna vira um
 * editor conforme o tipo do campo. As regras de caixa alta e de ordem de foco
 * ficam aqui para que o componente .vue só renderize o que o composable expõe.
 */

export type EditorRascunho = 'TEXTO' | 'DATA' | 'NUMERO' | 'NATUREZA'

export interface CelulaRascunho {
  readonly campo: CampoEvento
  readonly editor: EditorRascunho
  readonly caixaAlta: boolean
  readonly placeholder: string
}

/**
 * Colunas da tabela (chave de `COLUNAS_EVENTO`) → campo editável. A coluna
 * Data edita o texto de datas como digitado; Horário edita o texto completo
 * (padrão + exceções). Status não é coluna: é editado sob o nome.
 */
const CELULAS: Readonly<Record<string, CelulaRascunho>> = {
  numeroProcesso: {
    campo: 'numeroProcesso',
    editor: 'TEXTO',
    caixaAlta: true,
    placeholder: 'Nº do processo',
  },
  solicitacao: {
    campo: 'solicitacao',
    editor: 'DATA',
    caixaAlta: false,
    placeholder: '',
  },
  nomeEvento: {
    campo: 'nomeEvento',
    editor: 'TEXTO',
    caixaAlta: true,
    placeholder: 'Nome do evento',
  },
  data: {
    campo: 'datasTexto',
    editor: 'TEXTO',
    caixaAlta: true,
    placeholder: 'DD/MM/AAAA',
  },
  horario: {
    campo: 'horarioTexto',
    editor: 'TEXTO',
    caixaAlta: true,
    placeholder: 'HH:MM ÀS HH:MM',
  },
  responsavel: {
    campo: 'responsavel',
    editor: 'TEXTO',
    caixaAlta: true,
    placeholder: 'Responsável',
  },
  endereco: {
    campo: 'endereco',
    editor: 'TEXTO',
    caixaAlta: true,
    placeholder: 'Endereço',
  },
  bairro: {
    campo: 'bairroTexto',
    editor: 'TEXTO',
    caixaAlta: true,
    placeholder: 'Bairro',
  },
  natureza: {
    campo: 'naturezaId',
    editor: 'NATUREZA',
    caixaAlta: false,
    placeholder: 'Natureza',
  },
  publicoEstimado: {
    campo: 'publicoEstimado',
    editor: 'NUMERO',
    caixaAlta: false,
    placeholder: '0',
  },
  montagem: {
    campo: 'montagemTexto',
    editor: 'TEXTO',
    caixaAlta: true,
    placeholder: 'opcional',
  },
  desmontagem: {
    campo: 'desmontagemTexto',
    editor: 'TEXTO',
    caixaAlta: true,
    placeholder: 'opcional',
  },
  observacoes: {
    campo: 'observacoes',
    editor: 'TEXTO',
    caixaAlta: true,
    placeholder: 'opcional',
  },
}

export function celulaRascunho(chave: string): CelulaRascunho | null {
  return CELULAS[chave] ?? null
}

/** Ordem de foco/teclado (Tab e Enter): espelha a ordem visual da linha. */
export const CAMPOS_NA_ORDEM: readonly CampoEvento[] = [
  'numeroProcesso',
  'solicitacao',
  'nomeEvento',
  'status',
  'datasTexto',
  'horarioTexto',
  'responsavel',
  'endereco',
  'bairroTexto',
  'naturezaId',
  'publicoEstimado',
  'montagemTexto',
  'desmontagemTexto',
  'observacoes',
]

/** Campos livres convertidos para caixa alta enquanto a pessoa digita. */
const CAMPOS_CAIXA_ALTA: ReadonlySet<CampoEvento> = new Set<CampoEvento>([
  'numeroProcesso',
  'nomeEvento',
  'responsavel',
  'endereco',
  'bairroTexto',
  'datasTexto',
  'horarioTexto',
  'montagemTexto',
  'desmontagemTexto',
  'observacoes',
])

export function emCaixaAlta(campo: CampoEvento, valor: string): string {
  return CAMPOS_CAIXA_ALTA.has(campo) ? valor.toLocaleUpperCase('pt-BR') : valor
}

export function proximoCampo(campo: CampoEvento): CampoEvento | null {
  const indice = CAMPOS_NA_ORDEM.indexOf(campo)
  if (indice < 0) return null
  return CAMPOS_NA_ORDEM[indice + 1] ?? null
}

export function idDoCampo(campo: CampoEvento): string {
  return `rascunho-${campo}`
}

/** Formata progressivamente uma sequência de dígitos como DD/MM/AAAA. */
function formatarDigitosData(digitos: string): string {
  const dia = digitos.slice(0, 2)
  const mes = digitos.slice(2, 4)
  const ano = digitos.slice(4, 8)
  let saida = dia
  if (digitos.length > 2) saida += `/${mes}`
  if (digitos.length > 4) saida += `/${ano}`
  return saida
}

/**
 * Máscara de digitação do campo Datas (RF-2.3): a última sequência de
 * dígitos vira DD/MM/AAAA conforme a pessoa digita ("30112026" →
 * "30/11/2026"). Só o trecho final puro de dígitos é formatado — datas
 * já com barras e os separadores (vírgula, E, A, À) ficam como estão,
 * o que também preserva a remoção com Backspace.
 */
export function mascararDataDigitada(texto: string): string {
  let corte = texto.length
  while (corte > 0) {
    const anterior = texto[corte - 1]
    if (anterior === undefined || !/[0-9/]/u.test(anterior)) break
    corte -= 1
  }
  const cauda = texto.slice(corte)
  if (cauda.length < 3 || !/^\d+$/u.test(cauda)) return texto
  return `${texto.slice(0, corte)}${formatarDigitosData(cauda)}`
}

/**
 * Prévia do tipo de espaço enquanto o endereço é digitado (RF-2.3): usa a
 * mesma derivação do banco (seção 6.3). Vazio fica como travessão; endereço
 * sem palavra-chave vira "não identificado" (o banco grava OUTROS).
 */
export function tipoEspacoPrevisto(endereco: string, tipos: readonly TipoEspaco[]): string {
  if (endereco.trim().length === 0) return '—'
  const tipo = derivarTipoEspaco(endereco, tipos)
  return tipo === 'OUTROS' ? 'não identificado' : tipo
}
