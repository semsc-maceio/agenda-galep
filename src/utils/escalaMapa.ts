/**
 * Escala do mapa coroplético (RF-3.2) na leitura escolhida: **relativa ao
 * bairro com mais eventos no filtro atual** — a cor de cada bairro compara a
 * sua contagem com as dos demais visíveis, em vez de cortes fixos. A rampa
 * vai do verde ao vermelho (RdYlGn revertida, ColorBrewer) e cada faixa
 * interpola linearmente pelo verde → amarelo → laranja → vermelho, de ponta
 * a ponta. A escala é recalculada a cada filtro; a legenda exibe o máximo
 * do recorte. Sem eventos (máximo 0), tudo cai na faixa mais clara.
 */

export interface FaixaEscala {
  /** Rótulo exibido na legenda (ex.: "4–6" ou "12+"). */
  readonly rotulo: string
  /** Limite inferior (inclusive). */
  readonly min: number
  /** Limite superior (exclusive); Infinity na última faixa. */
  readonly max: number
  readonly cor: string
}

export const RAMPA_CORES: readonly string[] = [
  '#addd8e', // verde claro
  '#78c679', // verde médio
  '#31a354', // verde
  '#fee08b', // amarelo
  '#fdae61', // laranja claro
  '#f46d43', // laranja
  '#d73027', // vermelho
  '#a50026', // vermelho escuro
]

type Rgb = readonly [number, number, number]

function hexParaRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const RGB_RAMPA: readonly Rgb[] = RAMPA_CORES.map(hexParaRgb)

/** Cor interpolada na rampa para `t` em [0, 1] (0 = verde claro, 1 = vermelho escuro). */
function corNaRampa(t: number): string {
  const limitado = Math.min(1, Math.max(0, t))
  const pos = limitado * (RGB_RAMPA.length - 1)
  const i = Math.floor(pos)
  const fracao = pos - i
  const a = RGB_RAMPA[i] ?? RGB_RAMPA[0]
  const b = RGB_RAMPA[Math.min(i + 1, RGB_RAMPA.length - 1)] ?? RGB_RAMPA[RGB_RAMPA.length - 1]
  if (a === undefined || b === undefined) return '#addd8e'
  const canal = (x: number, y: number): number => Math.round(x + (y - x) * fracao)
  const n = (canal(a[0], b[0]) << 16) | (canal(a[1], b[1]) << 8) | canal(a[2], b[2])
  return `#${n.toString(16).padStart(6, '0')}`
}

/** Menor número "redondo" (1, 2 ou 5 × 10^k) maior ou igual a x; x <= 1 → 1. */
function passoBonito(x: number): number {
  if (!Number.isFinite(x) || x <= 1) return 1
  const base = 10 ** Math.floor(Math.log10(x))
  for (const m of [1, 2, 5, 10]) {
    if (m * base >= x) return m * base
  }
  return 10 * base
}

/**
 * Faixas de largura uniforme e limites inteiros "redondos" cobrindo
 * [0, máximo]. A última faixa vai até o infinito (rótulo "N+"), garantindo
 * que o próprio máximo seja pintado com a cor mais quente. Há no máximo 8
 * faixas; com máximo 0 devolve uma única faixa neutra.
 */
export function faixasRelativas(maximo: number): FaixaEscala[] {
  const max = Number.isFinite(maximo) && maximo > 0 ? Math.floor(maximo) : 0
  if (max === 0) {
    return [{ rotulo: '0', min: 0, max: Number.POSITIVE_INFINITY, cor: RAMPA_CORES[0] ?? '#addd8e' }]
  }
  const passo = passoBonito(max / RAMPA_CORES.length)
  const quantidade = Math.max(1, Math.ceil(max / passo))
  return Array.from({ length: quantidade }, (_, i) => {
    const min = i * passo
    const ultima = i === quantidade - 1
    const superior = (i + 1) * passo
    const rotulo = ultima ? `${min}+` : superior - min === 1 ? `${min}` : `${min}–${superior}`
    return {
      rotulo,
      min,
      max: ultima ? Number.POSITIVE_INFINITY : superior,
      cor: corNaRampa(quantidade === 1 ? 0 : i / (quantidade - 1)),
    }
  })
}

/**
 * Faixas para o mapa tributário (arrecadação em R$), com passos "redondos" e
 * rótulos monetários compactos. Mesma rampa de cores do mapa operacional.
 */
export function faixasRelativasMoeda(maximo: number): FaixaEscala[] {
  const max = Number.isFinite(maximo) && maximo > 0 ? maximo : 0
  if (max === 0) {
    return [{ rotulo: 'R$ 0', min: 0, max: Number.POSITIVE_INFINITY, cor: RAMPA_CORES[0] ?? '#addd8e' }]
  }
  const passo = passoBonito(max / RAMPA_CORES.length)
  const quantidade = Math.max(1, Math.ceil(max / passo))
  return Array.from({ length: quantidade }, (_, i) => {
    const min = i * passo
    const ultima = i === quantidade - 1
    const superior = (i + 1) * passo
    const rotulo = ultima
      ? `${rotuloMoedaCompacta(min)}+`
      : superior - min === 1
        ? rotuloMoedaCompacta(min)
        : `${rotuloMoedaCompacta(min)}–${rotuloMoedaCompacta(superior)}`
    return {
      rotulo,
      min,
      max: ultima ? Number.POSITIVE_INFINITY : superior,
      cor: corNaRampa(quantidade === 1 ? 0 : i / (quantidade - 1)),
    }
  })
}

function rotuloMoedaCompacta(valor: number): string {
  if (valor >= 1_000_000) {
    return `R$ ${(valor / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  }
  if (valor >= 1000) {
    return `R$ ${(valor / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
  }
  return `R$ ${valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`
}

/** Índice da faixa (0 … faixas.length - 1) para a contagem; NaN e negativos caem na faixa 0. */
export function indiceFaixa(total: number, faixas: readonly FaixaEscala[]): number {
  const ultima = faixas.length - 1
  if (faixas.length === 0) return 0
  if (Number.isNaN(total) || total <= 0) return 0
  for (let i = 0; i < faixas.length; i += 1) {
    const faixa = faixas[i]
    if (faixa !== undefined && total >= faixa.min && total < faixa.max) return i
  }
  return ultima
}

/** Cor da faixa para a contagem; usada no preenchimento do polígono. */
export function corDaContagem(total: number, faixas: readonly FaixaEscala[]): string {
  return faixas[indiceFaixa(total, faixas)]?.cor ?? '#addd8e'
}
