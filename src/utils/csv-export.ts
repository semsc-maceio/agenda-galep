/**
 * Geração segura do CSV de rejeitadas da importação (RF-0.7).
 *
 * Duas proteções obrigatórias (LGPD, Art. 46):
 * - CSV Injection: células iniciadas por `=`, `+`, `-`, `@`, TAB ou CR são
 *   prefixadas com apóstrofo, para que Excel/Calc não as executem como
 *   fórmula ao abrir o arquivo.
 * - Vazamento de detalhes internos: mensagens cruas do Postgres (constraints,
 *   nomes de tabelas, stack) são substituídas por texto administrativo.
 */

import { traduzirErroImpedimento } from './impedimentos'

/** Padrões de erro interno do banco/PostgREST que nunca devem sair no CSV. */
const PADRAO_TECNICO =
  /(duplicate key|violates|constraint|row-level security|null value in column|invalid input syntax|permission denied|pgrst|relation "|column "|stack trace|pg_|sqlstate)/iu

/** Caracteres que abrem fórmula em planilhas. */
const INICIO_DE_FORMULA = /^[=+\-@\t\r]/u

/** Neutraliza o conteúdo de uma célula contra execução de fórmula. */
export function neutralizarFormulaCsv(valor: string): string {
  return INICIO_DE_FORMULA.test(valor) ? `'${valor}` : valor
}

/** Escapa um campo no padrão RFC 4180 e neutraliza fórmulas. */
export function escaparCampoCsv(valor: string): string {
  const seguro = neutralizarFormulaCsv(valor)
  if (/[;,"\n\r]/u.test(seguro)) return `"${seguro.replace(/"/gu, '""')}"`
  return seguro
}

/**
 * Converte o motivo de uma linha rejeitada em mensagem administrativa.
 * Preserva os casos conhecidos (impedimento, autorização, processo repetido)
 * e troca qualquer detalhe técnico por um texto genérico.
 */
export function sanitizarMotivoImportacao(motivo: string): string {
  const limpo = motivo.trim()
  if (limpo.length === 0) return 'Linha recusada. Confira os dados.'

  const impedimento = traduzirErroImpedimento(limpo)
  if (impedimento !== null) return impedimento

  if (limpo.startsWith('AUTORIZACAO_BLOQUEADA|')) {
    return 'Conflito de autorização: já existe evento autorizado neste local e período.'
  }
  if (limpo.includes('eventos_numero_processo_key') || limpo.includes('duplicate key value')) {
    return 'Já existe um evento cadastrado com este número de processo.'
  }
  if (PADRAO_TECNICO.test(limpo)) {
    return 'Registro recusado pelo banco. Confira os dados e tente novamente.'
  }
  return limpo
}

/** Linhas do CSV de rejeitadas, já sanitizadas e prontas para gravação. */
export function montarLinhasCsvRejeitadas(opcoes: {
  readonly cabecalho: readonly string[]
  readonly separador: string
  readonly linhasBrutas: readonly (readonly string[])[]
  readonly motivosPorLinha: ReadonlyMap<number, string>
}): readonly string[] {
  const { cabecalho, separador, linhasBrutas, motivosPorLinha } = opcoes
  const campos = [...cabecalho, 'MOTIVO']
  const linhas: string[] = [campos.map(escaparCampoCsv).join(separador)]
  for (const [linha, motivo] of motivosPorLinha) {
    const bruta = linhasBrutas[linha - 2]
    if (bruta === undefined) continue
    linhas.push([...bruta, sanitizarMotivoImportacao(motivo)].map(escaparCampoCsv).join(separador))
  }
  return linhas
}
