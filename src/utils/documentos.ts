import type { DadosPessoais, DiretorAlvara } from '@/types/admin'
import type { Evento } from '@/types/evento'
import type { DataISO } from '@/types/tempo'
import { hojeMaceio, parseDataBR } from './datas'
import { formatarDataBR, MESES_PT } from './formatacao'
import {
  normalizarIdentificadorDoc,
  validarIdentificadorDoc,
} from './identificador-doc'

export { normalizarIdentificadorDoc, validarIdentificadorDoc } from './identificador-doc'

/**
 * Geração dos documentos oficiais do processo (alvará e declaração) a partir
 * dos modelos `.docx` de `public/documentos/`. As funções deste módulo são
 * puras: montam os valores dos marcadores, validam os dados mínimos e aplicam
 * as substituições no XML preservando o restante do documento.
 */

export type TipoDocumento = 'ALVARA' | 'DECLARACAO'

export const MIME_DOCX =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

export const TOKENS_ALVARA = [
  'ALVARA_NUMERO',
  'AMBULANTE',
  'ASSINATURA_1_CARGO',
  'ASSINATURA_1_MATRICULA',
  'ASSINATURA_1_NOME',
  'ASSINATURA_2_CARGO',
  'ASSINATURA_2_MATRICULA',
  'ASSINATURA_2_NOME',
  'ASSINATURA_3_CARGO',
  'ASSINATURA_3_MATRICULA',
  'ASSINATURA_3_NOME',
  'ASSINATURA_4_CARGO',
  'ASSINATURA_4_MATRICULA',
  'ASSINATURA_4_NOME',
  'CPF_CNPJ',
  'DATAS',
  'DATA_EMISSAO',
  'DATA_HORARIO',
  'ESTRUTURA',
  'EVENTO',
  'HORARIO',
  'IDENTIFICADOR_DOC',
  'LOCAL',
  'NATUREZA',
  'PROCESSO',
  'PUBLICO',
  'RESPONSAVEL',
  'VALIDO_ATE',
] as const

export const TOKENS_DECLARACAO = [
  'AMBULANTE',
  'ASSINANTE_CPF',
  'ASSINANTE_NOME',
  'CPF_CNPJ',
  'DATAS',
  'DATA_ABERTURA',
  'DATA_EMISSAO',
  'DATA_LONGA',
  'ESTRUTURA',
  'EVENTO',
  'HORARIO',
  'IDENTIFICADOR_DOC',
  'LOCAL',
  'NUMERO_PROCESSO_MEIO',
  'PROCESSO',
  'PUBLICO',
  'RESPONSAVEL',
] as const

const MARCARCADOR = /\{\{([A-Z0-9_]+)\}\}/g

/** Só dígitos do CPF. */
export function normalizarCpf(cpf: string): string {
  return cpf.replace(/\D/gu, '')
}

/** Confere se o CPF tem os 11 dígitos esperados. */
export function cpfValido(cpf: string): boolean {
  return normalizarCpf(cpf).length === 11
}

/** '12345678901' → '123.456.789-01' (entrada inválida volta sem alteração). */
export function formatarCpf(cpf: string): string {
  const digitos = normalizarCpf(cpf)
  if (digitos.length !== 11) return cpf.trim()
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`
}

/** Nome do mês em pt-BR com inicial maiúscula (dezembro → Dezembro). */
function nomeMesCapitalizado(mes: number): string {
  const nome = MESES_PT[mes - 1] ?? ''
  return nome.length === 0 ? '' : `${nome.charAt(0).toUpperCase()}${nome.slice(1)}`
}

/** '2026-12-29' → '29 de Dezembro de 2026'. */
export function formatarDataLonga(data: DataISO): string {
  const partes = data.split('-')
  if (partes.length !== 3) return data
  const [ano, mes, dia] = partes
  if (ano === undefined || mes === undefined || dia === undefined) return data
  return `${dia} de ${nomeMesCapitalizado(Number(mes))} de ${ano}`
}

function dataDesmontagemNoTexto(texto: string): DataISO | null {
  const encontrada = /DESMONTAGEM\s+(\d{1,2}\/\d{1,2}\/\d{4})/iu.exec(texto)
  if (encontrada === null) return null
  return parseDataBR(encontrada[1] ?? '')
}

/**
 * Data de validade do alvará: se houver desmontagem informada (inclusive no
 * formato `DESMONTAGEM DD/MM/AAAA` no texto das datas), usa a data dela;
 * caso contrário, a maior data final entre os blocos do evento, com
 * desmontagem resolvida/primeira data como reserva.
 */
export function ultimaDataEvento(evento: Evento): DataISO | null {
  if (evento.desmontagem.informado && evento.desmontagem.data.length > 0) {
    return evento.desmontagem.data
  }
  const desmontagemTexto =
    dataDesmontagemNoTexto(evento.datasTexto) ?? dataDesmontagemNoTexto(evento.desmontagem.texto)
  if (desmontagemTexto !== null) return desmontagemTexto
  const fins = evento.blocosDatas.map((bloco) => bloco.fim).filter((data) => data.length > 0)
  if (fins.length > 0) return fins.reduce((maior, data) => (data > maior ? data : maior))
  if (evento.desmontagem.data.length > 0) return evento.desmontagem.data
  return evento.primeiraData
}

function publicoTexto(evento: Evento): string {
  return evento.publicoEstimado === null ? '' : evento.publicoEstimado.toLocaleString('pt-BR')
}

function localDoEvento(evento: Evento): string {
  const endereco = evento.endereco.trim()
  const bairro = evento.bairroTexto.trim()
  if (endereco.length === 0 || bairro.length === 0) return endereco
  if (endereco.toLocaleUpperCase('pt-BR').includes(bairro.toLocaleUpperCase('pt-BR'))) {
    return endereco
  }
  return `${endereco} - ${bairro}`
}

function dataHorario(evento: Evento): string {
  return [evento.datasTexto.trim(), evento.horarioTexto.trim()].filter((p) => p.length > 0).join(' ')
}

/** Número central do processo (ex.: 13000/133511/2026 → 133511). */
export function numeroMeioProcesso(numeroProcesso: string): string {
  const partes = numeroProcesso
    .trim()
    .split(/[./]/u)
    .map((parte) => parte.trim())
    .filter((parte) => parte.length > 0)
  if (partes.length >= 3) return partes[1] ?? ''
  if (partes.length === 2) {
    const primeiro = partes[0] ?? ''
    return /\d+/u.exec(primeiro)?.[0] ?? primeiro
  }
  return partes[0] ?? ''
}

/** Valida o número do alvará informado no momento da exportação. */
export function validarNumeroAlvara(numero: string): string | null {
  if (numero.trim().length === 0) return 'Informe o número do alvará.'
  return null
}

/** Formata o número do processo exibido nos documentos com separador `.`. */
export function formatarNumeroProcesso(numeroProcesso: string): string {
  return numeroProcesso.trim().replace(/\//gu, '.')
}

/** Valores dos marcadores do alvará/termo de compromisso. */
export function montarDadosAlvara(
  evento: Evento,
  diretores: readonly DiretorAlvara[],
  numeroAlvara: string,
  identificadorDoc: string,
  hoje: DataISO = hojeMaceio(),
): Readonly<Record<string, string>> {
  const anoVigente = hoje.slice(0, 4)
  const numeroBase = numeroAlvara.trim().replace(/\/\d{4}$/u, '')
  const valores: Record<string, string> = {
    ALVARA_NUMERO: `${numeroBase}/${anoVigente}`,
    IDENTIFICADOR_DOC: normalizarIdentificadorDoc(identificadorDoc),
    PROCESSO: formatarNumeroProcesso(evento.numeroProcesso),
    RESPONSAVEL: evento.responsavel.trim(),
    CPF_CNPJ: (evento.cpfCnpj ?? '').trim(),
    EVENTO: evento.nomeEvento.trim(),
    NATUREZA: evento.naturezaNome.trim(),
    LOCAL: localDoEvento(evento),
    DATAS: evento.datasTexto.trim(),
    HORARIO: evento.horarioTexto.trim(),
    ESTRUTURA: (evento.estrutura ?? '').trim(),
    AMBULANTE: '',
    PUBLICO: publicoTexto(evento),
    DATA_EMISSAO: formatarDataBR(hoje),
    VALIDO_ATE: (() => {
      const ultima = ultimaDataEvento(evento)
      return ultima === null ? '' : formatarDataBR(ultima)
    })(),
    DATA_HORARIO: dataHorario(evento),
  }

  const porOrdem = new Map(diretores.map((diretor) => [diretor.ordem, diretor]))
  for (let ordem = 1; ordem <= 4; ordem += 1) {
    const diretor = porOrdem.get(ordem)
    valores[`ASSINATURA_${ordem}_NOME`] = diretor?.nome.trim() ?? ''
    valores[`ASSINATURA_${ordem}_CARGO`] = diretor?.cargo.trim() ?? ''
    valores[`ASSINATURA_${ordem}_MATRICULA`] = diretor?.matricula.trim() ?? ''
  }
  return valores
}

/** Valores dos marcadores da declaração (assinante = usuário logado). */
export function montarDadosDeclaracao(
  evento: Evento,
  assinante: DadosPessoais,
  hoje: DataISO = hojeMaceio(),
): Readonly<Record<string, string>> {
  const nomeAssinante = assinante.nomeCompleto.trim()
  const cpfAssinante = normalizarCpf(assinante.cpf)
  return {
    IDENTIFICADOR_DOC: normalizarIdentificadorDoc(assinante.identificadorDoc),
    NUMERO_PROCESSO_MEIO: numeroMeioProcesso(evento.numeroProcesso),
    PROCESSO: formatarNumeroProcesso(evento.numeroProcesso),
    DATA_ABERTURA: formatarDataBR(evento.solicitacao),
    RESPONSAVEL: evento.responsavel.trim(),
    CPF_CNPJ: (evento.cpfCnpj ?? '').trim(),
    EVENTO: evento.nomeEvento.trim(),
    DATAS: evento.datasTexto.trim(),
    HORARIO: evento.horarioTexto.trim(),
    LOCAL: localDoEvento(evento),
    ESTRUTURA: (evento.estrutura ?? '').trim(),
    AMBULANTE: '',
    PUBLICO: publicoTexto(evento),
    DATA_LONGA: formatarDataLonga(hoje),
    DATA_EMISSAO: formatarDataBR(hoje),
    ASSINANTE_NOME: nomeAssinante,
    ASSINANTE_CPF: cpfAssinante.length === 11 ? `CPF: ${formatarCpf(cpfAssinante)}` : '',
  }
}

/** Valida os quatro diretores antes de gerar o alvará. */
export function validarDiretoresAlvara(diretores: readonly DiretorAlvara[]): string | null {
  const porOrdem = new Map(diretores.map((diretor) => [diretor.ordem, diretor]))
  for (let ordem = 1; ordem <= 4; ordem += 1) {
    const diretor = porOrdem.get(ordem)
    if (diretor === undefined) {
      return 'Configure os quatro diretores do alvará em Administração → Documentos antes de exportar.'
    }
    if (
      diretor.nome.trim().length === 0 ||
      diretor.cargo.trim().length === 0 ||
      diretor.matricula.trim().length === 0
    ) {
      return 'Preencha nome, cargo e matrícula dos quatro diretores do alvará em Administração → Documentos.'
    }
  }
  return null
}

/** Valida os dados do assinante da declaração (usuário logado). */
export function validarAssinante(assinante: DadosPessoais): string | null {
  if (assinante.nomeCompleto.trim().length === 0) {
    return 'Cadastre seu nome completo em Meu perfil antes de exportar a declaração.'
  }
  if (!cpfValido(assinante.cpf)) {
    return 'Cadastre um CPF válido (11 dígitos) em Meu perfil antes de exportar a declaração.'
  }
  return validarIdentificadorDoc(assinante.identificadorDoc, true)
}

function escaparXml(texto: string): string {
  return texto
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&apos;')
}

function anoDaDataEmissao(dataEmissao: string): string {
  return /(\d{4})\s*$/u.exec(dataEmissao)?.[1] ?? hojeMaceio().slice(0, 4)
}

/**
 * Ajusta o alvará para o padrão institucional:
 * - título sem o identificador do usuário;
 * - data da assinatura do termo com dia/mês em branco e o ano da emissão
 *   (ex.: `____/____/2026`), para preenchimento manual na via impressa.
 */
export function prepararXmlAlvara(xml: string, dataEmissao: string): string {
  const ano = anoDaDataEmissao(dataEmissao)
  return xml
    .replace(
      /ALVARÁ\s*\{\{IDENTIFICADOR_DOC\}\}\s*-\s*\{\{ALVARA_NUMERO\}\}/gu,
      'ALVARÁ DE AUTORIZAÇÃO Nº{{ALVARA_NUMERO}}',
    )
    .replace(
      /(_{5,}[ \t]*)\{\{DATA_EMISSAO\}\}/gu,
      (_trecho, espacos: string) => `${espacos}____/____/${ano}`,
    )
}

/**
 * Ajusta a declaração para o padrão institucional:
 * - título apenas "DECLARAÇÃO", sem identificador nem numeração;
 * - data da assinatura do requerente com dia/mês em branco e o ano da
 *   emissão (ex.: `____/____/2026`), mantendo o `Recebido em:` com a data
 *   de emissão preenchida para auditoria/legalidade.
 */
export function prepararXmlDeclaracao(xml: string, dataEmissao: string): string {
  const ano = anoDaDataEmissao(dataEmissao)
  return xml
    .replace(
      /DECLARAÇÃO\s*\{\{IDENTIFICADOR_DOC\}\}\s*-\s*\{\{NUMERO_PROCESSO_MEIO\}\}/gu,
      'DECLARAÇÃO',
    )
    .replace(
      /(Maceió\/AL,\s*)\{\{DATA_LONGA\}\}(\s*\.)/gu,
      (_trecho, inicio: string, fim: string) => `${inicio}____/____/${ano}${fim}`,
    )
}

/** Substitui os marcadores `{{CHAVE}}` no XML, escapando os valores para XML. */
export function substituirPlaceholders(
  xml: string,
  valores: Readonly<Record<string, string>>,
): string {
  return xml.replace(MARCARCADOR, (_marcador, chave: string) => {
    const valor = valores[chave]
    if (valor === undefined) {
      throw new Error(`Marcador sem valor no modelo: ${chave}`)
    }
    return escaparXml(valor)
  })
}

function parteNomeArquivo(valor: string): string {
  return valor
    .trim()
    .replace(/[\\/:*?"<>|]+/gu, '-')
    .replace(/\s+/gu, ' ')
    .replace(/-+/gu, '-')
    .replace(/^-+|-+$/gu, '')
}

function anoDocumento(evento: Evento, numeroAlvara: string): string {
  const partes = evento.numeroProcesso
    .trim()
    .split(/[./]/u)
    .map((parte) => parte.trim())
    .filter((parte) => parte.length > 0)
  const ultima = partes[partes.length - 1]
  if (ultima !== undefined && /^\d{4}$/u.test(ultima)) return ultima
  const anoAlvara = /\/(\d{4})$/u.exec(numeroAlvara.trim())?.[1]
  if (anoAlvara !== undefined) return anoAlvara
  return hojeMaceio().slice(0, 4)
}

/**
 * Nome do arquivo gerado no padrão institucional:
 * - Alvará: `ALVARÁ JH N°1520 - 124543/2026.docx`
 * - Declaração: `DECLARAÇÃO JH - 124543.docx`
 *
 * O título dentro do `.docx` mantém a numeração original completa.
 */
export function nomeArquivoDocumento(
  tipo: TipoDocumento,
  evento: Evento,
  identificadorDoc: string,
  numeroAlvara = '',
): string {
  const identificador = parteNomeArquivo(normalizarIdentificadorDoc(identificadorDoc))
  if (tipo === 'ALVARA') {
    const numeroBase = parteNomeArquivo(numeroAlvara.trim().replace(/\/\d{4}$/u, ''))
    const meioProcesso = parteNomeArquivo(numeroMeioProcesso(evento.numeroProcesso))
    const ano = anoDocumento(evento, numeroAlvara)
    const cabecalho =
      identificador.length > 0 ? `ALVARÁ ${identificador}` : 'ALVARÁ'
    const numero = numeroBase.length > 0 ? `N°${numeroBase}` : ''
    const processo = meioProcesso.length > 0 ? `${meioProcesso}/${ano}` : ano
    const partes = [
      cabecalho,
      numero,
      processo.length > 0 ? `- ${processo}` : '',
    ].filter((parte) => parte.length > 0)
    return `${partes.join(' ').replace(/\s+/gu, ' ')}.docx`
  }

  const complemento = parteNomeArquivo(numeroMeioProcesso(evento.numeroProcesso))
  const cabecalho =
    identificador.length > 0 ? `DECLARAÇÃO ${identificador}` : 'DECLARAÇÃO'
  return `${complemento.length > 0 ? `${cabecalho} - ${complemento}` : cabecalho}.docx`
}
