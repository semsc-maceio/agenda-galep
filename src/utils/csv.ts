/**
 * Leitura de CSV da planilha (RF-0.1): detecta codificação (UTF-8 com ou sem
 * BOM; Windows-1252) e separador (vírgula, ponto e vírgula ou tabulação), e
 * faz o parse com aspas no estilo RFC 4180 (aspas duplas escapadas, campo
 * com vírgula e quebra de linha dentro de aspas).
 */

export interface ArquivoTexto {
  readonly texto: string
  readonly codificacao: 'UTF-8' | 'UTF-8-BOM' | 'WINDOWS-1252'
}

export interface PlanilhaCsv {
  readonly cabecalho: readonly string[]
  readonly linhas: readonly (readonly string[])[]
}

/** Decodifica o arquivo: BOM explícito, tentativa UTF-8 estrita e fallback cp1252. */
export function decodificarCsv(buffer: ArrayBuffer): ArquivoTexto {
  const bytes = new Uint8Array(buffer)

  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return {
      texto: new TextDecoder('utf-8').decode(bytes.subarray(3)),
      codificacao: 'UTF-8-BOM',
    }
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    throw new Error('Codificação UTF-16 não é suportada. Reexporte o arquivo em UTF-8.')
  }

  try {
    return {
      texto: new TextDecoder('utf-8', { fatal: true }).decode(bytes),
      codificacao: 'UTF-8',
    }
  } catch {
    return {
      texto: new TextDecoder('windows-1252').decode(bytes),
      codificacao: 'WINDOWS-1252',
    }
  }
}

/** Candidatos a separador, em ordem de preferência em caso de empate. */
const SEPARADORES = [';', ',', '\t'] as const

/** Detecta o separador pela linha que tem mais campos (cabeçalho em geral). */
export function detectarSeparador(texto: string): (typeof SEPARADORES)[number] {
  const amostra = texto.split(/\r?\n/u).slice(0, 5)
  let melhor: (typeof SEPARADORES)[number] = ';'
  let melhorContagem = 1

  for (const separador of SEPARADORES) {
    const contagem = Math.max(
      ...amostra.map((linha) => camposForaDeAspas(linha, separador).length),
    )
    if (contagem > melhorContagem) {
      melhor = separador
      melhorContagem = contagem
    }
  }
  return melhor
}

/** Campos de uma linha contando apenas separadores fora de aspas. */
function camposForaDeAspas(linha: string, separador: string): string[] {
  const campos: string[] = []
  let campo = ''
  let dentroDeAspas = false

  for (let i = 0; i < linha.length; i += 1) {
    const c = linha[i] ?? ''
    if (dentroDeAspas) {
      campo += c
      if (c === '"') dentroDeAspas = false
      continue
    }
    if (c === '"') {
      campo += c
      dentroDeAspas = true
      continue
    }
    if (c === separador) {
      campos.push(campo)
      campo = ''
      continue
    }
    campo += c
  }
  campos.push(campo)
  return campos
}

/** Faz o parse completo do texto (linhas com quebra dentro de aspas tratadas). */
export function parseCsv(texto: string, separador: string): PlanilhaCsv {
  const registros: string[][] = []
  let campo = ''
  let campos: string[] = []
  let dentroDeAspas = false

  for (let i = 0; i < texto.length; i += 1) {
    const c = texto[i] ?? ''

    if (dentroDeAspas) {
      if (c === '"') {
        const proximo = texto[i + 1] ?? ''
        if (proximo === '"') {
          campo += '"'
          i += 1
          continue
        }
        dentroDeAspas = false
        continue
      }
      campo += c
      continue
    }

    if (c === '"') {
      dentroDeAspas = true
      continue
    }
    if (c === separador) {
      campos.push(campo)
      campo = ''
      continue
    }
    if (c === '\r') continue
    if (c === '\n') {
      if (campo.length > 0 || campos.length > 0) {
        campos.push(campo)
        registros.push(campos)
        campo = ''
        campos = []
      }
      continue
    }
    campo += c
  }
  if (campo.length > 0 || campos.length > 0) {
    campos.push(campo)
    registros.push(campos)
  }

  const limpos = registros.map((r) => r.map((f) => f.trim())).filter((r) => r.some((f) => f !== ''))
  const cabecalho = limpos[0] ?? []
  return { cabecalho, linhas: limpos.slice(1) }
}
