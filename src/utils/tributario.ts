import type { TipoTaxa } from '@/types/dashboard'

/** Ordem canônica de exibição dos tipos de taxa. */
export const TIPOS_TAXA: readonly TipoTaxa[] = ['SOLO', 'ISS', 'PUBLICIDADE'] as const

/** Rótulos usados nas barras, chips e composição. */
export const ROTULOS_TIPO_TAXA: Readonly<Record<TipoTaxa, string>> = {
  SOLO: 'Taxa de Uso do Solo',
  ISS: 'ISS / Ingresso',
  PUBLICIDADE: 'Publicidade',
}

/** Rótulos curtos para chips e resumos. */
export const ROTULOS_TIPO_TAXA_CURTO: Readonly<Record<TipoTaxa, string>> = {
  SOLO: 'Solo',
  ISS: 'ISS',
  PUBLICIDADE: 'Publicidade',
}

export function rotuloTipoTaxa(tipo: TipoTaxa): string {
  return ROTULOS_TIPO_TAXA[tipo]
}

export function rotuloTipoTaxaCurto(tipo: TipoTaxa): string {
  return ROTULOS_TIPO_TAXA_CURTO[tipo]
}
