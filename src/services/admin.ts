import { supabase } from './supabase'
import type {
  AbreviacaoLogradouro,
  DiretorAlvara,
  Impedimento,
  PerfilAdmin,
  PrefixoOutros,
} from '@/types/admin'
import type { PapelAtribuivel } from '@/types/usuario'
import type { Bairro, ExcecaoLocal, RegistroImportacao, TipoEspaco } from '@/types/catalogo'
import { chaveComparacao, chaveLocal, paraCaixaAlta } from '@/utils/normalizacao'
import { normalizarCpf, validarDiretoresAlvara } from '@/utils/documentos'
import {
  normalizarIdentificadorDoc,
  validarIdentificadorDoc,
} from '@/utils/identificador-doc'
import { normalizarListaAdmin, traduzirErroImpedimento } from '@/utils/impedimentos'
import { normalizarPapel } from '@/utils/papeis'

/**
 * Área administrativa (Marco 8): catálogos, impedimentos e usuários. A
 * escrita é feita direto nas tabelas — o RLS (policies `*_admin` da migração
 * 0001/0011) restringe tudo a papel ADMIN. Erros de permissão e duplicidade
 * chegam traduzidos para pt-BR.
 */

const COLUNAS_BAIRRO = 'id, nome, chave, apelidos, poligono_vinculado'

/** Mensagem de erro comum ao RLS e a chaves duplicadas. */
function traduzirErroAdmin(contexto: string, mensagem: string): string {
  const impedimento = traduzirErroImpedimento(mensagem)
  if (impedimento !== null) return impedimento
  if (mensagem.startsWith('IMPEDIMENTO_ENDERECO|')) {
    return 'Informe um endereço com logradouro e número válidos para o impedimento.'
  }
  if (mensagem.includes('APENAS_SUDO_PODE_ALTERAR_PAPEL')) {
    return 'Apenas o superusuário pode promover, rebaixar ou alterar papéis.'
  }
  if (mensagem.includes('PERFIL_SOMENTE_LEITURA')) {
    return 'Perfil de leitura não pode alterar dados.'
  }
  if (mensagem.includes('APENAS_ADMIN_PODE_LISTAR_USUARIOS')) {
    return 'Apenas administradores podem listar usuários.'
  }
  if (mensagem.includes('row-level security') || mensagem.includes('e_admin')) {
    return 'Apenas administradores podem gerenciar esta área.'
  }
  if (mensagem.includes('duplicate key') || mensagem.includes('_key')) {
    return `${contexto}: já existe um registro com estes dados.`
  }
  return `${contexto}: ${mensagem}`
}

// ---------------------------------------------------------------------------
// Bairros
// ---------------------------------------------------------------------------

export async function carregarBairrosAdmin(): Promise<Bairro[]> {
  const { data, error } = await supabase
    .from('bairros')
    .select(COLUNAS_BAIRRO)
    .order('nome')
  if (error !== null) throw new Error(`Falha ao carregar bairros: ${error.message}`)
  return ((data ?? []) as {
    id: string
    nome: string
    chave: string
    apelidos: string[]
    poligono_vinculado: boolean
  }[]).map((b) => ({
    id: b.id,
    nome: b.nome,
    chave: b.chave,
    apelidos: b.apelidos,
    poligonoVinculado: b.poligono_vinculado,
  }))
}

export async function criarBairro(nome: string, apelidos: readonly string[]): Promise<void> {
  const normalizado = paraCaixaAlta(nome)
  if (normalizado.length === 0) throw new Error('Informe o nome do bairro.')
  const lista = normalizarListaAdmin([...apelidos, normalizado]).filter((a) => a !== normalizado)
  const { error } = await supabase
    .from('bairros')
    .insert({ nome: normalizado, chave: chaveComparacao(normalizado), apelidos: lista })
  if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível criar o bairro', error.message))
}

export async function atualizarApelidosBairro(id: string, apelidos: readonly string[]): Promise<void> {
  const { error } = await supabase
    .from('bairros')
    .update({ apelidos: normalizarListaAdmin(apelidos) })
    .eq('id', id)
  if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível salvar os apelidos', error.message))
}

// ---------------------------------------------------------------------------
// Naturezas
// ---------------------------------------------------------------------------

export async function atualizarNatureza(
  id: string,
  campos: { readonly nome?: string; readonly situacao?: 'ATIVA' | 'INATIVA' },
): Promise<void> {
  const atualizacao: Record<string, string> = {}
  if (campos.nome !== undefined) {
    const normalizado = paraCaixaAlta(campos.nome)
    if (normalizado.length === 0) throw new Error('Informe o nome da natureza.')
    atualizacao['nome'] = normalizado
    atualizacao['chave'] = chaveComparacao(normalizado)
  }
  if (campos.situacao !== undefined) atualizacao['situacao'] = campos.situacao
  if (Object.keys(atualizacao).length === 0) return
  const { error } = await supabase.from('naturezas').update(atualizacao).eq('id', id)
  if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível salvar a natureza', error.message))
}

// ---------------------------------------------------------------------------
// Tipos de espaço (catálogo editável — seção 6.2/6.3)
// ---------------------------------------------------------------------------

interface LinhaTipoEspaco {
  readonly id: string
  readonly nome: string
  readonly ordem: number
  readonly palavras_chave: readonly string[]
}

export async function carregarTiposEspacoAdmin(): Promise<readonly TipoEspaco[]> {
  const { data, error } = await supabase
    .from('tipos_espaco')
    .select('id, nome, ordem, palavras_chave')
    .order('ordem')
  if (error !== null) throw new Error(`Falha ao carregar tipos de espaço: ${error.message}`)
  return ((data ?? []) as LinhaTipoEspaco[]).map((t) => ({
    id: t.id,
    nome: t.nome,
    palavrasChave: t.palavras_chave,
  }))
}

/**
 * Salva nome e palavras-chave e reclassifica os eventos existentes
 * (seção 6.3). Devolve quantos eventos mudaram de tipo de espaço.
 */
export async function atualizarTipoEspaco(
  id: string,
  nome: string,
  palavrasChave: readonly string[],
): Promise<number> {
  const normalizado = paraCaixaAlta(nome)
  if (normalizado.length === 0) throw new Error('Informe o nome do tipo de espaço.')
  const lista = normalizarListaAdmin(palavrasChave)
  const { error } = await supabase
    .from('tipos_espaco')
    .update({ nome: normalizado, palavras_chave: lista })
    .eq('id', id)
  if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível salvar o tipo de espaço', error.message))

  const { data, error: erroReclassificar } = await supabase.rpc('reclassificar_tipo_espaco')
  if (erroReclassificar !== null) {
    throw new Error(`Catálogo salvo, mas a reclassificação dos eventos falhou: ${erroReclassificar.message}`)
  }
  return typeof data === 'number' ? data : Number(data ?? 0)
}

/** Relatório (seção 6.3): prefixos mais frequentes classificados como OUTROS. */
export async function carregarPrefixosOutros(limite = 15): Promise<PrefixoOutros[]> {
  const { data, error } = await supabase.rpc('prefixos_outros', { p_limite: limite })
  if (error !== null) throw new Error(`Falha ao carregar o relatório: ${error.message}`)
  return ((data ?? []) as { prefixo: string; quantidade: number | string }[]).map((l) => ({
    prefixo: l.prefixo,
    quantidade: Number(l.quantidade),
  }))
}

// ---------------------------------------------------------------------------
// Exceções de local (seção 6.2/6.3): grafias que a normalização não une
// ---------------------------------------------------------------------------

export async function carregarExcecoes(): Promise<ExcecaoLocal[]> {
  const { data, error } = await supabase
    .from('excecoes_local')
    .select('id, chave_origem, chave_destino')
    .order('chave_origem')
  if (error !== null) throw new Error(`Falha ao carregar as exceções: ${error.message}`)
  return ((data ?? []) as { id: string; chave_origem: string; chave_destino: string }[]).map((e) => ({
    id: e.id,
    chaveOrigem: e.chave_origem,
    chaveDestino: e.chave_destino,
  }))
}

export async function criarExcecao(origem: string, destino: string): Promise<void> {
  // A exceção opera sobre o Local derivado, não sobre o texto digitado: a
  // mesma normalização de `chave_local` é aplicada aqui para que a chave
  // cadastrada case com a coluna `local_chave` dos eventos.
  const chaveOrigem = chaveLocal(origem)
  const chaveDestino = chaveLocal(destino)
  if (chaveOrigem.length === 0 || chaveDestino.length === 0) {
    throw new Error('Informe a grafia a corrigir e a grafia correta.')
  }
  if (chaveOrigem === chaveDestino) {
    throw new Error('A exceção precisa apontar para uma grafia diferente.')
  }
  const { error } = await supabase.from('excecoes_local').insert({ chave_origem: chaveOrigem, chave_destino: chaveDestino })
  if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível criar a exceção', error.message))
}

export async function excluirExcecao(id: string): Promise<void> {
  const { error } = await supabase.from('excecoes_local').delete().eq('id', id)
  if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível excluir a exceção', error.message))
}

// ---------------------------------------------------------------------------
// Abreviações de logradouro (seção 6.3): AV → AVENIDA etc.
// ---------------------------------------------------------------------------

export async function carregarAbreviacoes(): Promise<AbreviacaoLogradouro[]> {
  const { data, error } = await supabase
    .from('abreviacoes_logradouro')
    .select('abreviacao, expandido')
    .order('abreviacao')
  if (error !== null) throw new Error(`Falha ao carregar as abreviações: ${error.message}`)
  return (data ?? []) as AbreviacaoLogradouro[]
}

export async function criarAbreviacao(abreviacao: string, expandido: string): Promise<void> {
  const a = paraCaixaAlta(abreviacao).replace(/\.$/u, '')
  const x = paraCaixaAlta(expandido)
  if (a.length === 0 || x.length === 0) {
    throw new Error('Informe a abreviação e a forma expandida.')
  }
  const { error } = await supabase.from('abreviacoes_logradouro').insert({ abreviacao: a, expandido: x })
  if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível salvar a abreviação', error.message))
}

export async function excluirAbreviacao(abreviacao: string): Promise<void> {
  const { error } = await supabase.from('abreviacoes_logradouro').delete().eq('abreviacao', abreviacao)
  if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível excluir a abreviação', error.message))
}

// ---------------------------------------------------------------------------
// Impedimentos (Marco 8): bloqueio de eventos por local e período
// ---------------------------------------------------------------------------

interface LinhaImpedimento {
  readonly id: string
  readonly endereco_base: string
  readonly local_chave: string
  readonly motivo: string
  readonly inicio: string
  readonly fim: string
  readonly ativo: boolean
}

function linhaParaImpedimento(l: LinhaImpedimento): Impedimento {
  return {
    id: l.id,
    enderecoBase: l.endereco_base,
    localChave: l.local_chave,
    motivo: l.motivo,
    inicio: l.inicio,
    fim: l.fim,
    ativo: l.ativo,
  }
}

export async function carregarImpedimentos(): Promise<Impedimento[]> {
  const { data, error } = await supabase
    .from('impedimentos')
    .select('id, endereco_base, local_chave, motivo, inicio, fim, ativo')
    .order('inicio', { ascending: false })
  if (error !== null) throw new Error(`Falha ao carregar os impedimentos: ${error.message}`)
  return ((data ?? []) as LinhaImpedimento[]).map(linhaParaImpedimento)
}

export async function salvarImpedimento(dados: {
  readonly id: string | null
  readonly enderecoBase: string
  readonly motivo: string
  readonly inicio: string
  readonly fim: string
  readonly ativo: boolean
}): Promise<void> {
  const endereco = paraCaixaAlta(dados.enderecoBase)
  const motivo = paraCaixaAlta(dados.motivo)
  if (dados.id === null) {
    const { error } = await supabase
      .from('impedimentos')
      .insert({ endereco_base: endereco, motivo, inicio: dados.inicio, fim: dados.fim, ativo: dados.ativo })
    if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível criar o impedimento', error.message))
    return
  }
  const { error } = await supabase
    .from('impedimentos')
    .update({ endereco_base: endereco, motivo, inicio: dados.inicio, fim: dados.fim, ativo: dados.ativo })
    .eq('id', dados.id)
  if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível salvar o impedimento', error.message))
}

export async function alternarImpedimento(id: string, ativo: boolean): Promise<void> {
  const { error } = await supabase.from('impedimentos').update({ ativo }).eq('id', id)
  if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível atualizar o impedimento', error.message))
}

export async function excluirImpedimento(id: string): Promise<void> {
  const { error } = await supabase.from('impedimentos').delete().eq('id', id)
  if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível excluir o impedimento', error.message))
}

// ---------------------------------------------------------------------------
// Usuários (papéis EQUIPE/ADMIN/LEITURA/SUDO). A leitura direta de `perfis` é
// só do próprio registro (RLS); a listagem administrativa passa pela RPC
// `listar_usuarios_admin()`, que mascara SUDO como ADMIN para não-SUDO. A
// troca de papel é exclusiva do SUDO (trigger 0033).
// ---------------------------------------------------------------------------

export async function carregarUsuarios(): Promise<PerfilAdmin[]> {
  const { data, error } = await supabase.rpc('listar_usuarios_admin')
  if (error !== null) throw new Error(`Falha ao carregar os usuários: ${error.message}`)
  return ((data ?? []) as {
    id: string
    email: string
    papel: string
    nome_completo: string
    cpf: string
    identificador_doc: string | null
    criado_em: string
  }[]).map((p) => ({
    id: p.id,
    email: p.email,
    papel: normalizarPapel(p.papel),
    nomeCompleto: p.nome_completo,
    cpf: p.cpf,
    identificadorDoc: p.identificador_doc ?? '',
    criadoEm: p.criado_em,
  }))
}

export async function atualizarPapelUsuario(id: string, papel: PapelAtribuivel): Promise<void> {
  const { error } = await supabase.from('perfis').update({ papel }).eq('id', id)
  if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível alterar o papel', error.message))
}

export async function atualizarDadosUsuario(
  id: string,
  nomeCompleto: string,
  cpfInformado: string,
  identificadorDocInformado = '',
  exigirIdentificador = false,
): Promise<void> {
  const nome = nomeCompleto.trim().replace(/\s+/gu, ' ')
  const cpf = normalizarCpf(cpfInformado)
  if (nome.length === 0) throw new Error('Informe o nome completo do usuário.')
  if (cpf.length !== 11) throw new Error('Informe um CPF com 11 dígitos.')
  const erroIdentificador = validarIdentificadorDoc(
    identificadorDocInformado,
    exigirIdentificador,
  )
  if (erroIdentificador !== null) throw new Error(erroIdentificador)
  const identificador = normalizarIdentificadorDoc(identificadorDocInformado)
  const { error } = await supabase
    .from('perfis')
    .update({ nome_completo: nome, cpf, identificador_doc: identificador })
    .eq('id', id)
  if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível salvar os dados do usuário', error.message))
}

// ---------------------------------------------------------------------------
// Diretores do alvará (4 blocos de assinatura)
// ---------------------------------------------------------------------------

export async function carregarDiretoresAlvara(): Promise<DiretorAlvara[]> {
  const { data, error } = await supabase
    .from('diretores_alvara')
    .select('ordem, nome, cargo, matricula')
    .order('ordem')
  if (error !== null) throw new Error(`Falha ao carregar os diretores do alvará: ${error.message}`)
  const linhas = (data ?? []) as {
    ordem: number
    nome: string
    cargo: string
    matricula: string
  }[]
  const porOrdem = new Map(linhas.map((linha) => [Number(linha.ordem), linha]))
  return [1, 2, 3, 4].map((ordem) => {
    const linha = porOrdem.get(ordem)
    return {
      ordem,
      nome: linha?.nome ?? '',
      cargo: linha?.cargo ?? '',
      matricula: linha?.matricula ?? '',
    }
  })
}

export async function salvarDiretoresAlvara(diretores: readonly DiretorAlvara[]): Promise<void> {
  const normalizados = diretores.map((diretor) => ({
    ordem: diretor.ordem,
    nome: diretor.nome.trim(),
    cargo: diretor.cargo.trim(),
    matricula: diretor.matricula.trim(),
  }))
  const erroValidacao = validarDiretoresAlvara(normalizados)
  if (erroValidacao !== null) throw new Error(erroValidacao)
  const { error } = await supabase
    .from('diretores_alvara')
    .upsert(normalizados, { onConflict: 'ordem' })
  if (error !== null) throw new Error(traduzirErroAdmin('Não foi possível salvar os diretores do alvará', error.message))
}

// ---------------------------------------------------------------------------
// Importações (RF-0.7): registro das cargas, exibido na aba de importação
// ---------------------------------------------------------------------------

export async function carregarImportacoes(limite = 20): Promise<RegistroImportacao[]> {
  const { data, error } = await supabase
    .from('importacoes')
    .select('id, nome_arquivo, importado_por, importado_em, linhas_lidas, linhas_importadas, linhas_rejeitadas')
    .order('importado_em', { ascending: false })
    .limit(Math.min(Math.max(limite, 1), 100))
  if (error !== null) throw new Error(`Falha ao carregar o histórico de importações: ${error.message}`)
  return ((data ?? []) as {
    id: string
    nome_arquivo: string
    importado_por: string
    importado_em: string
    linhas_lidas: number
    linhas_importadas: number
    linhas_rejeitadas: number
  }[]).map((i) => ({
    id: i.id,
    nomeArquivo: i.nome_arquivo,
    importadoPor: i.importado_por,
    importadoEm: i.importado_em,
    linhasLidas: i.linhas_lidas,
    linhasImportadas: i.linhas_importadas,
    linhasRejeitadas: i.linhas_rejeitadas,
  }))
}
