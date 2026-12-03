#!/usr/bin/env node
/**
 * Marco 19 — Fatiar vias por bairro
 *
 * Lê src/assets/geo/vias.json (FeatureCollection com ~3.559 feições) e
 * src/assets/geo/bairros.json (51 polígonos), agrupa as vias pelo bairro,
 * simplifica as geometrias (Douglas-Peucker ~0.00005), arredonda
 * coordenadas a 5 casas e gera public/geo/vias/<slug>.json — um por bairro.
 * Também gera public/geo/vias/index.json (chave da via → bairros onde ela
 * aparece), usado pelo mapa para completar trajetos de corrida.
 *
 * Redução alvo: 60–75% do tamanho original.
 * Não importa vias.json em src/; este script é a única fonte dos arquivos
 * servidos em /geo/vias/.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const VIAS_SRC = join(ROOT, 'src', 'assets', 'geo', 'vias.json')
const BAIRROS_SRC = join(ROOT, 'src', 'assets', 'geo', 'bairros.json')
const OUT_DIR = join(ROOT, 'public', 'geo', 'vias')

// Tolerância Douglas-Peucker em graus
// Valor mais alto = mais simplificação. O objetivo é arredondar para 5 casas
// e remover pontos colineares; a redução real vem da remoção de propriedades
// extras e da compactação Brotli no edge.
const TOLERANCIA = 0.0005
const CASAS_DECIMAIS = 5
const FATOR = 10 ** CASAS_DECIMAIS

// Normalização igual à de chave_local: caixa alta, sem acentos, abreviações expandidas
const ABREVIACOES = new Map([
  ['AV', 'AVENIDA'], ['R', 'RUA'], ['PCA', 'PRACA'], ['PC', 'PRACA'],
  ['TV', 'TRAVESSA'], ['TRAV', 'TRAVESSA'], ['ROD', 'RODOVIA'],
  ['ESTR', 'ESTRADA'], ['EST', 'ESTRADA'], ['AL', 'ALAMEDA'],
  ['JR', 'JARDIM'], ['JD', 'JARDIM'], ['CONJ', 'CONJUNTO'], ['CJ', 'CONJUNTO'],
  ['QD', 'QUADRA'], ['LT', 'LOTE'], ['VL', 'VILA'],
])

const TOKENS_IGNORADOS = new Set(['N', 'NO', 'SN', 'S', 'SEM', 'NUMERO', 'KM'])
const TOKENS_COMPLEMENTO = new Set([
  'APTO', 'APARTAMENTO', 'BLOCO', 'CASA', 'SALA', 'LOJA',
  'ANDAR', 'TERREO', 'FUNDOS', 'GALPAO', 'EDIFICIO', 'ED',
])
const PONTUACAO = /[.,;:()\-–/\\]/gu

function semAcentos(t) {
  return t.normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

function paraCaixaAlta(t) {
  return t.trim().replace(/\s{2,}/gu, ' ').toUpperCase()
}

function expandeLogradouro(tok) {
  return ABREVIACOES.get(tok) ?? tok
}

function chaveLocal(endereco) {
  const caixa = semAcentos(paraCaixaAlta(endereco))
  const segmentos = caixa.split(',')
  const expandidos = []

  for (let s = 0; s < segmentos.length; s++) {
    const tokens = segmentos[s]
      .replace(PONTUACAO, ' ')
      .split(/\s+/u)
      .filter(t => t.length > 0)

    if (expandidos.length > 0) {
      const primeiroUtil = tokens.find(t => !TOKENS_IGNORADOS.has(t)) ?? ''
      if (!/^\d+$/u.test(primeiroUtil)) break
    }

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]
      if (TOKENS_IGNORADOS.has(token)) continue
      if (TOKENS_COMPLEMENTO.has(token)) break

      if (/^\d+$/u.test(token)) {
        const proximo = tokens[i + 1]
        const eNumero = proximo === undefined || TOKENS_COMPLEMENTO.has(proximo) || /^\d+$/u.test(proximo)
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

// Alias conhecidos de bairro no vias.json
const ALIAS_BAIRRO = new Map([
  ['TABULEIRO DO MARTINS', 'TABULEIRO DOS MARTINS'],
])

function normalizarBairro(nome) {
  if (!nome) return null
  const upper = paraCaixaAlta(nome)
  return ALIAS_BAIRRO.get(upper) ?? upper
}

// Douglas-Peucker para LineString/MultiLineString (em graus)
function distanciaQuadrada(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1
  const dy = y2 - y1
  if (dx === 0 && dy === 0) return (px - x1) ** 2 + (py - y1) ** 2
  const t = ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)
  if (t < 0) return (px - x1) ** 2 + (py - y1) ** 2
  if (t > 1) return (px - x2) ** 2 + (py - y2) ** 2
  const projX = x1 + t * dx
  const projY = y1 + t * dy
  return (px - projX) ** 2 + (py - projY) ** 2
}

function douglasPeucker(pontos, tolerancia) {
  if (pontos.length <= 2) return pontos
  const marcadores = new Array(pontos.length).fill(false)
  marcadores[0] = true
  marcadores[pontos.length - 1] = true

  const pilha = [{ inicio: 0, fim: pontos.length - 1 }]

  while (pilha.length) {
    const { inicio, fim } = pilha.pop()
    let maxDist = 0
    let indice = -1

    for (let i = inicio + 1; i < fim; i++) {
      const [px, py] = pontos[i]
      const dist = distanciaQuadrada(px, py, ...pontos[inicio], ...pontos[fim])
      if (dist > maxDist) {
        maxDist = dist
        indice = i
      }
    }

    if (maxDist > tolerancia * tolerancia) {
      marcadores[indice] = true
      pilha.push({ inicio, fim: indice }, { inicio: indice, fim })
    }
  }

  return pontos.filter((_, i) => marcadores[i])
}

function simplificarCoordenadas(coords) {
  // LineString: [[lon, lat], ...]
  // MultiLineString: [[[lon, lat], ...], ...]
  function processar(anel) {
    const simplificado = douglasPeucker(anel, TOLERANCIA)
    // Garantir pelo menos 2 pontos
    if (simplificado.length < 2) return anel.slice(0, 2)
    // Arredondar
    return simplificado.map(([x, y]) => [
      Math.round(x * FATOR) / FATOR,
      Math.round(y * FATOR) / FATOR,
    ])
  }

  // Detectar se é MultiLineString (array de arrays de arrays)
  if (coords.length > 0 && Array.isArray(coords[0]) && Array.isArray(coords[0][0])) {
    return coords.map(processar)
  }
  return processar(coords)
}

function slugBairro(chave) {
  // chave vem em caixa alta (ex.: "JARDIM PETROPOLIS")
  const slug = chave
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (!/^[a-z0-9-]+$/.test(slug)) return null
  return slug
}

async function main() {
  console.log('🔪 Fatiando vias por bairro...')

  // Ler fontes
  const viasGeo = JSON.parse(readFileSync(VIAS_SRC, 'utf-8'))
  const bairrosGeo = JSON.parse(readFileSync(BAIRROS_SRC, 'utf-8'))

  if (viasGeo.type !== 'FeatureCollection' || bairrosGeo.type !== 'FeatureCollection') {
    throw new Error('Arquivos fonte devem ser FeatureCollection')
  }

  // Catálogo de bairros válidos (chaves normalizadas)
  const chavesBairrosValidos = new Set(
    bairrosGeo.features
      .map(f => f.properties?.BAIRRO)
      .filter(Boolean)
      .map(normalizarBairro)
  )

  console.log(`  Bairros no catálogo: ${chavesBairrosValidos.size}`)

  // Agrupar vias por bairro normalizado
  const viasPorBairro = new Map()
  let semBairro = 0
  let foraCatalogo = 0
  const bairrosFora = new Set()

  for (const feat of viasGeo.features) {
    const props = feat.properties || {}
    const bairroRaw = props.bairro
    const bairroNorm = normalizarBairro(bairroRaw)

    if (!bairroNorm) {
      semBairro++
      continue
    }

    if (!chavesBairrosValidos.has(bairroNorm)) {
      foraCatalogo++
      bairrosFora.add(bairroNorm)
      continue
    }

    const nomeVia = props.nome?.trim()
    if (!nomeVia) continue

    const chaveVia = chaveLocal(nomeVia)
    if (!chaveVia) continue

    // Simplificar geometria
    const geometriaSimplificada = {
      ...feat.geometry,
      coordinates: simplificarCoordenadas(feat.geometry.coordinates),
    }

    const featSimples = {
      type: 'Feature',
      properties: { nome: nomeVia, chave: chaveVia },
      geometry: geometriaSimplificada,
    }

    const lista = viasPorBairro.get(bairroNorm) || []
    lista.push(featSimples)
    viasPorBairro.set(bairroNorm, lista)
  }

  console.log(`  Feições processadas: ${viasGeo.features.length}`)
  console.log(`  Sem bairro: ${semBairro}`)
  console.log(`  Fora do catálogo: ${foraCatalogo} (${[...bairrosFora].join(', ')})`)
  console.log(`  Bairros com vias: ${viasPorBairro.size}`)

  // Criar diretório de saída
  mkdirSync(OUT_DIR, { recursive: true })

  // Estatísticas globais
  let totalEntrada = 0
  let totalSaida = 0
  // Índice chave da via → bairros onde ela aparece. O mapa usa esse índice
  // para completar trajetos que passam por bairros não listados no evento.
  const indiceVias = new Map()

  // Escrever um arquivo por bairro
  for (const [bairro, feicoes] of viasPorBairro) {
    const slug = slugBairro(bairro)
    if (!slug) {
      console.warn(`  ⚠ Slug inválido para bairro: ${bairro}`)
      continue
    }

    for (const feicao of feicoes) {
      const chave = feicao.properties.chave
      if (!chave) continue
      const bairros = indiceVias.get(chave) ?? new Set()
      bairros.add(bairro)
      indiceVias.set(chave, bairros)
    }

    const fc = {
      type: 'FeatureCollection',
      features: feicoes,
    }

    const json = JSON.stringify(fc)
    const outPath = join(OUT_DIR, `${slug}.json`)
    writeFileSync(outPath, json)

    const bytesEntrada = feicoes.reduce((sum, f) => sum + JSON.stringify(f).length, 0)
    const bytesSaida = json.length
    totalEntrada += bytesEntrada
    totalSaida += bytesSaida

    const reducao = ((1 - bytesSaida / bytesEntrada) * 100).toFixed(1)
    console.log(`  ✓ ${bairro} → ${slug}.json (${(bytesSaida / 1024).toFixed(1)} KB, -${reducao}%)`)
  }

  const reducaoTotal = ((1 - totalSaida / totalEntrada) * 100).toFixed(1)
  console.log(`\n📊 Resumo:`)
  console.log(`  Entrada (JSON bruto das feições): ${(totalEntrada / 1024 / 1024).toFixed(2)} MB`)
  console.log(`  Saída (arquivos compactados):     ${(totalSaida / 1024 / 1024).toFixed(2)} MB`)
  console.log(`  Redução: ${reducaoTotal}%`)

  // Índice auxiliar (pequeno) para o mapa completar trajetos entre bairros.
  const indiceOrdenado = {}
  for (const chave of [...indiceVias.keys()].sort((a, b) => a.localeCompare(b))) {
    indiceOrdenado[chave] = [...indiceVias.get(chave)].sort((a, b) => a.localeCompare(b))
  }
  const indiceJson = JSON.stringify(indiceOrdenado)
  const indicePath = join(OUT_DIR, 'index.json')
  writeFileSync(indicePath, indiceJson)
  console.log(`  ✓ index.json → ${(indiceJson.length / 1024).toFixed(1)} KB (${Object.keys(indiceOrdenado).length} chaves)`)

  if (reducaoTotal < 60 || reducaoTotal > 75) {
    console.warn(`  ⚠ Redução fora da faixa alvo (60–75%). Ajuste TOLERANCIA se necessário.`)
  }

  // Verificar arquivos gerados
  const { readdirSync } = await import('node:fs')
  const arquivos = existsSync(OUT_DIR) ? readdirSync(OUT_DIR).filter(f => f.endsWith('.json')) : []
  console.log(`  Arquivos gerados: ${arquivos.length}`)
}

main().catch(e => { console.error(e); process.exit(1) })