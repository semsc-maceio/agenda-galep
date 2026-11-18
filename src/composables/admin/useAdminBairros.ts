import { onMounted, ref } from 'vue'
import { carregarBairrosAdmin, atualizarApelidosBairro, criarBairro } from '@/services/admin'
import { normalizarListaAdmin } from '@/utils/impedimentos'
import type { Bairro } from '@/types/catalogo'

/**
 * Aba Bairros da área administrativa: listar, criar (com apelidos iniciais)
 * e manter a lista de apelidos de cada bairro. O nome não pode ser editado
 * depois de criado — ele alimenta a chave de comparação e o vínculo com o
 * GeoJSON do mapa.
 */
export function useAdminBairros() {
  const bairros = ref<readonly Bairro[]>([])
  const carregando = ref<boolean>(true)
  const erro = ref<string>('')
  const mensagem = ref<string>('')

  const novoNome = ref<string>('')
  const novosApelidos = ref<string>('')
  const salvando = ref<boolean>(false)

  const apelidoEmEdicao = ref<string>('')
  const bairroEmEdicao = ref<string | null>(null)

  async function carregar(): Promise<void> {
    carregando.value = true
    erro.value = ''
    try {
      bairros.value = await carregarBairrosAdmin()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao carregar os bairros.'
    } finally {
      carregando.value = false
    }
  }

  async function criar(): Promise<void> {
    salvando.value = true
    erro.value = ''
    mensagem.value = ''
    try {
      const apelidos = novosApelidos.value.split(',').map((a) => a.trim())
      await criarBairro(novoNome.value, apelidos)
      novoNome.value = ''
      novosApelidos.value = ''
      mensagem.value = 'Bairro criado. Para vinculá-lo ao mapa, edite o catálogo com a prefeitura.'
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao criar o bairro.'
    } finally {
      salvando.value = false
    }
  }

  function iniciarApelido(bairroId: string): void {
    bairroEmEdicao.value = bairroId
    apelidoEmEdicao.value = ''
  }

  function cancelarApelido(): void {
    bairroEmEdicao.value = null
    apelidoEmEdicao.value = ''
  }

  async function adicionarApelido(bairro: Bairro): Promise<void> {
    const apelido = normalizarListaAdmin([apelidoEmEdicao.value])[0]
    if (apelido === undefined) return
    erro.value = ''
    try {
      await atualizarApelidosBairro(bairro.id, [...bairro.apelidos, apelido])
      await carregar()
      apelidoEmEdicao.value = ''
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao salvar o apelido.'
    }
  }

  async function removerApelido(bairro: Bairro, apelido: string): Promise<void> {
    erro.value = ''
    try {
      await atualizarApelidosBairro(
        bairro.id,
        bairro.apelidos.filter((a) => a !== apelido),
      )
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao remover o apelido.'
    }
  }

  onMounted(carregar)

  return {
    bairros,
    carregando,
    erro,
    mensagem,
    novoNome,
    novosApelidos,
    salvando,
    apelidoEmEdicao,
    bairroEmEdicao,
    carregar,
    criar,
    iniciarApelido,
    cancelarApelido,
    adicionarApelido,
    removerApelido,
  }
}
