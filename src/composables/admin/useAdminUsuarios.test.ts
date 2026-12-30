import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { PerfilAdmin } from '@/types/admin'

vi.mock('vue', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>
  return { ...actual, onMounted: vi.fn() }
})

vi.mock('@/services/admin', () => ({
  carregarUsuarios: vi.fn(),
  atualizarPapelUsuario: vi.fn(),
  atualizarDadosUsuario: vi.fn(),
}))

import { atualizarPapelUsuario, carregarUsuarios } from '@/services/admin'
import { useAuthStore } from '@/stores/auth'
import { useAdminUsuarios } from './useAdminUsuarios'

function perfil(alteracoes: Partial<PerfilAdmin> = {}): PerfilAdmin {
  return {
    id: 'u-1',
    email: 'alvo@maceio.al.gov.br',
    papel: 'EQUIPE',
    nomeCompleto: 'Alvo',
    cpf: '',
    identificadorDoc: '',
    criadoEm: '2026-01-01T00:00:00Z',
    ...alteracoes,
  }
}

describe('useAdminUsuarios', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
    const auth = useAuthStore()
    auth.usuarioId = 'u-admin'
    auth.papel = 'SUDO'
    auth.eAdmin = true
    auth.eSudo = true
  })

  it('mascara SUDO como ADMIN para ator que não é SUDO e bloqueia troca de papel', () => {
    const auth = useAuthStore()
    auth.papel = 'ADMIN'
    auth.eAdmin = true
    auth.eSudo = false
    const api = useAdminUsuarios()
    const alvo = perfil({ papel: 'SUDO' })

    expect(api.papelExibido(alvo)).toBe('ADMIN')
    expect(api.rotuloPapelUsuario(alvo)).toBe('Administrador')
    expect(api.podeAlterarPapel(alvo)).toBe(false)
  })

  it('permite ao SUDO atribuir LEITURA e recarrega a lista', async () => {
    vi.mocked(atualizarPapelUsuario).mockResolvedValue(undefined)
    vi.mocked(carregarUsuarios).mockResolvedValue([])
    const api = useAdminUsuarios()
    const alvo = perfil()

    await api.alterarPapel(alvo, 'LEITURA')

    expect(atualizarPapelUsuario).toHaveBeenCalledWith('u-1', 'LEITURA')
    expect(carregarUsuarios).toHaveBeenCalled()
  })
})
