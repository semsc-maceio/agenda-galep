import type { ModoDashboard } from '@/types/dashboard'

export interface SeletorModoDashboardProps {
  readonly modo: ModoDashboard
}

export interface SeletorModoDashboardEmits {
  (e: 'selecionar-modo', modo: ModoDashboard): void
}

export interface OpcaoModoDashboard {
  readonly valor: ModoDashboard
  readonly rotulo: string
  readonly icone: string
}

export interface SeletorModoDashboardApi {
  readonly opcoes: readonly OpcaoModoDashboard[]
  selecionar(modo: ModoDashboard): void
}

const ICONE_EVENTOS = `
<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
  <line x1="16" y1="2" x2="16" y2="6" />
  <line x1="8" y1="2" x2="8" y2="6" />
  <line x1="3" y1="10" x2="21" y2="10" />
</svg>
`

const ICONE_TRIBUTARIO = `
<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
  <polyline points="14 2 14 8 20 8" />
  <line x1="8" y1="13" x2="16" y2="13" />
  <line x1="8" y1="17" x2="13" y2="17" />
</svg>
`

const OPCOES: readonly OpcaoModoDashboard[] = [
  { valor: 'eventos', rotulo: 'Dashboard de Eventos', icone: ICONE_EVENTOS },
  { valor: 'tributario', rotulo: 'Inteligência Tributária', icone: ICONE_TRIBUTARIO },
]

export function useSeletorModoDashboard(
  _props: SeletorModoDashboardProps,
  emit: SeletorModoDashboardEmits,
): SeletorModoDashboardApi {
  function selecionar(modo: ModoDashboard): void {
    emit('selecionar-modo', modo)
  }

  return { opcoes: OPCOES, selecionar }
}
