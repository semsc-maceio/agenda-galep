import { STATUSES_EVENTO } from '@/types/evento'
import type {
  BlocoDatas,
  Evento,
  ExcecaoHorario,
  MomentoParseado,
  Ocorrencia,
} from '@/types/evento'
import type {
  CampoEvento,
  CamposEvento,
  ErrosCampos,
  ResultadoValidacao,
} from '@/types/formulario'
import type { DataISO, IntervaloAbsoluto, IntervaloHorario } from '@/types/tempo'
import {
  calcularOcorrencias,
  calcularOcupacao,
  parseDatas,
  parseHorarioTexto,
  resolverDesmontagem,
  resolverMontagem,
  validarExcecoes,
  hojeMaceio,
} from './datas'
import { formatarDataBR } from './formatacao'

/**
 * Validação do rascunho de evento (Marco 3) e extração dos dados derivados que
 * o formulário usa na prévia. As mesmas regras rodam no banco (trigger
 * `recalcular_evento`); aqui elas servem para dar retorno imediato por campo,
 * sem ida ao servidor, e para montar os intervalos da verificação de conflitos.
 */

export interface ValidacaoEvento extends ResultadoValidacao {
  readonly publico: number | null
  readonly blocos: readonly BlocoDatas[]
  readonly padrao: IntervaloHorario | null
  readonly excecoes: readonly ExcecaoHorario[]
  readonly ocorrencias: readonly Ocorrencia[]
  readonly montagem: MomentoParseado
  readonly desmontagem: MomentoParseado
  readonly ocupacao: readonly IntervaloAbsoluto[]
}

/** Campos obrigatórios na ordem em que o foco deve procurá-los. */
const ORDEM_CAMPOS: readonly CampoEvento[] = [
  'numeroProcesso',
  'solicitacao',
  'nomeEvento',
  'responsavel',
  'cpfCnpj',
  'endereco',
  'estrutura',
  'bairroTexto',
  'datasTexto',
  'horarioTexto',
  'naturezaId',
  'publicoEstimado',
  'montagemTexto',
  'desmontagemTexto',
]

const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/u
const SOMENTE_DIGITOS = /^\d{1,7}$/u

function dataISOValida(texto: string): boolean {
  const m = DATA_ISO.exec(texto)
  if (m === null) return false
  const ano = Number(m[1])
  const mes = Number(m[2])
  const dia = Number(m[3])
  if (ano < 1900 || ano > 2999) return false
  if (mes < 1 || mes > 12) return false
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  return dia >= 1 && dia <= ultimoDia
}

export interface PublicoParseado {
  readonly valor: number | null
  readonly erro: string | null
}

/** Público estimado: vazio = não informado; caso contrário inteiro ≥ 0. */
export function parsePublico(texto: string): PublicoParseado {
  const t = texto.trim()
  if (t.length === 0) return { valor: null, erro: null }
  if (!SOMENTE_DIGITOS.test(t)) {
    return { valor: null, erro: 'Informe o público como número inteiro (ex.: 1500).' }
  }
  return { valor: Number(t), erro: null }
}

export interface OpcoesValidacaoEvento {
  /** Novos cadastros exigem CPF/CNPJ e estrutura; processos antigos podem ficar vazios. */
  readonly exigirDocumentos?: boolean
}

export function validarCampos(
  campos: CamposEvento,
  opcoes: OpcoesValidacaoEvento = {},
): ValidacaoEvento {
  const exigirDocumentos = opcoes.exigirDocumentos ?? true
  const erros: Partial<Record<CampoEvento, string>> = {}
  const avisos: string[] = []

  const definir = (campo: CampoEvento, mensagem: string): void => {
    if (erros[campo] === undefined) erros[campo] = mensagem
  }

  if (campos.numeroProcesso.trim().length === 0) {
    definir('numeroProcesso', 'Informe o número do processo.')
  }
  if (!dataISOValida(campos.solicitacao)) {
    definir('solicitacao', 'Informe a data da solicitação.')
  }
  if (campos.nomeEvento.trim().length < 3) {
    definir('nomeEvento', 'Informe o nome do evento (mínimo de 3 caracteres).')
  }
  if (campos.responsavel.trim().length === 0) {
    definir('responsavel', 'Informe o responsável.')
  }
  if (exigirDocumentos && (campos.cpfCnpj ?? '').trim().length === 0) {
    definir('cpfCnpj', 'Informe o CPF/CNPJ.')
  }
  if (campos.endereco.trim().length === 0) {
    definir('endereco', 'Informe o endereço do evento.')
  }
  if (exigirDocumentos && (campos.estrutura ?? '').trim().length === 0) {
    definir('estrutura', 'Informe a estrutura do evento.')
  }
  if (campos.bairroTexto.trim().length === 0) {
    definir('bairroTexto', 'Informe o bairro.')
  }
  if (campos.naturezaId.trim().length === 0) {
    definir('naturezaId', 'Selecione a natureza do evento.')
  }
  if (!STATUSES_EVENTO.includes(campos.status)) {
    definir('status', 'Selecione um status válido.')
  }
  if (campos.observacoes.length > 2000) {
    definir('observacoes', 'As observações devem ter no máximo 2000 caracteres.')
  }

  const publico = parsePublico(campos.publicoEstimado)
  if (publico.erro !== null) definir('publicoEstimado', publico.erro)

  // Datas: blocos, avisos e erros de formato.
  const datas = parseDatas(campos.datasTexto)
  for (const aviso of datas.avisos) avisos.push(aviso)
  if (datas.erros.length > 0) definir('datasTexto', datas.erros.join(' '))

  // Horário padrão e exceções.
  const horario = parseHorarioTexto(campos.horarioTexto)
  if (horario.erros.length > 0) definir('horarioTexto', horario.erros.join(' '))
  if (datas.blocos.length > 0) {
    const errosExcecoes = validarExcecoes(horario.excecoes, datas.blocos)
    if (errosExcecoes.length > 0) definir('horarioTexto', errosExcecoes.join(' '))
  }

  // Ocorrências: expandem os blocos com o horário de cada data.
  let ocorrencias: readonly Ocorrencia[] = []
  if (datas.blocos.length > 0 && horario.erros.length === 0) {
    const calculadas = calcularOcorrencias(datas.blocos, horario.padrao, horario.excecoes)
    ocorrencias = calculadas.ocorrencias
    if (calculadas.erros.length > 0) {
      definir('horarioTexto', calculadas.erros.join(' '))
    }
  }

  const contexto = { blocos: datas.blocos, padrao: horario.padrao, excecoes: horario.excecoes }
  const podeResolver = ocorrencias.length > 0 && horario.erros.length === 0

  const montagem: MomentoParseado =
    campos.montagemTexto.trim().length === 0 || !podeResolver
      ? { momento: null, erro: null }
      : resolverMontagem(campos.montagemTexto, contexto)
  if (montagem.erro !== null) definir('montagemTexto', montagem.erro)

  const desmontagem: MomentoParseado =
    campos.desmontagemTexto.trim().length === 0 || !podeResolver
      ? { momento: null, erro: null }
      : resolverDesmontagem(campos.desmontagemTexto, contexto)
  if (desmontagem.erro !== null) definir('desmontagemTexto', desmontagem.erro)

  // Intervalos de ocupação: base da prévia de conflitos.
  let ocupacao: readonly IntervaloAbsoluto[] = []
  if (podeResolver && montagem.erro === null && desmontagem.erro === null) {
    const calculada = calcularOcupacao(
      datas.blocos,
      horario.padrao,
      horario.excecoes,
      campos.montagemTexto,
      campos.desmontagemTexto,
    )
    if (calculada.erros.length === 0) ocupacao = calculada.intervalos
  }

  const primeiroErro = ORDEM_CAMPOS.find((campo) => erros[campo] !== undefined) ?? null
  const errosFinais: ErrosCampos = erros

  return {
    valido: Object.keys(errosFinais).length === 0,
    erros: errosFinais,
    avisos,
    primeiroErro,
    publico: publico.valor,
    blocos: datas.blocos,
    padrao: horario.padrao,
    excecoes: horario.excecoes,
    ocorrencias,
    montagem,
    desmontagem,
    ocupacao,
  }
}

/** Campos do formulário a partir de um evento existente (edição). */
export function camposDeEvento(evento: Evento): CamposEvento {
  return {
    numeroProcesso: evento.numeroProcesso,
    solicitacao: evento.solicitacao,
    nomeEvento: evento.nomeEvento,
    responsavel: evento.responsavel,
    cpfCnpj: evento.cpfCnpj ?? '',
    endereco: evento.endereco,
    estrutura: evento.estrutura ?? '',
    bairroTexto: evento.bairroTexto,
    datasTexto: evento.datasTexto,
    horarioTexto: evento.horarioTexto,
    montagemTexto: evento.montagemTexto,
    desmontagemTexto: evento.desmontagemTexto,
    naturezaId: evento.naturezaId,
    publicoEstimado: evento.publicoEstimado === null ? '' : String(evento.publicoEstimado),
    status: evento.status,
    observacoes: evento.observacoes,
    interdicaoVia: evento.interdicaoVia === true,
  }
}

/** Rascunho em branco para um novo evento; `dataInicial` pré-preenche as datas. */
export function camposNovoEvento(dataInicial?: DataISO): CamposEvento {
  return {
    numeroProcesso: '',
    solicitacao: hojeMaceio(),
    nomeEvento: '',
    responsavel: '',
    cpfCnpj: '',
    endereco: '',
    estrutura: '',
    bairroTexto: '',
    datasTexto: dataInicial === undefined ? '' : formatarDataBR(dataInicial),
    horarioTexto: '',
    montagemTexto: '',
    desmontagemTexto: '',
    naturezaId: '',
    publicoEstimado: '',
    status: 'PENDENTE',
    observacoes: '',
    interdicaoVia: false,
  }
}
