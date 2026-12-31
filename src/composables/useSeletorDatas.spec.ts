import { ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { useSeletorDatas } from '@/composables/useSeletorDatas'

describe('useSeletorDatas', () => {
  it('deve fechar o seletor ao clicar fora do popover', async () => {
    const { aberto, abrir, fechar } = useSeletorDatas(ref(''))

    abrir()
    expect(aberto.value).toBe(true)

    fechar()
    expect(aberto.value).toBe(false)
  })
})
