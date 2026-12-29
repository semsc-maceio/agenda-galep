import { supabase } from './supabase'

/**
 * Autoria e auditoria de acesso (LGPD, Art. 46).
 *
 * A leitura dos e-mails passa pela RPC `autoria_evento` (security definer),
 * que resolve apenas os autores do evento — a tabela `perfis` continua com
 * RLS restrito. O registro de leitura é best-effort: falhar não bloqueia a
 * abertura do detalhe.
 */

export interface AutoriaEvento {
  readonly criadoPorEmail: string | null
  readonly criadoEm: string
  readonly atualizadoPorEmail: string | null
  readonly atualizadoEm: string
}

interface LinhaAutoriaRpc {
  readonly criado_por_email: string | null
  readonly criado_em: string
  readonly atualizado_por_email: string | null
  readonly atualizado_em: string
}

/** Autores do evento (criação e última edição), ou null quando não houver. */
export async function carregarAutoria(eventoId: string): Promise<AutoriaEvento | null> {
  const { data, error } = await supabase.rpc('autoria_evento', { p_evento: eventoId })
  if (error !== null) throw new Error('Falha ao carregar a autoria do evento.')
  const linha = ((data ?? []) as LinhaAutoriaRpc[])[0]
  if (linha === undefined) return null
  return {
    criadoPorEmail: linha.criado_por_email,
    criadoEm: linha.criado_em,
    atualizadoPorEmail: linha.atualizado_por_email,
    atualizadoEm: linha.atualizado_em,
  }
}

/** Registra a leitura do detalhe sem travar a UI (fire-and-forget). */
export function registrarAcessoEvento(
  eventoId: string,
  usuarioId: string,
  acao = 'VISUALIZAR_DETALHE',
): void {
  if (usuarioId.length === 0) return
  void supabase
    .from('auditoria_acesso')
    .insert({ evento_id: eventoId, usuario_id: usuarioId, acao })
    .then(
      () => undefined,
      () => undefined,
    )
}

export type FormatoExportacao = 'XLSX' | 'PDF' | 'RESUMO'

/** Auditoria da exportação de documentos do processo (alvará/declaração). */
export function registrarExportacaoDocumento(
  eventoId: string,
  usuarioId: string,
  documento: 'ALVARA' | 'DECLARACAO',
): void {
  if (usuarioId.length === 0) return
  void supabase
    .from('auditoria_acesso')
    .insert({
      evento_id: eventoId,
      usuario_id: usuarioId,
      acao: `EXPORTAR_DOCUMENTO_${documento}`,
    })
    .then(
      () => undefined,
      () => undefined,
    )
}

/**
 * Auditoria da exportação institucional (LGPD, Art. 46): o arquivo leva o
 * nome do responsável para fora da SEMSC, então cada evento incluído recebe
 * uma linha com o formato gerado. Best-effort — falhar não cancela o download.
 */
export function registrarExportacaoAgenda(
  eventoIds: readonly string[],
  usuarioId: string,
  formato: FormatoExportacao,
): void {
  if (usuarioId.length === 0 || eventoIds.length === 0) return
  const acao = `EXPORTAR_AGENDA_${formato}`
  void supabase
    .from('auditoria_acesso')
    .insert(eventoIds.map((eventoId) => ({ evento_id: eventoId, usuario_id: usuarioId, acao })))
    .then(
      () => undefined,
      () => undefined,
    )
}
