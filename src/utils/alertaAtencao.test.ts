import { describe, expect, it } from 'vitest'
import type { GrupoConflito, EventoConflitanteResumo } from '@/types/conflito'
import type { StatusEvento, TipoConflito } from '@/types/evento'
import {
  eventosEmConflitoNaJanela,
  montarResumoAlerta,
  resumirConflitosAtivos,
} from './alertaAtencao'

function evento(id: string, status: StatusEvento): EventoConflitanteResumo {
  return {
    id,
    numeroProcesso: id,
    nomeEvento: '',
    status,
    data: '2026-12-31',
    horarioTexto: '',
    montagemTexto: '',
    desmontagemTexto: '',
    responsavel: '',
    bairroTexto: '',
    publicoEstimado: null,
    grandePorte: false,
    naturezaId: '',
  }
}

function grupo(
  tipo: TipoConflito,
  statuses: readonly StatusEvento[],
  idBase: string,
  blocoInicio = 0,
  blocoFim = 100,
): GrupoConflito {
  const eventos = statuses.map((status, indice) => evento(`${idBase}-${indice}`, status))
  const bloco = { inicio: blocoInicio, fim: blocoFim }
  const janela = { inicio: blocoInicio, fim: blocoFim }
  return {
    chaveLocal: idBase,
    localExibivel: idBase,
    bairroTexto: '',
    tipo,
    janela,
    eventos,
    blocos: eventos.map((e) => ({
      eventoId: e.id,
      bloco,
      janelaSobreposicao: janela,
      tipo,
      eventos,
    })),
  }
}

describe('alerta de atenção operacional', () => {
  it('conta os conflitos ativos com a mesma classificação do kanban', () => {
    const grupos = [
      grupo('CRITICO', ['AUTORIZADO', 'AUTORIZADO'], 'critico'),
      grupo('ATENCAO', ['AUTORIZADO', 'PENDENTE'], 'atencao'),
      grupo('COTACAO_MULTIPLA', ['PENDENTE', 'PENDENTE'], 'cotacao'),
      grupo('CRITICO', ['PENDENTE', 'INDEFERIDO'], 'resolvido'),
    ]
    expect(resumirConflitosAtivos(grupos)).toEqual({
      total: 3,
      critico: 1,
      atencao: 1,
      cotacao: 1,
    })
  })

  it('encontra eventos em conflito ativo dentro da janela, sem duplicar', () => {
    const grupos = [
      grupo('CRITICO', ['AUTORIZADO', 'AUTORIZADO'], 'atual', 100, 200),
      grupo('ATENCAO', ['PENDENTE', 'AUTORIZADO'], 'outro', 100, 200),
      grupo('ATENCAO', ['PENDENTE', 'PENDENTE'], 'fora', 0, 100),
    ]
    const encontrados = eventosEmConflitoNaJanela(grupos, 100, 300)
    expect([...encontrados.keys()].sort()).toEqual([
      'atual-0',
      'atual-1',
      'outro-0',
      'outro-1',
    ])
    expect(encontrados.get('outro-0')).toBe('PENDENTE')
    expect(encontrados.get('atual-0')).toBe('AUTORIZADO')
  })

  it('define severidade crítica, atenção ou ausência de alerta', () => {
    const vazio = { total: 0, critico: 0, atencao: 0, cotacao: 0 }
    expect(
      montarResumoAlerta({
        conflitos: vazio,
        pendentes7Dias: 0,
        conflitos7Pendentes: 0,
        conflitos7Autorizados: 0,
      }).nivel,
    ).toBeNull()

    expect(
      montarResumoAlerta({
        conflitos: vazio,
        pendentes7Dias: 2,
        conflitos7Pendentes: 0,
        conflitos7Autorizados: 0,
      }).nivel,
    ).toBe('atencao')

    expect(
      montarResumoAlerta({
        conflitos: { total: 1, critico: 1, atencao: 0, cotacao: 0 },
        pendentes7Dias: 0,
        conflitos7Pendentes: 0,
        conflitos7Autorizados: 0,
      }).nivel,
    ).toBe('critico')
  })

  it('calcula a união dos pendentes com os autorizados em conflito na janela', () => {
    const resumo = montarResumoAlerta({
      conflitos: { total: 2, critico: 0, atencao: 2, cotacao: 0 },
      pendentes7Dias: 8,
      conflitos7Pendentes: 2,
      conflitos7Autorizados: 1,
    })
    expect(resumo.conflitos7Dias).toBe(3)
    expect(resumo.eventosAtencao7Dias).toBe(9)
    expect(resumo.nivel).toBe('atencao')
  })
})
