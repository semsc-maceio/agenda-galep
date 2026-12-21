import type { TipoEspaco } from '@/types/catalogo'

/**
 * Normalização de texto (seção 6.5) e derivação de Local e Tipo de espaço (6.3).
 * O banco é a fonte da verdade; estas funções dão à interface o mesmo resultado
 * em tempo real (pré-visualização no formulário e na linha em edição).
 */

const ESPACOS_REPEATIDOS = /\s{2,}/gu

/** Caixa alta, espaços das pontas removidos e espaços internos reduzidos a um. */
export function paraCaixaAlta(texto: string): string {
  return texto.trim().replace(ESPACOS_REPEATIDOS, ' ').toUpperCase()
}

/** Remove acentos e diacríticos (usado em comparações, não na gravação). */
export function semAcentos(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

/**
 * Texto de busca: minúsculo, sem acentos, sem espaços nas pontas e com
 * espaços internos reduzidos a um. É a mesma forma gravada em `busca_texto`
 * pelo banco, o que permite comparar o termo digitado com o índice trigram.
 */
export function normalizeText(texto: string): string {
  return semAcentos(texto).toLowerCase().trim().replace(/\s{2,}/gu, ' ')
}

/**
 * Chave de comparação: caixa alta, sem acentos, espaços normalizados.
 * Usada para casar bairro com o catálogo e com o GeoJSON, natureza, status etc.
 */
export function chaveComparacao(texto: string): string {
  return normalizeText(texto).toUpperCase()
}

/**
 * Chaves de bairro de um texto que pode listar vários bairros separados por
 * vírgula (trajetos de corrida). Devolve cada segmento normalizado, sem
 * repetições e preservando a ordem digitada.
 */
export function bairrosDoTexto(texto: string): string[] {
  const bairros: string[] = []
  for (const segmento of texto.split(',')) {
    const chave = chaveComparacao(segmento)
    if (chave.length > 0 && !bairros.includes(chave)) bairros.push(chave)
  }
  return bairros
}

/** Abreviações de logradouro expandidas na derivação do Local (seção 6.3). */
const ABBREVIACOES_LOGRADOURO: ReadonlyMap<string, string> = new Map([
  ['AV', 'AVENIDA'],
  ['R', 'RUA'],
  ['PCA', 'PRACA'],
  ['PC', 'PRACA'],
  ['TV', 'TRAVESSA'],
  ['TRAV', 'TRAVESSA'],
  ['ROD', 'RODOVIA'],
  ['ESTR', 'ESTRADA'],
  ['AL', 'ALAMEDA'],
  ['JR', 'JARDIM'],
  ['JD', 'JARDIM'],
  ['CONJ', 'CONJUNTO'],
  ['CJ', 'CONJUNTO'],
  ['QD', 'QUADRA'],
  ['LT', 'LOTE'],
  ['VL', 'VILA'],
  ['EST', 'ESTRADA'],
])

/** Tokens descartados na chave do local (indicadores de número/complemento vazio). */
const TOKENS_IGNORADOS = new Set(['N', 'NO', 'SN', 'S', 'SEM', 'NUMERO', 'KM'])

const PONTUACAO = /[.,;:()\-–/\\]/gu

/** Tokens que indicam complemento — tudo a partir deles é descartado da chave. */
const TOKENS_COMPLEMENTO = new Set([
  'APTO',
  'APARTAMENTO',
  'BLOCO',
  'CASA',
  'SALA',
  'LOJA',
  'ANDAR',
  'TERREO',
  'FUNDOS',
  'GALPAO',
  'EDIFICIO',
  'ED',
])

/**
 * Chave do Local (seção 6.3): logradouro e número, caixa alta, sem acentos,
 * abreviações expandidas, complemento descartado. Dois eventos estão no mesmo
 * local quando esta chave é igual.
 *
 * O número pode vir após vírgula ("AV. X, 100"); palavras depois do número
 * (ex.: APTO 201) são complemento. Um número no meio do nome do logradouro
 * (ex.: AVENIDA 7 DE SETEMBRO) não é confundido com o número do endereço.
 */
export function chaveLocal(endereco: string): string {
  const caixa = semAcentos(paraCaixaAlta(endereco))
  const segmentos = caixa.split(',')

  const expandidos: string[] = []
  for (const segmento of segmentos) {
    const tokens = segmento
      .replace(PONTUACAO, ' ')
      .split(/\s+/u)
      .filter((t) => t.length > 0)

    // A partir do segundo segmento, só um número puro é aceito (ex.: "AV. X, 100");
    // qualquer outra coisa (ex.: ", RUA Y") é complemento e encerra a chave.
    if (expandidos.length > 0) {
      const primeiroUtil = tokens.find((t) => !TOKENS_IGNORADOS.has(t)) ?? ''
      if (!/^\d+$/u.test(primeiroUtil)) break
    }

    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i] ?? ''
      if (TOKENS_IGNORADOS.has(token)) continue
      if (TOKENS_COMPLEMENTO.has(token)) break

      if (/^\d+$/u.test(token)) {
        const proximo = tokens[i + 1]
        const eNumero =
          proximo === undefined || TOKENS_COMPLEMENTO.has(proximo) || /^\d+$/u.test(proximo)
        if (eNumero) {
          expandidos.push(token)
          return expandidos.join(' ')
        }
        expandidos.push(expandeLogradouro(token))
        continue
      }
      expandidos.push(expandeLogradouro(token))
    }
  }

  return expandidos.join(' ')
}

function expandeLogradouro(token: string): string {
  return ABBREVIACOES_LOGRADOURO.get(token) ?? token
}

/**
 * Deriva o Tipo de espaço do início do endereço (seção 6.3): compara o primeiro
 * termo — ou os dois primeiros, para expressões como "CENTRO DE" — com as
 * palavras-chave do catálogo. Sem correspondência, retorna 'OUTROS'.
 *
 * Ex.: "AV. DUQUE DE CAXIAS, 100" → AVENIDA;
 *      "ESCOLA MUNICIPAL X, RUA Y" → ESCOLA (vale o início, não a primeira
 *      palavra-chave encontrada no meio do endereço).
 */
export function derivarTipoEspaco(endereco: string, catalogo: readonly TipoEspaco[]): string {
  const caixa = chaveComparacao(endereco)
  if (caixa.length === 0) return 'OUTROS'

  const tokens = caixa.split(/\s+/u)
  const prefixo1 = tokens[0] ?? ''
  const prefixo2 = `${prefixo1} ${tokens[1] ?? ''}`.trim()

  for (const tipo of catalogo) {
    for (const palavra of tipo.palavrasChave) {
      const chave = chaveComparacao(palavra)
      if (chave.length === 0) continue
      if (prefixo1 === chave || prefixo2 === chave) return tipo.nome
    }
  }
  return 'OUTROS'
}

/**
 * Grande porte (seção 6.3): público estimado maior ou igual a 500.
 * Público vazio resulta em falso (o evento aparece no indicador
 * "sem público informado").
 */
export function eGrandePorte(publicoEstimado: number | null): boolean {
  return publicoEstimado !== null && publicoEstimado >= 500
}

/**
 * Aplica a exceção de local quando a normalização não une grafias do mesmo
 * lugar (seção 6.2). Recebe a chave derivada e devolve a chave canônica,
 * seguindo cadeias (A → B → C) como `chave_local` no banco. O limite de saltos
 * evita laço infinito em um ciclo cadastrado por engano.
 */
export function aplicarExcecaoLocal(
  chave: string,
  excecoes: readonly { readonly chaveOrigem: string; readonly chaveDestino: string }[],
): string {
  let atual = chave
  for (let passos = 0; passos < 20; passos += 1) {
    const excecao = excecoes.find((e) => chaveComparacao(e.chaveOrigem) === atual)
    if (excecao === undefined) break
    const destino = chaveComparacao(excecao.chaveDestino)
    if (destino === atual) break
    atual = destino
  }
  return atual
}
