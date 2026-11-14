/** Identificação das visões da barra superior (RF-G1). */
export type VisaoId = 'calendario' | 'tabela' | 'kanban' | 'dashboard'

export interface VisaoInfo {
  readonly id: VisaoId
  readonly rotulo: string
  readonly caminho: string
}

export const VISAOES: readonly VisaoInfo[] = [
  { id: 'calendario', rotulo: 'Calendário', caminho: '/calendario' },
  { id: 'tabela', rotulo: 'Tabela', caminho: '/tabela' },
  { id: 'kanban', rotulo: 'Kanban de conflitos', caminho: '/kanban' },
  { id: 'dashboard', rotulo: 'Dashboard', caminho: '/dashboard' },
]
