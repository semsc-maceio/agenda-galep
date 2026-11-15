/** Identificação das visões da barra superior (RF-G1). */
export type VisaoId = 'calendario' | 'tabela' | 'kanban' | 'dashboard'

export interface VisaoInfo {
  readonly id: VisaoId
  readonly rotulo: string
  readonly caminho: string
  /** Ícone da navegação: `d` de um <path> SVG (24×24, traço). */
  readonly icone: string
}

export const VISAOES: readonly VisaoInfo[] = [
  {
    id: 'calendario',
    rotulo: 'Calendário',
    caminho: '/calendario',
    icone: 'M7 2v3M17 2v3M4 8h16M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  },
  {
    id: 'tabela',
    rotulo: 'Tabela',
    caminho: '/tabela',
    icone: 'M3 4h18v16H3zM3 9h18M3 14h18M9 4v16',
  },
  {
    id: 'kanban',
    rotulo: 'Conflitos',
    caminho: '/kanban',
    icone: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z',
  },
  {
    id: 'dashboard',
    rotulo: 'Dashboard',
    caminho: '/dashboard',
    icone: 'M3 21h18M6 21v-7M11 21V6M16 21v-10M21 21v-4',
  },
]
