import { useAuthStore } from '@/stores/auth'

/** Configura o store de auth como EQUIPE (pode escrever) em testes de composables. */
export function usarAuthEquipe(): ReturnType<typeof useAuthStore> {
  const auth = useAuthStore()
  auth.papel = 'EQUIPE'
  auth.eAdmin = false
  auth.eSudo = false
  auth.eLeitura = false
  return auth
}
