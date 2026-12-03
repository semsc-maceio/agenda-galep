/**
 * Cores semânticas do mapa compartilhadas entre a camada Leaflet e a legenda.
 * Manter em um módulo neutro evita que a legenda importe o composable (e o
 * Leaflet) só para conhecer a cor da via interditada.
 */

/** Vermelho de bloqueio para o traçado padrão da via interditada. */
export const COR_VIA_INTERDITADA = '#DC2626'

/** Tom mais escuro para hover/destaque ativo da via interditada. */
export const COR_VIA_INTERDITADA_ATIVA = '#991B1B'
