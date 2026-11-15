/** Lógica de apresentação do passo "arquivo" da importação (drag & drop / seleção). */
import { ref } from 'vue'
import type { ImportacaoArquivoEmits } from '@/components/importacao/tipos'

export function useImportacaoArquivo(emit: ImportacaoArquivoEmits) {
  const arrastando = ref<boolean>(false)

  function aoEntrarComArquivo(): void {
    arrastando.value = true
  }

  function aoSairComArquivo(): void {
    arrastando.value = false
  }

  function aoSoltar(evento: DragEvent): void {
    arrastando.value = false
    const arquivo = evento.dataTransfer?.files[0]
    if (arquivo !== undefined) emit('carregar', arquivo)
  }

  function aoSelecionar(evento: Event): void {
    const alvo = evento.target as HTMLInputElement | null
    const arquivo = alvo?.files?.[0]
    if (arquivo !== undefined) emit('carregar', arquivo)
    if (alvo !== null) alvo.value = ''
  }

  return { arrastando, aoEntrarComArquivo, aoSairComArquivo, aoSoltar, aoSelecionar }
}
