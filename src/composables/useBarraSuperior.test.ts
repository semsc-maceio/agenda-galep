import { describe, expect, it, vi } from 'vitest'
import { useBarraSuperior, type BarraSuperiorProps } from './useBarraSuperior'

function montar(alteracoes: Partial<BarraSuperiorProps> = {}) {
  const props: BarraSuperiorProps = {
    visaoAtiva: 'calendario',
    usuarioEmail: 'pessoa@maceio.al.gov.br',
    eAdmin: false,
    eSudo: false,
    eLeitura: false,
    adminAtivo: false,
    ...alteracoes,
  }
  const emit = vi.fn() as unknown as Parameters<typeof useBarraSuperior>[1]
  const api = useBarraSuperior(props, emit)
  return { api, emit }
}

describe('useBarraSuperior', () => {
  it('exibe o papel LEITURA sem confundir com EQUIPE', () => {
    const { api } = montar({ eLeitura: true })
    expect(api.papelUsuario.value).toBe('Leitura')
  })

  it('mantém SUDO visível apenas para o próprio SUDO', () => {
    const { api } = montar({ eAdmin: true, eSudo: true })
    expect(api.papelUsuario.value).toBe('Superusuário')

    const admin = montar({ eAdmin: true })
    expect(admin.api.papelUsuario.value).toBe('Administrador')
  })
})
