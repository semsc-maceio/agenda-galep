import { onMounted, ref } from 'vue'
import {
  atualizarTipoEspaco,
  carregarPrefixosOutros,
  carregarTiposEspacoAdmin,
} from '@/services/admin'
import { normalizarListaAdmin } from '@/utils/impedimentos'
import type { PrefixoOutros } from '@/types/admin'
import type { TipoEspaco } from '@/types/catalogo'

/**
 * Aba Tipos de espaço (seção 6.2/6.3): o catálogo é editável sem nova
 * publicação. Ao salvar, o banco reclassifica os eventos existentes pelo
 * início do endereço. O relatório de prefixos OUTROS mostra onde o catálogo
 * está falhando para o administrador ampliá-lo.
 */
export function useAdminTiposEspaco() {
  const tipos = ref<readonly TipoEspaco[]>([])
  const carregando = ref<boolean>(true)
  const erro = ref<string>('')
  const mensagem = ref<string>('')
  const salvandoId = ref<string | null>(null)

  const novoPrefixo = ref<Record<string, string>>({})
  const nomesEditados = ref<Record<string, string>>({})

  const prefixosOutros = ref<readonly PrefixoOutros[]>([])
  const carregandoRelatorio = ref<boolean>(false)
  const erroRelatorio = ref<string>('')

  async function carregar(): Promise<void> {
    carregando.value = true
    erro.value = ''
    try {
      tipos.value = await carregarTiposEspacoAdmin()
      nomesEditados.value = Object.fromEntries(tipos.value.map((t) => [t.id, t.nome]))
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao carregar os tipos de espaço.'
    } finally {
      carregando.value = false
    }
  }

  async function carregarRelatorio(): Promise<void> {
    carregandoRelatorio.value = true
    erroRelatorio.value = ''
    try {
      prefixosOutros.value = await carregarPrefixosOutros(15)
    } catch (e) {
      erroRelatorio.value = e instanceof Error ? e.message : 'Falha ao carregar o relatório.'
    } finally {
      carregandoRelatorio.value = false
    }
  }

  /** Salva nome + palavras-chave; o banco reclassifica os eventos (seção 6.3). */
  async function salvar(tipo: TipoEspaco, palavrasChave: readonly string[]): Promise<void> {
    salvandoId.value = tipo.id
    erro.value = ''
    mensagem.value = ''
    try {
      const nome = nomesEditados.value[tipo.id] ?? tipo.nome
      const alterados = await atualizarTipoEspaco(tipo.id, nome, palavrasChave)
      mensagem.value =
        alterados === 0
          ? 'Catálogo salvo. Nenhum evento mudou de classificação.'
          : `Catálogo salvo. ${alterados} evento(s) reclassificado(s).`
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao salvar o tipo de espaço.'
    } finally {
      salvandoId.value = null
    }
  }

  function adicionarPalavraChave(tipo: TipoEspaco): void {
    const palavra = normalizarListaAdmin([novoPrefixo.value[tipo.id] ?? ''])[0]
    if (palavra === undefined) return
    novoPrefixo.value = { ...novoPrefixo.value, [tipo.id]: '' }
    if (tipo.palavrasChave.includes(palavra)) {
      mensagem.value = `"${palavra}" já está no catálogo de ${tipo.nome}.`
      return
    }
    void salvar(tipo, [...tipo.palavrasChave, palavra])
  }

  function removerPalavraChave(tipo: TipoEspaco, palavra: string): void {
    void salvar(tipo, tipo.palavrasChave.filter((p) => p !== palavra))
  }

  function renomear(tipo: TipoEspaco, evento: Event): void {
    const alvo = evento.target as HTMLInputElement | null
    nomesEditados.value = { ...nomesEditados.value, [tipo.id]: (alvo?.value ?? '').toUpperCase() }
  }

  onMounted(() => {
    void carregar()
    void carregarRelatorio()
  })

  return {
    tipos,
    carregando,
    erro,
    mensagem,
    salvandoId,
    novoPrefixo,
    nomesEditados,
    prefixosOutros,
    carregandoRelatorio,
    erroRelatorio,
    carregar,
    carregarRelatorio,
    salvar,
    adicionarPalavraChave,
    removerPalavraChave,
    renomear,
  }
}
