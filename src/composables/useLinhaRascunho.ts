import { computed, type ComputedRef } from 'vue'
import { ROTULOS_STATUS } from '@/components/tabela/colunasEvento'
import { STATUSES_EVENTO } from '@/types/evento'
import type { Evento, StatusEvento } from '@/types/evento'
import type { CampoEvento } from '@/types/formulario'
import type { RascunhoTabelaVisao } from '@/types/rascunho'
import type { ColunaConfig } from '@/types/tabela'
import { camposNovoEvento } from '@/utils/validacao-evento'
import {
  celulaRascunho,
  idDoCampo,
  type EditorRascunho,
} from '@/utils/rascunho'

/**
 * Apresentação da linha de rascunho (RF-2.3). Em modo botão, apenas convida a
 * criar; em modo edição, expõe as células já resolvidas (editor, valor, erro)
 * e encaminha os eventos de edição/teclado para o composable que guarda o
 * estado. O componente .vue não calcula nada.
 */

export interface LinhaRascunhoProps {
  readonly colunas: readonly ColunaConfig<Evento>[]
  readonly rascunho: RascunhoTabelaVisao | null
  /** A tabela tem a coluna extra de seleção (colspan do rascunho cresce). */
  readonly selecionavel?: boolean | undefined
}

export interface LinhaRascunhoEmits {
  (e: 'novo'): void
  (e: 'editar', campo: CampoEvento, evento: Event): void
  (e: 'focar', campo: CampoEvento): void
  (e: 'sair', campo: CampoEvento): void
  (e: 'teclar', campo: CampoEvento, evento: KeyboardEvent): void
  (e: 'salvar'): void
  (e: 'descartar'): void
}

export interface CelulaRenderizada {
  readonly chave: string
  readonly rotulo: string
  readonly campo: CampoEvento
  readonly editor: EditorRascunho
  readonly tipo: 'text' | 'date'
  readonly valor: string
  readonly placeholder: string
  readonly erro: string
  readonly id: string
  readonly idErro: string
  readonly caixaAlta: boolean
  readonly fixa: boolean
}

export interface StatusRenderizado {
  readonly valor: StatusEvento
  readonly erro: string
  readonly id: string
  readonly idErro: string
  readonly opcoes: readonly StatusEvento[]
  readonly rotulos: Readonly<Record<StatusEvento, string>>
}

export interface LinhaRascunhoApi {
  readonly colspan: ComputedRef<number>
  readonly ativo: ComputedRef<boolean>
  readonly dados: ComputedRef<RascunhoTabelaVisao>
  readonly celulas: ComputedRef<readonly CelulaRenderizada[]>
  readonly statusCelula: ComputedRef<StatusRenderizado>
  classeDaCelula(celula: CelulaRenderizada): string
  novo(): void
  salvar(): void
  descartar(): void
  aoEditar(campo: CampoEvento, evento: Event): void
  aoFocar(campo: CampoEvento): void
  aoSair(campo: CampoEvento): void
  aoTeclar(campo: CampoEvento, evento: KeyboardEvent): void
}

const VAZIO: RascunhoTabelaVisao = {
  campos: camposNovoEvento(),
  erros: {},
  naturezas: [],
  statuses: STATUSES_EVENTO,
  rotulosStatus: ROTULOS_STATUS,
  tipoEspaco: '—',
  grandePorte: false,
  ocorrencias: '',
  resumo: '',
  mensagemConflito: '',
  conflitos: [],
  locaisParecidos: [],
  conflitosDetalhados: [],
  locaisParecidosDetalhados: [],
  salvando: false,
  erroGeral: '',
  erroImpedimento: '',
  impedimentosPrevistos: [],
  precisaConfirmar: false,
  valido: false,
}

export function useLinhaRascunho(
  props: LinhaRascunhoProps,
  emit: LinhaRascunhoEmits,
): LinhaRascunhoApi {
  const colspan = computed<number>(
    () => Math.max(1, props.colunas.length) + (props.selecionavel === true ? 1 : 0),
  )
  const ativo = computed<boolean>(() => props.rascunho !== null)
  const dados = computed<RascunhoTabelaVisao>(() => props.rascunho ?? VAZIO)

  const celulas = computed<readonly CelulaRenderizada[]>(() => {
    const visao = dados.value
    const lista: CelulaRenderizada[] = []
    for (const coluna of props.colunas) {
      const config = celulaRascunho(coluna.chave)
      if (config === null) continue
      const erro = visao.erros[config.campo] ?? ''
      lista.push({
        chave: coluna.chave,
        rotulo: coluna.rotulo,
        campo: config.campo,
        editor: config.editor,
        tipo: config.editor === 'DATA' ? 'date' : 'text',
        valor: String(visao.campos[config.campo]),
        placeholder: config.placeholder,
        erro,
        id: idDoCampo(config.campo),
        idErro: `${idDoCampo(config.campo)}-erro`,
        caixaAlta: config.caixaAlta,
        fixa: coluna.fixa,
      })
    }
    return lista
  })

  const statusCelula = computed<StatusRenderizado>(() => {
    const visao = dados.value
    return {
      valor: visao.campos.status,
      erro: visao.erros.status ?? '',
      id: idDoCampo('status'),
      idErro: `${idDoCampo('status')}-erro`,
      opcoes: visao.statuses,
      rotulos: visao.rotulosStatus,
    }
  })

  function classeDaCelula(celula: CelulaRenderizada): string {
    const classes = ['tabela__celula']
    if (celula.fixa) classes.push('tabela__celula--fixa')
    if (celula.erro.length > 0) classes.push('tabela__celula--erro')
    if (celula.chave === 'numeroProcesso') classes.push('tabela__celula--processo')
    if (celula.chave === 'horario') classes.push('tabela__celula--horario')
    if (celula.chave === 'responsavel') classes.push('tabela__celula--responsavel')
    return classes.join(' ')
  }

  function novo(): void {
    emit('novo')
  }

  function salvar(): void {
    emit('salvar')
  }

  function descartar(): void {
    emit('descartar')
  }

  function aoEditar(campo: CampoEvento, evento: Event): void {
    emit('editar', campo, evento)
  }

  function aoFocar(campo: CampoEvento): void {
    emit('focar', campo)
  }

  function aoSair(campo: CampoEvento): void {
    emit('sair', campo)
  }

  function aoTeclar(campo: CampoEvento, evento: KeyboardEvent): void {
    emit('teclar', campo, evento)
  }

  return {
    colspan,
    ativo,
    dados,
    celulas,
    statusCelula,
    classeDaCelula,
    novo,
    salvar,
    descartar,
    aoEditar,
    aoFocar,
    aoSair,
    aoTeclar,
  }
}
