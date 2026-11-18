import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { carregarImportacoes, carregarUsuarios } from '@/services/admin'
import { formatarDataHoraBR } from '@/utils/formatacao'
import type { RegistroImportacao } from '@/types/catalogo'

/**
 * Aba Importação da área administrativa (RF-0.1/RF-0.7): atalho para a tela
 * de importação de CSV (restrita a ADMIN) e o registro das cargas já feitas.
 */
export function useAdminImportacao() {
  const roteador = useRouter()

  const importacoes = ref<readonly RegistroImportacao[]>([])
  const emailPorId = ref<Readonly<Record<string, string>>>({})
  const carregando = ref<boolean>(true)
  const erro = ref<string>('')

  const quemImportou = computed(() => (importadoPor: string): string => {
    return emailPorId.value[importadoPor] ?? 'Usuário removido'
  })

  async function carregar(): Promise<void> {
    carregando.value = true
    erro.value = ''
    try {
      const [cargas, perfis] = await Promise.all([carregarImportacoes(20), carregarUsuarios()])
      importacoes.value = cargas
      emailPorId.value = Object.fromEntries(perfis.map((p) => [p.id, p.email]))
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao carregar o histórico de importações.'
    } finally {
      carregando.value = false
    }
  }

  function irParaImportacao(): void {
    void roteador.push('/importacao')
  }

  onMounted(carregar)

  return {
    importacoes,
    carregando,
    erro,
    irParaImportacao,
    formatarDataHora: formatarDataHoraBR,
    quemImportou,
  }
}
