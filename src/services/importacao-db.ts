import { supabase } from './supabase'
import type { Bairro, Natureza } from '@/types/catalogo'
import type { RegistroEvento } from './importacao'
import { chaveComparacao } from '@/utils/normalizacao'

/**
 * Consultas e gravação para a Feature 0 (importação). Nenhum id de linha é
 * gerado aqui: o banco (triggers da migração 0001) valida, normaliza e deriva
 * os campos — uma linha que o banco recusa volta como rejeitada com o motivo.
 */

export async function carregarNaturezas(): Promise<Natureza[]> {
  const { data, error } = await supabase
    .from('naturezas')
    .select('id, nome, situacao')
    .order('nome')
  if (error !== null) throw new Error(`Falha ao carregar naturezas: ${error.message}`)
  return (data ?? []) as Natureza[]
}

export async function carregarBairros(): Promise<Bairro[]> {
  const { data, error } = await supabase
    .from('bairros')
    .select('id, nome, chave, apelidos, poligono_vinculado')
    .order('nome')
  if (error !== null) throw new Error(`Falha ao carregar bairros: ${error.message}`)
  return (data ?? []).map((b) => {
    const bairro = b as { id: string; nome: string; chave: string; apelidos: string[]; poligono_vinculado: boolean }
    return {
      id: bairro.id,
      nome: bairro.nome,
      chave: bairro.chave,
      apelidos: bairro.apelidos,
      poligonoVinculado: bairro.poligono_vinculado,
    }
  })
}

export async function criarNatureza(nome: string): Promise<Natureza> {
  const normalizado = nome.trim().toUpperCase()
  const { data, error } = await supabase
    .from('naturezas')
    .insert({ nome: normalizado, chave: chaveComparacao(normalizado) })
    .select('id, nome, situacao')
    .single()
  if (error !== null) throw new Error(traduzirErroNatureza(nome, error.message))
  return data as Natureza
}

/** Mensagens de cadastro de natureza em pt-BR (RLS e nome repetido). */
function traduzirErroNatureza(nome: string, mensagem: string): string {
  if (mensagem.includes('row-level security')) {
    return 'Apenas administradores podem cadastrar naturezas.'
  }
  if (mensagem.includes('naturezas_nome_key') || mensagem.includes('naturezas_chave_key')) {
    return `Já existe a natureza "${nome.trim().toUpperCase()}".`
  }
  return `Falha ao criar natureza "${nome}": ${mensagem}`
}

/** Cadastra o valor desconhecido como apelido do bairro escolhido (RF-0.4). */
export async function adicionarApelidoBairro(bairroId: string, apelido: string): Promise<void> {
  const { data, error } = await supabase
    .from('bairros')
    .select('apelidos')
    .eq('id', bairroId)
    .single()
  if (error !== null) throw new Error(`Falha ao ler bairro: ${error.message}`)
  const apelidos: string[] = [...(((data as { apelidos: string[] } | null)?.apelidos) ?? []), apelido.trim().toUpperCase()]
  const { error: erroUpdate } = await supabase
    .from('bairros')
    .update({ apelidos })
    .eq('id', bairroId)
  if (erroUpdate !== null) throw new Error(`Falha ao salvar apelido: ${erroUpdate.message}`)
}

/** Nº de processo já cadastrados, para a regra "processo único" (RF-0.3/0.6). */
export async function processosExistentes(): Promise<Set<string>> {
  const existentes = new Set<string>()
  const LOTE = 1000
  let de = 0
  while (true) {
    const { data, error } = await supabase
      .from('eventos')
      .select('numero_processo')
      .range(de, de + LOTE - 1)
    if (error !== null) throw new Error(`Falha ao consultar processos: ${error.message}`)
    const linhas = (data ?? []) as { numero_processo: string }[]
    if (linhas.length === 0) break
    for (const linha of linhas) existentes.add(linha.numero_processo)
    if (linhas.length < LOTE) break
    de += LOTE
  }
  return existentes
}

/**
 * Grava em lotes (RF-0.5). Cada lote é um único INSERT (transacional no
 * PostgREST); se o lote falhar, cai para linha a linha para não perder as
 * boas — linhas com erro nunca interrompem as demais.
 */
export async function gravarEmLotes(
  registros: readonly RegistroEvento[],
  tamanhoLote = 500,
  aoProgredir?: (gravadas: number, total: number) => void,
): Promise<readonly { linhaIndice: number; motivo: string }[]> {
  const rejeitadas: { linhaIndice: number; motivo: string }[] = []
  for (let inicio = 0; inicio < registros.length; inicio += tamanhoLote) {
    const lote = registros.slice(inicio, inicio + tamanhoLote)
    const { error } = await supabase.from('eventos').insert(lote)
    if (error === null) {
      aoProgredir?.(Math.min(inicio + tamanhoLote, registros.length), registros.length)
      continue
    }
    // Lote rejeitado: tenta linha a linha para isolar os problemas.
    for (let i = 0; i < lote.length; i += 1) {
      const registro = lote[i]
      if (registro === undefined) continue
      const { error: erroLinha } = await supabase.from('eventos').insert(registro)
      if (erroLinha !== null) {
        rejeitadas.push({ linhaIndice: inicio + i, motivo: erroLinha.message })
      }
      aoProgredir?.(inicio + i + 1, registros.length)
    }
  }
  return rejeitadas
}

export async function registrarImportacao(dados: {
  nomeArquivo: string
  linhasLidas: number
  linhasImportadas: number
  linhasRejeitadas: number
}): Promise<void> {
  const { error } = await supabase.from('importacoes').insert({
    nome_arquivo: dados.nomeArquivo,
    linhas_lidas: dados.linhasLidas,
    linhas_importadas: dados.linhasImportadas,
    linhas_rejeitadas: dados.linhasRejeitadas,
  })
  if (error !== null) throw new Error(`Falha ao registrar a importação: ${error.message}`)
}
