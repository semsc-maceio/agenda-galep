/** Dados de exibição do passo de prévia da importação (RF-0.4). */
import { computed, type ComputedRef } from 'vue'
import type { CampoCsv, ErroLinhaImportacao, ResultadoValidacao } from '@/services/importacao'
import type { Bairro, Natureza } from '@/types/catalogo'
import type { DecisaoBairro, DecisaoNatureza } from '@/composables/useImportacao'
import { CAMPOS_MAPEAMENTO } from '@/components/importacao/tipos'

export interface ImportacaoPreviaProps {
  readonly carregando: boolean
  readonly totalLinhas: number
  readonly validacao: ResultadoValidacao | null
  readonly cabecalho: readonly string[]
  readonly mapeamento: readonly (CampoCsv | null)[]
  readonly naturezas: readonly Natureza[]
  readonly bairros: readonly Bairro[]
  readonly decisoesNatureza: Readonly<Record<string, DecisaoNatureza>>
  readonly decisoesBairro: Readonly<Record<string, DecisaoBairro>>
  readonly podeGravar: boolean
}

export interface ImportacaoPreviaEmits {
  (e: 'mapear-coluna', indice: number, campo: CampoCsv | 'IGNORAR'): void
  (e: 'decidir-natureza', valor: string, decisao: DecisaoNatureza): void
  (e: 'decidir-bairro', valor: string, decisao: DecisaoBairro): void
  (e: 'confirmar'): void
  (e: 'voltar'): void
}

export interface ImportacaoPreviaApi {
  readonly totalValidas: ComputedRef<number>
  readonly totalErros: ComputedRef<number>
  readonly errosLimitados: ComputedRef<readonly ErroLinhaImportacao[]>
  readonly colunasSemCampo: ComputedRef<readonly number[]>
  readonly naturezasDesconhecidas: ComputedRef<readonly string[]>
  readonly bairrosDesconhecidos: ComputedRef<readonly string[]>
  readonly CAMPOS_MAPEAMENTO: typeof CAMPOS_MAPEAMENTO
  aoMapearColuna(indice: number, evento: Event): void
  aoDecidirNatureza(valor: string, evento: Event): void
  aoDecidirBairro(valor: string, evento: Event): void
}

const LIMITE_ERROS_EXIBIDOS = 200

export function useImportacaoPrevia(
  props: ImportacaoPreviaProps,
  emit: ImportacaoPreviaEmits,
): ImportacaoPreviaApi {
  const totalValidas = computed(() => props.validacao?.validas.length ?? 0)
  const totalErros = computed(() => props.validacao?.erros.length ?? 0)

  const errosLimitados = computed<readonly ErroLinhaImportacao[]>(() =>
    (props.validacao?.erros ?? []).slice(0, LIMITE_ERROS_EXIBIDOS),
  )

  const colunasSemCampo = computed<readonly number[]>(() =>
    props.mapeamento.map((m, i) => (m === null ? i : -1)).filter((i) => i >= 0),
  )

  const naturezasDesconhecidas = computed<readonly string[]>(() => {
    const decididas = new Set(Object.keys(props.decisoesNatureza))
    return (props.validacao?.naturezasDesconhecidas ?? []).filter((v) => !decididas.has(v))
  })

  const bairrosDesconhecidos = computed<readonly string[]>(() => {
    const decididos = new Set(Object.keys(props.decisoesBairro))
    return (props.validacao?.bairrosDesconhecidos ?? []).filter((v) => !decididos.has(v))
  })

  function valorSelecionado(evento: Event): string {
    const alvo = evento.target as HTMLSelectElement | null
    return alvo?.value ?? ''
  }

  function aoMapearColuna(indice: number, evento: Event): void {
    const valor = valorSelecionado(evento)
    emit('mapear-coluna', indice, valor === 'IGNORAR' ? 'IGNORAR' : (valor as CampoCsv))
  }

  function aoDecidirNatureza(valor: string, evento: Event): void {
    const escolha = valorSelecionado(evento)
    if (escolha === 'NOVA') {
      emit('decidir-natureza', valor, { tipo: 'NOVA' })
    } else if (escolha !== '') {
      emit('decidir-natureza', valor, { tipo: 'EXISTENTE', id: escolha })
    }
  }

  function aoDecidirBairro(valor: string, evento: Event): void {
    const escolha = valorSelecionado(evento)
    if (escolha === 'DESCONHECER') {
      emit('decidir-bairro', valor, { tipo: 'DESCONHECER' })
    } else if (escolha !== '') {
      emit('decidir-bairro', valor, { tipo: 'EXISTENTE', id: escolha })
    }
  }

  return {
    totalValidas, totalErros, errosLimitados, colunasSemCampo,
    naturezasDesconhecidas, bairrosDesconhecidos,
    CAMPOS_MAPEAMENTO,
    aoMapearColuna, aoDecidirNatureza, aoDecidirBairro,
  }
}
