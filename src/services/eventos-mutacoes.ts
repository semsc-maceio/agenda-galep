import { supabase } from './supabase'
import type { StatusEvento } from '@/types/evento'
import type { CamposEvento, ConflitoPrevisto, LocalParecido } from '@/types/formulario'
import type { IntervaloAbsoluto } from '@/types/tempo'
import { instanteDeTimestamp, instanteParaTimestamp } from '@/utils/datas'
import { parsePublico } from '@/utils/validacao-evento'
import {
  extrairImpedimento,
} from '@/utils/impedimentos'

/**
 * Gravação de eventos (Marco 3): criar, editar e excluir logicamente. Os
 * campos derivados (ocorrências, ocupações, local, tipo de espaço, grande
 * porte, busca e normalização) são calculados pelos triggers da migração 0001
 * — o front envia apenas o que o usuário digita. Erros do banco chegam
 * traduzidos para o formulário.
 */

export interface LinhaGravacao {
  readonly numero_processo: string
  readonly solicitacao: string
  readonly nome_evento: string
  readonly responsavel: string
  readonly cpf_cnpj: string
  readonly endereco: string
  readonly estrutura: string
  readonly bairro_texto: string
  readonly datas_texto: string
  readonly horario_texto: string
  readonly montagem_texto: string
  readonly desmontagem_texto: string
  readonly natureza_id: string
  readonly publico_estimado: number | null
  readonly status: StatusEvento
  readonly observacoes: string
  readonly interdicao_via: boolean
}

/** Campos do formulário → colunas graváveis (sem derivados). */
export function linhaDeCampos(campos: CamposEvento): LinhaGravacao {
  return {
    numero_processo: campos.numeroProcesso.trim(),
    solicitacao: campos.solicitacao,
    nome_evento: campos.nomeEvento.trim(),
    responsavel: campos.responsavel.trim(),
    cpf_cnpj: campos.cpfCnpj.trim(),
    endereco: campos.endereco.trim(),
    estrutura: campos.estrutura.trim(),
    bairro_texto: campos.bairroTexto.trim(),
    datas_texto: campos.datasTexto.trim(),
    horario_texto: campos.horarioTexto.trim(),
    montagem_texto: campos.montagemTexto.trim(),
    desmontagem_texto: campos.desmontagemTexto.trim(),
    natureza_id: campos.naturezaId,
    publico_estimado: parsePublico(campos.publicoEstimado).valor,
    status: campos.status,
    observacoes: campos.observacoes.trim(),
    interdicao_via: campos.interdicaoVia,
  }
}

/** Cria o evento e devolve o id gerado pelo banco. */
export async function criarEvento(campos: CamposEvento): Promise<string> {
  const { data, error } = await supabase
    .from('eventos')
    .insert(linhaDeCampos(campos))
    .select('id')
    .single()
  if (error !== null) throw new Error(traduzirErroBanco(error.message))
  const id = (data as { id: string } | null)?.id
  if (id === undefined) throw new Error('O evento foi gravado, mas o banco não devolveu o identificador.')
  return id
}

/** Atualiza o evento; os triggers recalculam ocorrências e ocupações. */
export async function atualizarEvento(id: string, campos: CamposEvento): Promise<void> {
  const { error } = await supabase
    .from('eventos')
    .update(linhaDeCampos(campos))
    .eq('id', id)
  if (error !== null) throw new Error(traduzirErroBanco(error.message))
}

/**
 * Exclusão lógica (RF-1.4): marca quem excluiu e quando. O histórico e os
 * vínculos permanecem; nenhuma visão lista o evento a partir daí. A operação
 * passa pela RPC `excluir_evento` (SECURITY DEFINER, somente ADMIN/SUDO),
 * porque um UPDATE direto em `excluido_em` esbarra na policy de SELECT.
 */
export async function excluirEvento(id: string): Promise<void> {
  const { error } = await supabase.rpc('excluir_evento', { p_evento: id })
  if (error === null) return
  if (error.message.includes('PERFIL_SOMENTE_LEITURA')) {
    throw new Error('Perfil de leitura não pode excluir eventos.')
  }
  if (error.message.includes('APENAS_ADMIN_PODE_EXCLUIR')) {
    throw new Error('Somente administradores podem excluir eventos.')
  }
  if (error.message.includes('EVENTO_INEXISTENTE')) {
    throw new Error('Este evento não existe ou já foi excluído.')
  }
  throw new Error(traduzirErroBanco(error.message))
}

interface LinhaConflito {
  readonly evento_id: string
  readonly numero_processo: string
  readonly nome_evento: string
  readonly status: string
  readonly inicio: string
  readonly fim: string
}

interface LinhaLocalParecido extends LinhaConflito {
  readonly endereco: string
}

/** Intervalos do rascunho no formato de `tstzrange` aceito pelas RPCs. */
function montarPeriodos(intervalos: readonly IntervaloAbsoluto[]): readonly string[] {
  return intervalos.map(
    (i) => `[${instanteParaTimestamp(i.inicio)},${instanteParaTimestamp(i.fim)})`,
  )
}

/**
 * Verificação prévia (RPC `conflitos_previstos`): eventos ativos do mesmo
 * bairro cuja ocupação se sobrepõe aos intervalos do rascunho. `ignorarId`
 * exclui o próprio evento em edição.
 */
export async function verificarConflitos(
  bairro: string,
  intervalos: readonly IntervaloAbsoluto[],
  ignorarId: string | null,
  abortSignal?: AbortSignal,
): Promise<readonly ConflitoPrevisto[]> {
  if (bairro.trim().length === 0 || intervalos.length === 0) return []
  // biome-ignore lint/suspicious/noExplicitAny: supabase.rpc options type não expõe abortSignal mas fetch aceita
  const options = { abortSignal } as Record<string, unknown>
  const { data, error } = await supabase.rpc('conflitos_previstos', {
    p_bairro: bairro,
    p_periodos: montarPeriodos(intervalos),
    p_ignorar: ignorarId,
  }, options)
  if (error !== null) throw new Error(`Falha ao verificar conflitos: ${error.message}`)
  return ((data ?? []) as LinhaConflito[]).map((linha) => ({
    eventoId: linha.evento_id,
    numeroProcesso: linha.numero_processo,
    nomeEvento: linha.nome_evento,
    status: linha.status as StatusEvento,
    inicio: instanteDeTimestamp(linha.inicio),
    fim: instanteDeTimestamp(linha.fim),
  }))
}

/**
 * Grafias parecidas (RPC `locais_parecidos_previstos`): eventos no mesmo
 * período cujo Local a normalização não uniu (ex.: BURACO DA BRUXA × BAR
 * BURACO DA BRUXA). É um aviso para conferência, não um conflito exato.
 */
export async function verificarLocaisParecidos(
  endereco: string,
  intervalos: readonly IntervaloAbsoluto[],
  ignorarId: string | null,
  abortSignal?: AbortSignal,
): Promise<readonly LocalParecido[]> {
  if (endereco.trim().length === 0 || intervalos.length === 0) return []
  // biome-ignore lint/suspicious/noExplicitAny: supabase.rpc options type não expõe abortSignal mas fetch aceita
  const options = { abortSignal } as Record<string, unknown>
  const { data, error } = await supabase.rpc('locais_parecidos_previstos', {
    p_endereco: endereco,
    p_periodos: montarPeriodos(intervalos),
    p_ignorar: ignorarId,
  }, options)
  if (error !== null) throw new Error(`Falha ao verificar locais parecidos: ${error.message}`)
  return ((data ?? []) as LinhaLocalParecido[]).map((linha) => ({
    eventoId: linha.evento_id,
    numeroProcesso: linha.numero_processo,
    nomeEvento: linha.nome_evento,
    status: linha.status as StatusEvento,
    endereco: linha.endereco,
    inicio: instanteDeTimestamp(linha.inicio),
    fim: instanteDeTimestamp(linha.fim),
  }))
}

/** Impedimento que cobre o local/período do rascunho (prévia antes de salvar). */
export interface ImpedimentoPrevisto {
  readonly motivo: string
  /** timestamptz do banco (ISO), para formatação na UI. */
  readonly inicio: string
  readonly fim: string
}

interface LinhaImpedimentoRpc {
  readonly motivo: string
  readonly inicio: string
  readonly fim: string
}

/**
 * Prévia de impedimento (RPC `impedimentos_previstos`): o banco compara a
 * chave do local e os períodos digitados com os impedimentos ativos. A
 * gravação continua sendo bloqueada pelo trigger — aqui é só feedback.
 */
export async function verificarImpedimentos(
  endereco: string,
  intervalos: readonly IntervaloAbsoluto[],
  abortSignal?: AbortSignal,
): Promise<readonly ImpedimentoPrevisto[]> {
  if (endereco.trim().length === 0 || intervalos.length === 0) return []
  // biome-ignore lint/suspicious/noExplicitAny: supabase.rpc options type não expõe abortSignal mas fetch aceita
  const options = { abortSignal } as Record<string, unknown>
  const { data, error } = await supabase.rpc('impedimentos_previstos', {
    p_endereco: endereco,
    p_periodos: montarPeriodos(intervalos),
  }, options)
  if (error !== null) throw new Error('Falha ao verificar impedimentos.')
  return ((data ?? []) as LinhaImpedimentoRpc[]).map((linha) => ({
    motivo: linha.motivo,
    inicio: linha.inicio,
    fim: linha.fim,
  }))
}

/** Mensagens do banco (RAISE das funções e violações de restrição) em pt-BR. */
export function traduzirErroBanco(mensagem: string): string | never {
  const impedimento = extrairImpedimento(mensagem)
  if (impedimento !== null) throw impedimento
  if (mensagem.startsWith('AUTORIZACAO_BLOQUEADA|')) {
    const partes = mensagem.split('|')
    const processo = partes[1] ?? ''
    const nome = (partes[2] ?? '').split(':')[0]?.trim() ?? ''
    return (
      `Não é possível autorizar: ${processo} — ${nome} já está autorizado ` +
      'para este local no mesmo período.'
    )
  }
  if (mensagem.includes('eventos_numero_processo_key') || mensagem.includes('duplicate key value')) {
    return 'Já existe um evento cadastrado com este número de processo.'
  }
  if (mensagem.startsWith('DATA_AUSENTE')) return 'Informe ao menos uma data para o evento.'
  if (mensagem.startsWith('HORARIO_AUSENTE')) return 'Falta horário para uma das datas do evento.'
  if (mensagem.startsWith('DATA_INVALIDA')) return 'Há uma data inválida no campo Datas.'
  if (mensagem.startsWith('INTERVALO_INVALIDO')) {
    return 'A data final de um intervalo é anterior à inicial.'
  }
  if (mensagem.startsWith('INTERVALO_LONGO')) return 'Um intervalo de datas passa de 366 dias.'
  if (mensagem.startsWith('HORARIO_IGUAL')) return 'O término do horário não pode ser igual ao início.'
  if (mensagem.startsWith('HORARIO_DUPLICADO')) return 'Informe apenas um horário padrão.'
  if (mensagem.startsWith('HORARIO_INVALIDO')) return 'Horário inválido. Use o formato HH:MM ÀS HH:MM.'
  if (mensagem.startsWith('MONTAGEM_INVALIDA')) return 'Montagem inválida para as datas informadas.'
  if (mensagem.startsWith('DESMONTAGEM_INVALIDA')) {
    return 'Desmontagem inválida para as datas informadas.'
  }
  return `Não foi possível gravar o evento: ${mensagem}`
}
