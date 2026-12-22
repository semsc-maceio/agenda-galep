import type { Bairro, Natureza } from '@/types/catalogo'
import { STATUSES_EVENTO } from '@/types/evento'
import type { StatusEvento } from '@/types/evento'
import { chaveComparacao } from '@/utils/normalizacao'
import { parseDatas, parseHorarioTexto, resolverDesmontagem, resolverMontagem } from '@/utils/datas'

/**
 * Reconhecimento de cabeçalhos (RF-0.2) e validação por linha (RF-0.3) da
 * importação de CSV. Funções puras: os testes cobrem as regras sem banco;
 * a gravação e as consultas ficam em `eventos.ts` e `useImportacao.ts`.
 */

/** Os 13 campos da planilha + a coluna opcional OBSERVAÇÕES. */
export const CAMPOS_CSV = [
  'NUMERO_PROCESSO',
  'SOLICITACAO',
  'NOME_EVENTO',
  'RESPONSAVEL',
  'ENDERECO',
  'BAIRRO',
  'MONTAGEM',
  'DATA',
  'HORARIO',
  'DESMONTAGEM',
  'NATUREZA',
  'PUBLICO_ESTIMADO',
  'STATUS',
  'OBSERVACOES',
] as const

export type CampoCsv = (typeof CAMPOS_CSV)[number]

/** Grafias aceitas no cabeçalho, por chave sem acentos (ignora caixa e espaços extras). */
const ALIASES_CABECALHO: Readonly<Record<string, CampoCsv>> = {
  'NO PROCESSO': 'NUMERO_PROCESSO',
  'N PROCESSO': 'NUMERO_PROCESSO',
  'NUMERO PROCESSO': 'NUMERO_PROCESSO',
  NUMERO_PROCESSO: 'NUMERO_PROCESSO',
  // A planilha real usa "N° PROCESSO" (grau U+00B0), enquanto o ordinal
  // masculino "Nº" (U+00BA) é o que aparece digitado à mão.
  'N° PROCESSO': 'NUMERO_PROCESSO',
  'Nº PROCESSO': 'NUMERO_PROCESSO',
  PROCESSO: 'NUMERO_PROCESSO',
  SOLICITACAO: 'SOLICITACAO',
  'NOME DO EVENTO': 'NOME_EVENTO',
  NOME_EVENTO: 'NOME_EVENTO',
  EVENTO: 'NOME_EVENTO',
  RESPONSAVEL: 'RESPONSAVEL',
  ENDERECO: 'ENDERECO',
  BAIRRO: 'BAIRRO',
  MONTAGEM: 'MONTAGEM',
  DATA: 'DATA',
  DATAS: 'DATA',
  HORARIO: 'HORARIO',
  DESMONTAGEM: 'DESMONTAGEM',
  NATUREZA: 'NATUREZA',
  'PUBLICO ESTIMADO': 'PUBLICO_ESTIMADO',
  PUBLICO_ESTIMADO: 'PUBLICO_ESTIMADO',
  PUBLICO: 'PUBLICO_ESTIMADO',
  STATUS: 'STATUS',
  OBSERVACOES: 'OBSERVACOES',
  OBSERVACAO: 'OBSERVACOES',
}

/** Mapeia o cabeçalho do arquivo para os campos; null quando não reconhecido. */
export function mapearCabecalho(cabecalho: readonly string[]): (CampoCsv | null)[] {
  return cabecalho.map((nome) => {
    const chave = chaveComparacao(nome)
    return ALIASES_CABECALHO[chave] ?? null
  })
}

export interface CatalogosImportacao {
  readonly naturezas: readonly Natureza[]
  readonly bairros: readonly Bairro[]
}

export interface ErroLinhaImportacao {
  readonly linha: number
  readonly coluna: string
  readonly valor: string
  readonly motivo: string
}

/** Registro pronto para a tabela `eventos` (campos livres já em caixa alta). */
export interface RegistroEvento {
  readonly numero_processo: string
  readonly solicitacao: string
  readonly nome_evento: string
  readonly responsavel: string
  readonly endereco: string
  readonly bairro_texto: string
  readonly bairro_id: string | null
  readonly montagem_texto: string
  readonly datas_texto: string
  readonly horario_texto: string
  readonly desmontagem_texto: string
  readonly natureza_id: string
  readonly publico_estimado: number | null
  readonly status: StatusEvento
  readonly observacoes: string
}

export interface LinhaValida {
  readonly linha: number
  readonly registro: RegistroEvento
}

export interface ResultadoValidacao {
  readonly validas: readonly LinhaValida[]
  readonly erros: readonly ErroLinhaImportacao[]
  readonly naturezasDesconhecidas: readonly string[]
  readonly bairrosDesconhecidos: readonly string[]
}

function inteiroDePublico(valor: string): number | null | '' {
  const t = valor.trim()
  if (t === '') return null
  const semMilhar = t.replace(/\./gu, '')
  if (!/^\d+$/u.test(semMilhar)) return ''
  const n = Number(semMilhar)
  return n
}

/** Valida todas as linhas do arquivo contra os catálogos e processos existentes. */
export function validarLinhas(
  linhas: readonly (readonly string[])[],
  mapeamento: readonly (CampoCsv | null)[],
  catalogos: CatalogosImportacao,
  processosExistentes: ReadonlySet<string>,
): ResultadoValidacao {
  const validas: LinhaValida[] = []
  const erros: ErroLinhaImportacao[] = []
  const naturezasDesconhecidas = new Set<string>()
  const bairrosDesconhecidos = new Set<string>()
  const processosNoArquivo = new Set<string>()

  // Índices O(1) para lookups de catálogo — elimina O(N²) no loop de 50k linhas
  const naturezaPorChave = new Map<string, Natureza>()
  for (const n of catalogos.naturezas) {
    naturezaPorChave.set(chaveComparacao(n.nome), n)
  }
  const bairroPorChave = new Map<string, Bairro>()
  const bairroPorApelido = new Map<string, Bairro>()
  for (const b of catalogos.bairros) {
    bairroPorChave.set(b.chave, b)
    for (const a of b.apelidos) {
      bairroPorApelido.set(chaveComparacao(a), b)
    }
  }

  // PUBLICO_ESTIMADO é opcional (o banco aceita null e o formulário manual
  // também); vazio vira null. Só texto não numérico é rejeitado abaixo.
  const obrigatorios: readonly CampoCsv[] = [
    'NUMERO_PROCESSO', 'SOLICITACAO', 'NOME_EVENTO', 'RESPONSAVEL', 'ENDERECO',
    'BAIRRO', 'DATA', 'HORARIO', 'NATUREZA', 'STATUS',
  ]

  linhas.forEach((valores, indice) => {
    const numeroLinha = indice + 2 // +2: 1-based e cabeçalho
    const campo: Partial<Record<CampoCsv, string>> = {}
    mapeamento.forEach((campoCsv, i) => {
      if (campoCsv !== null) campo[campoCsv] = valores[i] ?? ''
    })

    for (const obrigatorio of obrigatorios) {
      const valor = (campo[obrigatorio] ?? '').trim()
      if (valor === '') {
        erros.push({ linha: numeroLinha, coluna: obrigatorio, valor: '', motivo: 'Campo obrigatório vazio.' })
      }
    }

    const numeroProcesso = (campo.NUMERO_PROCESSO ?? '').trim()
    if (numeroProcesso !== '') {
      if (processosNoArquivo.has(numeroProcesso)) {
        erros.push({ linha: numeroLinha, coluna: 'NUMERO_PROCESSO', valor: numeroProcesso, motivo: 'Processo repetido no arquivo.' })
      }
      if (processosExistentes.has(numeroProcesso)) {
        erros.push({ linha: numeroLinha, coluna: 'NUMERO_PROCESSO', valor: numeroProcesso, motivo: 'Processo já cadastrado.' })
      }
      processosNoArquivo.add(numeroProcesso)
    }

    const solicitacao = parseDataSimples((campo.SOLICITACAO ?? '').trim())
    if (solicitacao === null) {
      erros.push({ linha: numeroLinha, coluna: 'SOLICITACAO', valor: campo.SOLICITACAO ?? '', motivo: 'Data inválida (use dd/mm/aaaa).' })
    }

    const datas = parseDatas(campo.DATA ?? '')
    for (const motivo of datas.erros) {
      erros.push({ linha: numeroLinha, coluna: 'DATA', valor: campo.DATA ?? '', motivo })
    }

    const horarios = parseHorarioTexto(campo.HORARIO ?? '')
    for (const motivo of horarios.erros) {
      erros.push({ linha: numeroLinha, coluna: 'HORARIO', valor: campo.HORARIO ?? '', motivo })
    }
    const errosExcecao = datas.erros.length === 0 && horarios.erros.length === 0
      ? validarExcecoesNoArquivo(horarios.excecoes, datas.blocos)
      : []
    for (const motivo of errosExcecao) {
      erros.push({ linha: numeroLinha, coluna: 'HORARIO', valor: campo.HORARIO ?? '', motivo })
    }

    // Montagem e desmontagem: validadas contra datas + horário resolvidos.
    if (datas.erros.length === 0 && horarios.erros.length === 0 && datas.blocos.length > 0) {
      const ctx = { blocos: datas.blocos, padrao: horarios.padrao, excecoes: horarios.excecoes }
      const montagem = resolverMontagem(campo.MONTAGEM ?? '', ctx)
      if (montagem.erro !== null) {
        erros.push({ linha: numeroLinha, coluna: 'MONTAGEM', valor: campo.MONTAGEM ?? '', motivo: montagem.erro })
      }
      const desmontagem = resolverDesmontagem(campo.DESMONTAGEM ?? '', ctx)
      if (desmontagem.erro !== null) {
        erros.push({ linha: numeroLinha, coluna: 'DESMONTAGEM', valor: campo.DESMONTAGEM ?? '', motivo: desmontagem.erro })
      }
    }

    const publico = inteiroDePublico(campo.PUBLICO_ESTIMADO ?? '')
    if (publico === '') {
      erros.push({ linha: numeroLinha, coluna: 'PUBLICO_ESTIMADO', valor: campo.PUBLICO_ESTIMADO ?? '', motivo: 'Público estimado deve ser um número inteiro.' })
    }

    const statusTexto = chaveComparacao(campo.STATUS ?? '')
    const status = STATUSES_EVENTO.find((s) => chaveComparacao(s) === statusTexto)
    if (status === undefined) {
      erros.push({ linha: numeroLinha, coluna: 'STATUS', valor: campo.STATUS ?? '', motivo: 'Status não corresponde ao catálogo (Pendente, Autorizado, Indeferido, Desistente, Irregular).' })
    }

    // Natureza e bairro: lookup O(1) via Map (antes: .find() O(N) por linha)
    const naturezaTexto = chaveComparacao(campo.NATUREZA ?? '')
    const natureza = naturezaPorChave.get(naturezaTexto)
    if (natureza === undefined) {
      naturezasDesconhecidas.add((campo.NATUREZA ?? '').trim())
    }

    const bairroTexto = (campo.BAIRRO ?? '').trim()
    // Corridas podem listar vários bairros separados por vírgula.
    const bairrosResolvidos = new Map<string, Bairro>()
    for (const segmento of bairroTexto.split(',')) {
      const textoBairro = segmento.trim()
      if (textoBairro.length === 0) continue
      const chave = chaveComparacao(textoBairro)
      const encontrado = bairroPorChave.get(chave) ?? bairroPorApelido.get(chave)
      if (encontrado === undefined) {
        bairrosDesconhecidos.add(textoBairro)
      } else {
        bairrosResolvidos.set(encontrado.id, encontrado)
      }
    }
    // O vínculo único só existe quando o evento pertence a um bairro.
    const bairro = bairrosResolvidos.size === 1 ? [...bairrosResolvidos.values()][0] : undefined

    // Sem erro nesta linha: monta o registro.
    const errosDaLinha = erros.filter((e) => e.linha === numeroLinha)
    if (
      errosDaLinha.length === 0 &&
      solicitacao !== null &&
      status !== undefined &&
      natureza !== undefined &&
      publico !== '' &&
      datas.blocos.length > 0
    ) {
      validas.push({
        linha: numeroLinha,
        registro: {
          numero_processo: numeroProcesso,
          solicitacao: solicitacao,
          nome_evento: caixaAlta(campo.NOME_EVENTO ?? ''),
          responsavel: caixaAlta(campo.RESPONSAVEL ?? ''),
          endereco: caixaAlta(campo.ENDERECO ?? ''),
          bairro_texto: caixaAlta(bairroTexto),
          bairro_id: bairro?.id ?? null,
          montagem_texto: (campo.MONTAGEM ?? '').trim(),
          datas_texto: (campo.DATA ?? '').trim(),
          horario_texto: (campo.HORARIO ?? '').trim(),
          desmontagem_texto: (campo.DESMONTAGEM ?? '').trim(),
          natureza_id: natureza.id,
          publico_estimado: publico,
          status: status,
          observacoes: caixaAlta(campo.OBSERVACOES ?? ''),
        },
      })
    }
  })

  return {
    validas,
    erros,
    naturezasDesconhecidas: [...naturezasDesconhecidas].sort((a, b) => a.localeCompare(b)),
    bairrosDesconhecidos: [...bairrosDesconhecidos].sort((a, b) => a.localeCompare(b)),
  }
}

/** Exceção de horário para data fora das Datas é erro (seção 6.7). */
function validarExcecoesNoArquivo(
  excecoes: readonly { readonly data: string }[],
  blocos: readonly { readonly inicio: string; readonly fim: string }[],
): string[] {
  const erros: string[] = []
  for (const excecao of excecoes) {
    const coberta = blocos.some((b) => excecao.data >= b.inicio && excecao.data <= b.fim)
    if (!coberta) {
      erros.push(`Exceção de horário para data fora das Datas: ${excecao.data}.`)
    }
  }
  return erros
}

function parseDataSimples(texto: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/u.exec(texto)
  if (m === null) return null
  const dia = Number(m[1])
  const mes = Number(m[2])
  const ano = Number(m[3])
  const d = new Date(Date.UTC(ano, mes - 1, dia))
  if (d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null
  return `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

function caixaAlta(texto: string): string {
  return texto.trim().replace(/\s{2,}/gu, ' ').toUpperCase()
}
