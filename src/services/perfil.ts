import { supabase } from './supabase'
import type { DadosPessoais } from '@/types/admin'
import { normalizarCpf } from '@/utils/documentos'

/**
 * Dados pessoais do usuário logado. A leitura usa a policy de `perfis` (cada
 * usuário enxerga o próprio registro) e a gravação passa pela RPC
 * `atualizar_meu_perfil`, que altera apenas nome completo e CPF.
 */

export async function carregarMeuPerfil(usuarioId: string): Promise<DadosPessoais> {
  if (usuarioId.length === 0) throw new Error('Sessão inválida. Entre novamente.')
  const { data, error } = await supabase
    .from('perfis')
    .select('nome_completo, cpf, identificador_doc')
    .eq('id', usuarioId)
    .maybeSingle()
  if (error !== null) throw new Error('Falha ao carregar os dados do perfil.')
  const linha = data as {
    nome_completo: string
    cpf: string
    identificador_doc: string
  } | null
  return {
    nomeCompleto: linha?.nome_completo ?? '',
    cpf: linha?.cpf ?? '',
    identificadorDoc: linha?.identificador_doc ?? '',
  }
}

function traduzirErroPerfil(mensagem: string): string {
  if (mensagem.includes('PERFIL_SOMENTE_LEITURA')) {
    return 'Perfil de leitura não pode alterar os dados pessoais.'
  }
  if (/CPF/iu.test(mensagem)) return 'Informe um CPF com 11 dígitos.'
  if (/nome completo/iu.test(mensagem)) return 'Informe seu nome completo.'
  if (/autenticado|sess[aã]o/iu.test(mensagem)) return 'Sessão expirada. Entre novamente.'
  return 'Não foi possível salvar os dados do perfil.'
}

export async function salvarMeuPerfil(
  dados: Pick<DadosPessoais, 'nomeCompleto' | 'cpf'>,
): Promise<void> {
  const nomeCompleto = dados.nomeCompleto.trim().replace(/\s+/gu, ' ')
  const cpf = normalizarCpf(dados.cpf)
  if (nomeCompleto.length === 0) throw new Error('Informe seu nome completo.')
  if (cpf.length !== 11) throw new Error('Informe um CPF com 11 dígitos.')
  const { error } = await supabase.rpc('atualizar_meu_perfil', {
    p_nome_completo: nomeCompleto,
    p_cpf: cpf,
  })
  if (error !== null) throw new Error(traduzirErroPerfil(error.message))
}
