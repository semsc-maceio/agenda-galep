import { supabase } from './supabase'
import type { HistoricoStatus } from '@/types/catalogo'
import type { ConflitoBloco, EventoConflitanteResumo, GrupoConflito } from '@/types/conflito'
import type { StatusEvento, TipoConflito } from '@/types/evento'
import type { DataISO, IntervaloAbsoluto } from '@/types/tempo'
import { deInstante, instanteDeTimestamp } from '@/utils/datas'
import { traduzirErroBanco } from './eventos-mutacoes'

/**
 * Serviços do Marco 5 (Feature 4, seção 7.6): detecção de conflitos por
 * período (RPC `detectar_conflitos`, RF-4.9), mudança de status pelo kanban
 * com a observação da decisão no histórico (RPC `mudar_status_evento`,
 * RF-4.3/RF-4.5) e leitura do histórico de status (RF-4.5). O banco calcula
 * os grupos; aqui só traduzimos as linhas jsonb para os tipos do front.
 */

interface LinhaBlocoRpc {
  readonly eventoId: string
  readonly numBloco: number
  readonly blocoInicio: string
  readonly blocoFim: string
  readonly sobreposicaoInicio: string | null
  readonly sobreposicaoFim: string | null
}

interface LinhaEventoRpc {
  readonly id: string
  readonly numeroProcesso: string
  readonly nomeEvento: string
  readonly status: string
  readonly horarioTexto: string
  readonly montagemTexto: string
  readonly desmontagemTexto: string
  readonly responsavel: string
  readonly bairroTexto: string
  readonly publicoEstimado: number | null
  readonly grandePorte: boolean
  readonly naturezaId: string
  readonly blocos: readonly LinhaBlocoRpc[]
}

interface LinhaGrupoRpc {
  readonly chaveLocal: string
  readonly localExibivel: string
  readonly bairroTexto: string
  readonly tipo: string
  readonly janelaInicio: string
  readonly janelaFim: string
  readonly eventos: readonly LinhaEventoRpc[]
}

/** timestamptz lido do jsonb → instante absoluto de Maceió. */
function instante(iso: string): number {
  return instanteDeTimestamp(iso)
}

/** timestamptz lido do jsonb → DataISO de Maceió. */
function dataDoTimestamp(iso: string): DataISO {
  return deInstante(instanteDeTimestamp(iso)).data
}

/**
 * Data exibida no card (RF-4.2): o dia do bloco em conflito — a sobreposição
 * quando existe (é o trecho destacado), senão o próprio bloco.
 */
function dataDoEvento(linha: LinhaEventoRpc, fallback: string): DataISO {
  const primeiro = [...linha.blocos].sort(
    (a, b) =>
      instante(a.sobreposicaoInicio ?? a.blocoInicio) -
      instante(b.sobreposicaoInicio ?? b.blocoInicio),
  )[0]
  if (primeiro === undefined) return dataDoTimestamp(fallback)
  return dataDoTimestamp(primeiro.sobreposicaoInicio ?? primeiro.blocoInicio)
}

function mapearEvento(linha: LinhaEventoRpc, fallback: string): EventoConflitanteResumo {
  return {
    id: linha.id,
    numeroProcesso: linha.numeroProcesso,
    nomeEvento: linha.nomeEvento,
    status: linha.status as StatusEvento,
    data: dataDoEvento(linha, fallback),
    horarioTexto: linha.horarioTexto,
    montagemTexto: linha.montagemTexto,
    desmontagemTexto: linha.desmontagemTexto,
    responsavel: linha.responsavel,
    bairroTexto: linha.bairroTexto,
    publicoEstimado: linha.publicoEstimado,
    grandePorte: linha.grandePorte,
    naturezaId: linha.naturezaId,
  }
}

function mapearGrupo(linha: LinhaGrupoRpc): GrupoConflito {
  const tipo = linha.tipo as TipoConflito
  const janela: IntervaloAbsoluto = {
    inicio: instante(linha.janelaInicio),
    fim: instante(linha.janelaFim),
  }
  const eventos = [...linha.eventos].map((ev) => mapearEvento(ev, linha.janelaInicio))
  const resumoPorId = new Map(eventos.map((e) => [e.id, e]))

  // Blocos achatados (RF-4.10): um por ocupação de cada evento do grupo; a
  // janela de sobreposição é o envelope dos pares que o banco devolveu.
  const blocos: ConflitoBloco[] = []
  for (const ev of linha.eventos) {
    const resumo = resumoPorId.get(ev.id)
    if (resumo === undefined) continue
    for (const b of ev.blocos) {
      const inicioBloco = instante(b.blocoInicio)
      const fimBloco = instante(b.blocoFim)
      const inicioSobre = b.sobreposicaoInicio !== null ? instante(b.sobreposicaoInicio) : inicioBloco
      const fimSobre = b.sobreposicaoFim !== null ? instante(b.sobreposicaoFim) : fimBloco
      blocos.push({
        eventoId: ev.id,
        bloco: { inicio: inicioBloco, fim: fimBloco },
        janelaSobreposicao: { inicio: inicioSobre, fim: fimSobre },
        tipo,
        eventos,
      })
    }
  }

  return {
    chaveLocal: linha.chaveLocal,
    localExibivel: linha.localExibivel,
    bairroTexto: linha.bairroTexto,
    tipo,
    janela,
    eventos,
    blocos,
  }
}

/**
 * Detecção sob demanda (RF-4.9): grupos encadeados de ocupações sobrepostas
 * por local no mês de referência. Nada é gravado; o resultado vem do banco a
 * cada chamada.
 */
export async function detectarConflitos(ano: number, mes: number): Promise<readonly GrupoConflito[]> {
  const { data, error } = await supabase.rpc('detectar_conflitos', { p_ano: ano, p_mes: mes })
  if (error !== null) throw new Error(`Falha ao detectar conflitos: ${error.message}`)
  return ((data ?? []) as LinhaGrupoRpc[]).map(mapearGrupo)
}

/**
 * Mudança de status pelo kanban (RF-4.3): passa pela RPC, que registra a
 * observação da decisão no histórico (não no campo observações) e deixa o
 * gatilho de bloqueio agir quando o destino é AUTORIZADO sobreposto.
 */
export async function mudarStatus(
  eventoId: string,
  novo: StatusEvento,
  observacao: string | null,
): Promise<void> {
  const { error } = await supabase.rpc('mudar_status_evento', {
    p_evento: eventoId,
    p_novo: novo,
    p_observacao: observacao,
  })
  if (error !== null) throw new Error(traduzirErroBanco(error.message))
}

interface LinhaHistoricoRpc {
  readonly id: string
  readonly evento_id: string
  readonly anterior: string | null
  readonly novo: string
  readonly por: string | null
  readonly por_email: string | null
  readonly em: string
  readonly observacao: string | null
}

/**
 * Histórico de status de um evento, do mais recente ao mais antigo (RF-4.5).
 * A RPC resolve o e-mail do autor e só devolve a observação administrativa
 * para ADMIN ou para o próprio autor (minimização — LGPD, Art. 46); a equipe
 * continua vendo a linha do tempo.
 */
export async function carregarHistorico(eventoId: string): Promise<readonly HistoricoStatus[]> {
  const { data, error } = await supabase.rpc('historico_evento', { p_evento: eventoId })
  if (error !== null) throw new Error('Falha ao ler o histórico.')
  return ((data ?? []) as LinhaHistoricoRpc[]).map((linha) => ({
    id: linha.id,
    eventoId: linha.evento_id,
    anterior: linha.anterior ?? '',
    novo: linha.novo,
    por: linha.por ?? '',
    porEmail: linha.por_email,
    em: linha.em,
    observacao:
      linha.observacao !== null && linha.observacao.length > 0 ? linha.observacao : null,
  }))
}
