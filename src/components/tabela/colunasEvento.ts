import type { ColunaConfig, LinhaTabela } from '@/types/tabela'
import type { Evento, StatusEvento } from '@/types/evento'
import { dataDeDias, diasDesdeEpoca, instante } from '@/utils/datas'
import { formatarDataBR, formatarHora } from '@/utils/formatacao'

/**
 * Configuração das colunas da tabela de eventos (seção 8.1), na ordem do
 * desenho: processo fixo na primeira coluna; o status é exibido como selo
 * sob o nome do evento. A coluna Data usa o `valorData` da linha (primeira
 * ocorrência no período em exibição); montagem/desmontagem assumidas exibem
 * "(igual ao início/término)".
 */

export const ROTULOS_STATUS: Readonly<Record<StatusEvento, string>> = {
  PENDENTE: 'Pendente',
  AUTORIZADO: 'Autorizado',
  INDEFERIDO: 'Indeferido',
  DESISTENTE: 'Desistente',
  IRREGULAR: 'Irregular',
}

/** Ícone de cada status: a cor nunca é o único indicador (RF-1.2). */
export const ICONES_STATUS: Readonly<Record<StatusEvento, string>> = {
  PENDENTE: '◷',
  AUTORIZADO: '✓',
  INDEFERIDO: '×',
  DESISTENTE: '–',
  IRREGULAR: '!',
}

export type ColunaEvento = ColunaConfig<Evento>

function textoOuTraco(valor: string): string {
  return valor.trim().length === 0 ? '—' : valor
}

export const COLUNAS_EVENTO: readonly ColunaEvento[] = [
  {
    chave: 'numeroProcesso',
    rotulo: 'Nº processo',
    larguraMinima: 175,
    fixa: true,
    ordenavel: true,
    tipoOrdenacao: 'TEXTO',
    formatar: (linha) => textoOuTraco(linha.item.numeroProcesso),
    valorOrdenacao: (linha) => linha.item.numeroProcesso,
  },
  {
    chave: 'solicitacao',
    rotulo: 'Solicitação',
    larguraMinima: 115,
    fixa: false,
    ordenavel: true,
    tipoOrdenacao: 'DATA',
    formatar: (linha) => formatarDataBR(linha.item.solicitacao),
    valorOrdenacao: (linha) => diasDesdeEpoca(linha.item.solicitacao),
  },
  {
    chave: 'nomeEvento',
    rotulo: 'Nome do evento',
    larguraMinima: 270,
    fixa: false,
    ordenavel: true,
    tipoOrdenacao: 'TEXTO',
    formatar: (linha) => textoOuTraco(linha.item.nomeEvento),
    valorOrdenacao: (linha) => linha.item.nomeEvento,
  },
  {
    chave: 'data',
    rotulo: 'Data',
    larguraMinima: 110,
    fixa: false,
    ordenavel: true,
    tipoOrdenacao: 'DATA',
    formatar: (linha) =>
      linha.valorData === null ? '—' : formatarDataBR(dataDeDias(linha.valorData)),
    valorOrdenacao: (linha) => linha.valorData,
  },
  {
    chave: 'horario',
    rotulo: 'Horário',
    larguraMinima: 145,
    fixa: false,
    ordenavel: true,
    tipoOrdenacao: 'NUMERO',
    formatar: (linha) => textoOuTraco(linha.item.horarioTexto),
    valorOrdenacao: (linha) => linha.item.horarioPadrao?.inicio ?? null,
  },
  {
    chave: 'responsavel',
    rotulo: 'Responsável',
    larguraMinima: 200,
    fixa: false,
    ordenavel: true,
    tipoOrdenacao: 'TEXTO',
    formatar: (linha) => textoOuTraco(linha.item.responsavel),
    valorOrdenacao: (linha) => linha.item.responsavel,
  },
  {
    chave: 'cpfCnpj',
    rotulo: 'CPF/CNPJ',
    larguraMinima: 165,
    fixa: false,
    ordenavel: true,
    tipoOrdenacao: 'TEXTO',
    formatar: (linha) => textoOuTraco(linha.item.cpfCnpj),
    valorOrdenacao: (linha) => linha.item.cpfCnpj,
  },
  {
    chave: 'endereco',
    rotulo: 'Endereço',
    larguraMinima: 240,
    fixa: false,
    ordenavel: true,
    tipoOrdenacao: 'TEXTO',
    formatar: (linha) => textoOuTraco(linha.item.endereco),
    valorOrdenacao: (linha) => linha.item.endereco,
  },
  {
    chave: 'estrutura',
    rotulo: 'Estrutura',
    larguraMinima: 190,
    fixa: false,
    ordenavel: true,
    tipoOrdenacao: 'TEXTO',
    formatar: (linha) => textoOuTraco(linha.item.estrutura),
    valorOrdenacao: (linha) => linha.item.estrutura,
  },
  {
    chave: 'bairro',
    rotulo: 'Bairro',
    larguraMinima: 145,
    fixa: false,
    ordenavel: true,
    tipoOrdenacao: 'TEXTO',
    formatar: (linha) => textoOuTraco(linha.item.bairroNome),
    valorOrdenacao: (linha) => linha.item.bairroNome,
  },
  {
    chave: 'natureza',
    rotulo: 'Natureza',
    larguraMinima: 150,
    fixa: false,
    ordenavel: true,
    tipoOrdenacao: 'TEXTO',
    formatar: (linha) => textoOuTraco(linha.item.naturezaNome),
    valorOrdenacao: (linha) => linha.item.naturezaNome,
  },
  {
    chave: 'publicoEstimado',
    rotulo: 'Público',
    larguraMinima: 110,
    fixa: false,
    ordenavel: true,
    tipoOrdenacao: 'NUMERO',
    formatar: (linha) =>
      linha.item.publicoEstimado === null
        ? '—'
        : linha.item.publicoEstimado.toLocaleString('pt-BR'),
    valorOrdenacao: (linha) => linha.item.publicoEstimado,
  },
  {
    chave: 'montagem',
    rotulo: 'Montagem',
    larguraMinima: 165,
    fixa: false,
    ordenavel: true,
    tipoOrdenacao: 'NUMERO',
    formatar: (linha) =>
      linha.item.montagem.texto.length === 0
        ? '(igual ao início)'
        : `${formatarDataBR(linha.item.montagem.data)} ${formatarHora(linha.item.montagem.minutos)}`,
    valorOrdenacao: (linha) => instante(linha.item.montagem.data, linha.item.montagem.minutos),
  },
  {
    chave: 'desmontagem',
    rotulo: 'Desmontagem',
    larguraMinima: 165,
    fixa: false,
    ordenavel: true,
    tipoOrdenacao: 'NUMERO',
    formatar: (linha) =>
      linha.item.desmontagem.texto.length === 0
        ? '(igual ao término)'
        : `${formatarDataBR(linha.item.desmontagem.data)} ${formatarHora(linha.item.desmontagem.minutos)}`,
    valorOrdenacao: (linha) => instante(linha.item.desmontagem.data, linha.item.desmontagem.minutos),
  },
  {
    chave: 'observacoes',
    rotulo: 'Observações',
    larguraMinima: 220,
    fixa: false,
    ordenavel: false,
    tipoOrdenacao: 'TEXTO',
    formatar: (linha) => textoOuTraco(linha.item.observacoes),
    valorOrdenacao: (linha) => linha.item.observacoes,
  },
  /** Marco 19: Interdição de via */
  {
    chave: 'interdicaoVia',
    rotulo: 'Interdição',
    larguraMinima: 100,
    fixa: false,
    ordenavel: true,
    tipoOrdenacao: 'TEXTO',
    formatar: (linha) => (linha.item.interdicaoVia ? 'Sim' : 'Não'),
    valorOrdenacao: (linha) => (linha.item.interdicaoVia ? '1' : '0'),
  },
] as const satisfies readonly ColunaEvento[]

/** Coluna por chave, para a ordenação vinda da URL (RT-8). */
export const COLUNA_POR_CHAVE: ReadonlyMap<string, ColunaEvento> = new Map(
  COLUNAS_EVENTO.map((coluna) => [coluna.chave, coluna]),
)

/** Textos exibidos de uma linha (busca com destaque, 8.3) — inclui o status. */
export function textosDaLinha(linha: LinhaTabela<Evento>): readonly string[] {
  return [
    ...COLUNAS_EVENTO.map((coluna) => coluna.formatar(linha)),
    ROTULOS_STATUS[linha.item.status],
  ]
}
