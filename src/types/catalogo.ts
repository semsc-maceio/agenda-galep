/** Bairros (seção 6.2): nome canônico em caixa alta, chave sem acentos e apelidos. */
export interface Bairro {
  readonly id: string
  readonly nome: string
  /** Nome em caixa alta, sem acentos — base da comparação com o mapa e a planilha. */
  readonly chave: string
  readonly apelidos: readonly string[]
  /** true quando existe polígono no GeoJSON. */
  readonly poligonoVinculado: boolean
}

/** Naturezas do evento: catálogo controlado. */
export interface Natureza {
  readonly id: string
  readonly nome: string
  readonly situacao: 'ATIVA' | 'INATIVA'
}

/** Tipos de espaço: palavras-chave que identificam o início do endereço (seção 6.3). */
export interface TipoEspaco {
  readonly id: string
  readonly nome: string
  /** Palavras-chave e abreviações (ex.: RUA, R., AVENIDA, AV., PÇA), já em caixa alta. */
  readonly palavrasChave: readonly string[]
}

/** Grafias de endereço que a normalização não une; usadas como exceção (seção 6.2). */
export interface ExcecaoLocal {
  readonly id: string
  /** Chave normalizada que dispara a exceção. */
  readonly chaveOrigem: string
  /** Chave canônica do local a usar. */
  readonly chaveDestino: string
}

/** Registro de cada importação de CSV (RF-0.7). */
export interface RegistroImportacao {
  readonly id: string
  readonly nomeArquivo: string
  readonly importadoPor: string
  readonly importadoEm: string
  readonly linhasLidas: number
  readonly linhasImportadas: number
  readonly linhasRejeitadas: number
}

/** Mudança de status de um evento (RF-4.5). */
export interface HistoricoStatus {
  readonly id: string
  readonly eventoId: string
  readonly anterior: string
  readonly novo: string
  readonly por: string
  /** E-mail de quem decidiu (junção com perfis), para exibição. */
  readonly porEmail: string | null
  readonly em: string
  readonly observacao: string | null
}
