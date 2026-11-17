import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

export interface MaximizadoApi {
  /** true quando a visualização ocupa a viewport inteira. */
  readonly maximizado: Readonly<Ref<boolean>>
  alternarMaximizar(): void
}

/**
 * Modo maximizado de uma visualização (calendário, tabela, mapa): o cartão
 * ocupa a viewport inteira (classe `cartao--maximizado` no CSS). Esc desfaz —
 * o Esc de um modal aberto é interrompido no próprio modal antes de chegar à
 * janela, então os dois não conflitam.
 */
export function useMaximizado(): MaximizadoApi {
  const maximizado = ref(false)

  function alternarMaximizar(): void {
    maximizado.value = !maximizado.value
  }

  function aoTeclar(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      maximizado.value = false
    }
  }

  onMounted(() => window.addEventListener('keydown', aoTeclar))
  onBeforeUnmount(() => window.removeEventListener('keydown', aoTeclar))

  return { maximizado, alternarMaximizar }
}
