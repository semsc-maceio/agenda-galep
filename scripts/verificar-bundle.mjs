#!/usr/bin/env node
/**
 * Marco 7 (desempenho): guarda de orçamento do bundle. Falha (exit 1) quando
 * os chunks JavaScript de entrada excedem os limites abaixo — medidos em
 * bytes gzip pós-build. Executado no CI após `npm run build`.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const ASSETS = join(process.cwd(), 'dist', 'assets')

/** Limite por prefixo de chunk: [prefixo, limite bytes gzip]. */
const ORCAMENTO = [
  ['index-', 120 * 1024], // entrada (vue + router + pinia + supabase-js)
  ['DashboardView-', 60 * 1024], // tela do mapa (leaflet + dashboard)
  ['AdminView-', 45 * 1024], // área administrativa (catálogos)
]

const falhas = []
const arquivos = readdirSync(ASSETS).filter((f) => f.endsWith('.js'))
const relatorio = []

for (const [prefixo, limite] of ORCAMENTO) {
  const arquivo = arquivos.find((f) => f.startsWith(prefixo))
  if (arquivo === undefined) {
    falhas.push(`chunk "${prefixo}*" não encontrado em dist/assets`)
    continue
  }
  const gzip = gzipSync(readFileSync(join(ASSETS, arquivo))).length
  relatorio.push(`${arquivo}: ${(gzip / 1024).toFixed(1)} KB gzip (limite ${(limite / 1024).toFixed(0)} KB)`)
  if (gzip > limite) {
    falhas.push(`${arquivo} excedeu o orçamento em ${((gzip - limite) / 1024).toFixed(1)} KB`)
  }
}

for (const linha of relatorio) console.log(`  ${linha}`)
if (falhas.length > 0) {
  console.error('\nOrçamento de bundle violado:\n  - ' + falhas.join('\n  - '))
  process.exit(1)
}
console.log('\nOrçamento de bundle respeitado.')
