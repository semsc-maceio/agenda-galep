import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ABAS_ADMIN, type AbaAdmin } from '@/types/admin'

/**
 * Área administrativa (Marco 8): aba ativa sincronizada com a URL (`?aba=`),
 * para que a tela possa ser compartilhada e o botão voltar funcione (RF-G4).
 */
export function useAdmin() {
  const rota = useRoute()
  const roteador = useRouter()

  const abaAtiva = computed<AbaAdmin>(() => {
    const aba = rota.query.aba
    const encontrada = ABAS_ADMIN.find((a) => a.id === aba)
    return encontrada?.id ?? 'importacao'
  })

  function trocarAba(id: AbaAdmin): void {
    void roteador.replace({ query: { ...rota.query, aba: id } })
  }

  return {
    abas: ABAS_ADMIN,
    abaAtiva,
    trocarAba,
  }
}
