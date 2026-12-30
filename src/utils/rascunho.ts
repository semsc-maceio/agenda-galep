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
  cpfCnpj: {
    campo: 'cpfCnpj',
    editor: 'TEXTO',
    caixaAlta: false,
    placeholder: 'CPF/CNPJ',
  },
  endereco: {
    campo: 'endereco',
    editor: 'TEXTO',
    caixaAlta: true,
    placeholder: 'Endereço',
  },
  estrutura: {
    campo: 'estrutura',
    editor: 'TEXTO',
    caixaAlta: true,
    placeholder: 'Estrutura',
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
  /** Marco 19: Interdição de via */
  interdicaoVia: {
    campo: 'interdicaoVia',
    editor: 'TEXTO', // checkbox renderizado no template
    caixaAlta: false,
    placeholder: '',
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
  'cpfCnpj',
  'endereco',
  'estrutura',
  'bairroTexto',
  'naturezaId',
  'publicoEstimado',
  'montagemTexto',
  'desmontagemTexto',
  'observacoes',
  'interdicaoVia',
]

/** Campos livres convertidos para caixa alta enquanto a pessoa digita. */
const CAMPOS_CAIXA_ALTA: ReadonlySet<CampoEvento> = new Set<CampoEvento>([
  'numeroProcesso',
  'nomeEvento',
  'responsavel',
  'cpfCnpj',
  'endereco',
  'estrutura',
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

/**
 * Formata 3–4 dígitos como HH:MM: as duas primeiras casas viram a hora
 * quando formam uma hora válida (até 23); senão só a primeira ("915" →
 * "9:15", "1215" → "12:15").
 */
function formatarDigitosHora(digitos: string): string {
  const duas = digitos.slice(0, 2)
  if (Number(duas) <= 23) {
    return digitos.length === 3 ? `${duas}:${digitos.slice(2)}` : `${duas}:${digitos.slice(2, 4)}`
  }
  return digitos.length === 3
    ? `${digitos.slice(0, 1)}:${digitos.slice(1)}`
    : `${digitos.slice(0, 1)}:${digitos.slice(1, 3)}`
}

/** Formata dígitos em DD/MM/AAAA: cada grupo completo de 8 vira uma data. */
function formatarDigitosData(digitos: string): string {
  const partes: string[] = []
  let resto = digitos
  while (resto.length >= 8) {
    const parte = resto.slice(0, 8)
    resto = resto.slice(8)
    partes.push(`${parte.slice(0, 2)}/${parte.slice(2, 4)}/${parte.slice(4, 8)}`)
  }
  if (resto.length > 0) {
    const dia = resto.slice(0, 2)
    if (resto.length <= 2) partes.push(dia)
    else if (resto.length <= 4) partes.push(`${dia}/${resto.slice(2, 4)}`)
    else partes.push(`${dia}/${resto.slice(2, 4)}/${resto.slice(4, 8)}`)
  }
  return partes.join(', ')
}

/**
 * Máscara de digitação do campo Datas (RF-2.3): toda sequência de dígitos
 * vira DD/MM/AAAA conforme a pessoa digita ("30112026" → "30/11/2026") e
 * sequências maiores viram listas ("3011202630112027" →
 * "30/11/2026, 30/11/2027"). Datas já com barras continuam iguais, então a
 * máscara se autocorrige quando as barras saem no meio da digitação.
 */
export function mascararDataDigitada(texto: string): string {
  return texto.replace(/[0-9/]+/gu, (trecho) =>
    formatarDigitosData(trecho.replace(/\//gu, '')),
  )
}

/**
 * Máscara de Montagem/Desmontagem (RF-2.3): aceita só data, só hora ou data
 * e hora. A quantidade de dígitos decide o formato: até 2 ficam crus, 3–4
 * viram HH:MM, 5–8 viram DD/MM/AAAA e 9–12 viram DD/MM/AAAA HH:MM.
 * Idempotente: "18:00", "30/11/2026" e "30/11/2026 18:00" não mudam.
 */
export function mascararMomentoDigitado(texto: string): string {
  const digitos = texto.replace(/\D/gu, '').slice(0, 12)
  if (texto.includes('/') && digitos.length <= 8) {
    const data = formatarDigitosData(digitos)
    return texto.endsWith('/') && !data.endsWith('/') ? `${data}/` : data
  }
  if (digitos.length <= 2) return digitos.length === texto.length ? texto : digitos
  if (digitos.length <= 4) return formatarDigitosHora(digitos)
  if (digitos.length <= 8) return formatarDigitosData(digitos)
  const data = `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4, 8)}`
  const resto = digitos.slice(8)
  if (resto.length <= 2) return `${data} ${resto}`
  return `${data} ${resto.slice(0, 2)}:${resto.slice(2)}`
}

/**
 * Máscara do campo Horário (RF-2.3): "HH:MM ÀS HH:MM", com exceções por
 * data ("; 21/11/2026: 14:00 ÀS 20:00"). Toda sequência de dígitos (com ou
 * sem dois-pontos) vira HH:MM quando tem 3–4 casas e vira data quando tem
 * 5–8 (data de exceção). Trechos adjacentes a barras — parte de uma data
 * já formatada — ficam como estão; dois-pontos digitados depois da
 * sequência são preservados ("21/11/2026:").
 */
export function mascararHorarioDigitado(texto: string): string {
  return texto.replace(/[0-9:]+/gu, (trecho, deslocamento: number, completo: string) => {
    const antes = deslocamento > 0 ? completo[deslocamento - 1] : undefined
    const depois = completo[deslocamento + trecho.length]
    if (antes === '/' || depois === '/') return trecho
    const digitos = trecho.replace(/:/gu, '')
    if (digitos.length <= 2) return trecho
    const formatado =
      digitos.length <= 4 ? formatarDigitosHora(digitos) : formatarDigitosData(digitos)
    return `${formatado}${trecho.endsWith(':') ? ':' : ''}`
  })
}

/** Máscara da célula Horário: aceita só horas e completa o separador "ÀS". */
export function mascararHorarioColunaDigitado(texto: string): string | null {
  const normalizado = texto.toLocaleUpperCase('pt-BR')
  if (/[\/;]/u.test(normalizado) || /[^\d:\sÀAS]/u.test(normalizado)) return null

  const partes = normalizado.split(/\s*(?:ÀS|AS)\s*/u)
  if (partes.length > 2) return null
  const temSeparador = partes.length === 2
  let digitosInicio = (partes[0] ?? '').replace(/\D/gu, '')
  let digitosFim = (partes[1] ?? '').replace(/\D/gu, '')

  if (!temSeparador && digitosInicio.length > 4) {
    digitosFim = digitosInicio.slice(4, 8)
    digitosInicio = digitosInicio.slice(0, 4)
  } else {
    digitosInicio = digitosInicio.slice(0, 4)
    digitosFim = digitosFim.slice(0, 4)
  }

  if (digitosInicio.length === 0) return digitosFim.length === 0 ? '' : null

  const formatarParte = (digitos: string, original: string): string => {
    if (digitos.length <= 2) {
      return original.trimEnd().endsWith(':') ? `${digitos}:` : digitos
    }
    return formatarDigitosHora(digitos)
  }
  const horaInicio = formatarParte(digitosInicio, partes[0] ?? '')
  const horaFim = formatarParte(digitosFim, partes[1] ?? '')
  const horaInicioCompleta =
    digitosInicio.length === 4
    || (digitosInicio.length === 3 && Number(digitosInicio.slice(0, 2)) > 23)

  if (temSeparador || horaInicioCompleta) return `${horaInicio} ÀS ${horaFim}`
  return horaInicio
}

/** true quando o evento de input é uma remoção (Backspace/Delete). */
export function eRemocao(evento: Event): boolean {
  if (typeof InputEvent === 'function' && evento instanceof InputEvent) {
    return evento.inputType.startsWith('delete') || evento.inputType === 'historyUndo'
  }
  // Ambientes sem InputEvent (testes em node): olha o inputType direto.
  const tipo = (evento as { inputType?: unknown }).inputType
  return typeof tipo === 'string' && (tipo.startsWith('delete') || tipo === 'historyUndo')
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
