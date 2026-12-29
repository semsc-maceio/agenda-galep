import { onMounted, ref } from 'vue'
import { carregarDiretoresAlvara, salvarDiretoresAlvara } from '@/services/admin'

interface DiretorEditavel {
  ordem: number
  nome: string
  cargo: string
  matricula: string
}

/**
 * Aba Documentos: configura os quatro blocos de assinatura do alvará
 * (nome, cargo e matrícula), na ordem em que aparecem no documento.
 */
export function useAdminDocumentos() {
  const diretores = ref<DiretorEditavel[]>([])
  const carregando = ref<boolean>(true)
  const erro = ref<string>('')
  const mensagem = ref<string>('')
  const salvando = ref<boolean>(false)

  async function carregar(): Promise<void> {
    carregando.value = true
    erro.value = ''
    try {
      const lista = await carregarDiretoresAlvara()
      diretores.value = lista.map((diretor) => ({
        ordem: diretor.ordem,
        nome: diretor.nome,
        cargo: diretor.cargo,
        matricula: diretor.matricula,
      }))
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao carregar os diretores do alvará.'
    } finally {
      carregando.value = false
    }
  }

  async function salvar(): Promise<void> {
    salvando.value = true
    erro.value = ''
    mensagem.value = ''
    try {
      await salvarDiretoresAlvara(diretores.value)
      mensagem.value = 'Diretores do alvará salvos.'
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao salvar os diretores do alvará.'
    } finally {
      salvando.value = false
    }
  }

  onMounted(carregar)

  return {
    diretores,
    carregando,
    erro,
    mensagem,
    salvando,
    carregar,
    salvar,
  }
}
