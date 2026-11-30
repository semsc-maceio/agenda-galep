/**
 * Camada base (basemap) do mapa do dashboard e sua contingência.
 *
 * O `tile.openstreetmap.org` é mantido por voluntários: best-effort, sem SLA
 * e sujeito a rate-limit — redes corporativas que saem pelo mesmo IP público
 * (NAT) recebem 429 com frequência. Quando a camada primária falha de forma
 * consistente, o mapa troca automaticamente para o CARTO Positron, que também
 * deriva do OpenStreetMap e é servido com cache/CDN.
 *
 * As duas URLs precisam estar liberadas em `img-src` no CSP de `vercel.json`;
 * localmente o Vite não envia esse header, por isso a falha só aparece em
 * produção.
 */

export interface CamadaBase {
  /** Identificador curto, útil em testes e diagnósticos. */
  readonly id: 'osm' | 'carto'
  /** Template de URL aceito pelo `L.tileLayer`. */
  readonly url: string
  /** Atribuição obrigatória exibida no canto do mapa. */
  readonly atribuicao: string
  readonly maxZoom: number
}

/** Camada primária: o host único exigido pela política de tiles do OSM. */
export const CAMADA_BASE_PRIMARIA: CamadaBase = {
  id: 'osm',
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  atribuicao: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  maxZoom: 19,
}

/** Contingência leve, com rótulos discretos (bom fundo para coroplético). */
export const CAMADA_BASE_FALLBACK: CamadaBase = {
  id: 'carto',
  url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
  atribuicao:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> ' +
    '&copy; <a href="https://carto.com/attributions">CARTO</a>',
  maxZoom: 20,
}

/**
 * Erros de tile necessários antes de considerar a camada primária
 * indisponível. Um ou outro tile perdido é normal e não deve trocar a base.
 */
export const LIMITE_ERROS_TILES = 6

/**
 * Decide se vale trocar para a camada de contingência: exige um mínimo de
 * erros **e** que eles predominem sobre os tiles que carregaram. Assim uma
 * sessão saudável (muitos tiles carregados, poucos erros) nunca troca, mas um
 * bloqueio/429 generalizado troca já nas primeiras telas.
 */
export function precisaFallback(erros: number, carregados: number): boolean {
  if (!Number.isFinite(erros) || !Number.isFinite(carregados)) return false
  return erros >= LIMITE_ERROS_TILES && erros > carregados * 2
}
