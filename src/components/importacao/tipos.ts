import type { CampoCsv } from '@/services/importacao'

export interface ImportacaoArquivoEmits {
  (e: 'carregar', arquivo: File): void
}

/** Opções do seletor de mapeamento de coluna (RF-0.2). */
export const CAMPOS_MAPEAMENTO: readonly { readonly valor: CampoCsv | 'IGNORAR'; readonly rotulo: string }[] = [
  { valor: 'NUMERO_PROCESSO', rotulo: 'Nº processo' },
  { valor: 'SOLICITACAO', rotulo: 'Solicitação' },
  { valor: 'NOME_EVENTO', rotulo: 'Nome do evento' },
  { valor: 'RESPONSAVEL', rotulo: 'Responsável' },
  { valor: 'ENDERECO', rotulo: 'Endereço' },
  { valor: 'BAIRRO', rotulo: 'Bairro' },
  { valor: 'MONTAGEM', rotulo: 'Montagem' },
  { valor: 'DATA', rotulo: 'Data' },
  { valor: 'HORARIO', rotulo: 'Horário' },
  { valor: 'DESMONTAGEM', rotulo: 'Desmontagem' },
  { valor: 'NATUREZA', rotulo: 'Natureza' },
  { valor: 'PUBLICO_ESTIMADO', rotulo: 'Público estimado' },
  { valor: 'STATUS', rotulo: 'Status' },
  { valor: 'OBSERVACOES', rotulo: 'Observações' },
  { valor: 'IGNORAR', rotulo: 'Ignorar coluna' },
]
