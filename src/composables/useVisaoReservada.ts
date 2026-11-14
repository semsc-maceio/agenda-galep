/**
 * Visões ainda não implementadas (marcos 2 a 6 do plano). Um único composable
 * alimenta as telas de marcação de lugar, para que os .vue já nasçam burros.
 */
import type { VisaoId } from '@/types/visao'

export function useVisaoReservada(visao: VisaoId) {
  const titulos: Record<VisaoId, string> = {
    calendario: 'Calendário',
    tabela: 'Tabela mensal',
    kanban: 'Kanban de conflitos',
    dashboard: 'Dashboard',
  }
  const descricoes: Record<VisaoId, string> = {
    calendario: 'Grade mensal com indicadores por status (Marco 4).',
    tabela: 'Tabela do mês com linha nova editável (Marco 3).',
    kanban: 'Gestão de conflitos por local e horário (Marco 5).',
    dashboard: 'Cartões de resumo e mapa coroplético (Marco 6).',
  }
  return {
    titulo: titulos[visao],
    descricao: descricoes[visao],
  }
}
