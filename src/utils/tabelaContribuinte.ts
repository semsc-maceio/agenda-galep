import type { FiltrosDashboard } from '@/types/dashboard'
import type { Evento, Ocorrencia } from '@/types/evento'
import type { IndicadorLinha, LinhaTabela } from '@/types/tabela'
import { diasDesdeEpoca } from './datas'
import { bairrosDoTexto, chaveComparacao } from './normalizacao'

/**
 * Monta as linhas da tabela de eventos de um contribuinte respeitando o
 * mesmo recorte global do dashboard tributário (ano/mês, status, natureza,
 * bairros, interdição de via e grande porte). Função pura para ser testada
 * sem montar componentes.
 */
export function montarLinhasContribuinte(
  eventos: readonly Evento[],
  ocorrencias: ReadonlyMap<string, readonly Ocorrencia[]>,
  filtros: FiltrosDashboard,
): readonly LinhaTabela<Evento>[] {
  const prefixoAno = filtros.ano === null ? null : `${filtros.ano}-`
  const prefixoMes =
    filtros.ano !== null && filtros.mes !== null
      ? `${filtros.ano}-${String(filtros.mes).padStart(2, '0')}-`
      : null
  const prefixoPeriodo = prefixoMes ?? prefixoAno
  const temPeriodoCustomizado = filtros.dataInicio !== null && filtros.dataFim !== null
  const dataInicio = filtros.dataInicio
  const dataFim = filtros.dataFim
  const chavesBairro = filtros.bairros

  const linhas: LinhaTabela<Evento>[] = []
  for (const evento of eventos) {
    if (filtros.status !== '' && evento.status !== filtros.status) continue
    if (filtros.naturezaId !== '' && evento.naturezaId !== filtros.naturezaId) continue
    if (filtros.apenasGrandePorte && !evento.grandePorte) continue
    if (filtros.apenasInterdicao && !evento.interdicaoVia) continue
    if (chavesBairro.length > 0 && !correspondeAoBairro(evento, chavesBairro)) continue

    const todasOcorrencias = ocorrencias.get(evento.id) ?? []
    let ocorrenciasPeriodo = todasOcorrencias
    if (temPeriodoCustomizado && dataInicio !== null && dataFim !== null) {
      ocorrenciasPeriodo = todasOcorrencias.filter((ocorrencia) =>
        ocorrencia.data >= dataInicio && ocorrencia.data <= dataFim,
      )
      if (ocorrenciasPeriodo.length === 0) continue
    } else if (prefixoPeriodo !== null) {
      ocorrenciasPeriodo = todasOcorrencias.filter((ocorrencia) =>
        ocorrencia.data.startsWith(prefixoPeriodo),
      )
      if (ocorrenciasPeriodo.length === 0) continue
    }

    const primeiraData = menorData(ocorrenciasPeriodo) ?? evento.primeiraData
    const indicadores: IndicadorLinha[] =
      (prefixoPeriodo !== null || temPeriodoCustomizado) && ocorrenciasPeriodo.length > 1
        ? [{ tipo: 'N_DATAS', texto: `${ocorrenciasPeriodo.length} datas` }]
        : []

    linhas.push({
      item: evento,
      indicadores,
      valorData: primeiraData === null ? null : diasDesdeEpoca(primeiraData),
    })
  }
  return linhas
}

function correspondeAoBairro(evento: Evento, chaves: readonly string[]): boolean {
  const chavesEvento =
    evento.bairrosChave !== undefined && evento.bairrosChave.length > 0
      ? evento.bairrosChave
      : bairrosDoTexto(evento.bairroTexto)
  return chaves.some((chave) => chavesEvento.includes(chaveComparacao(chave)))
}

function menorData(ocorrencias: readonly Ocorrencia[]): string | null {
  let menor: string | null = null
  for (const ocorrencia of ocorrencias) {
    if (menor === null || ocorrencia.data < menor) menor = ocorrencia.data
  }
  return menor
}
