import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import { carregarHistorico } from '@/services/conflitos'
import { excluirEvento } from '@/services/eventos-mutacoes'
import { useAuthStore } from '@/stores/auth'
import type { Evento } from '@/types/evento'
import { formatarDataBR, formatarHora } from '@/utils/formatacao'

/**
 * Modal de detalhe do evento (RF-1.4): todos os campos em modo leitura, as
 * ocorrências resolvidas, o histórico de status (RF-4.5) e a exclusão lógica
 * com confirmação — permitida apenas ao administrador (o botão só aparece
 * para ele e o serviço repete a checagem).
 */

export interface DetalheEventoProps {
  readonly evento: Evento
  readonly eAdmin: boolean
}

export interface DetalheEventoEmits {
  (e: 'editar'): void
  (e: 'excluido', mensagem: string): void
  (e: 'fechar'): void
}

export interface ItemDetalhe {
  readonly rotulo: string
  readonly valor: string
}

export interface SecaoDetalhe {
  readonly titulo: string
  readonly itens: readonly ItemDetalhe[]
}

export interface ItemHistorico {
  /** Quando: data e hora da mudança. */
  readonly quando: string
  /** Mudança: "de X para Y" ou "criado como Y". */
  readonly mudanca: string
  /** Quem decidiu (e-mail) ou "—". */
  readonly por: string
  /** Observação da decisão (caixa alta), quando houver. */
  readonly observacao: string | null
}

export interface DetalheEventoApi {
  readonly secoes: ComputedRef<readonly SecaoDetalhe[]>
  readonly ocorrencias: ComputedRef<readonly string[]>
  readonly historico: Ref<readonly ItemHistorico[]>
  readonly historicoCarregando: Ref<boolean>
  readonly confirmandoExclusao: Ref<boolean>
  readonly excluindo: Ref<boolean>
  readonly erro: Ref<string>
  pedirExclusao(): void
  cancelarExclusao(): void
  confirmarExclusao(): Promise<void>
  editar(): void
  fechar(): void
}

function ouTraco(valor: string): string {
  return valor.trim().length === 0 ? '—' : valor
}

function dataHora(data: string, minutos: number): string {
  return `${formatarDataBR(data)} às ${formatarHora(minutos)}`
}

export function useDetalheEvento(
  props: DetalheEventoProps,
  emit: DetalheEventoEmits,
): DetalheEventoApi {
  const auth = useAuthStore()
  const confirmandoExclusao = ref<boolean>(false)
  const excluindo = ref<boolean>(false)
  const erro = ref<string>('')

  const ocorrencias = computed<readonly string[]>(() =>
    props.evento.blocosDatas.map((bloco) => {
      const inicio = bloco.inicio === bloco.fim ? formatarDataBR(bloco.inicio) : `${formatarDataBR(bloco.inicio)} a ${formatarDataBR(bloco.fim)}`
      return `${bloco.tipo === 'INTERVALO' ? 'Intervalo' : 'Data'} · ${inicio} · ${props.evento.horarioTexto}`
    }),
  )

  const secoes = computed<readonly SecaoDetalhe[]>(() => {
    const e = props.evento
    return [
      {
        titulo: 'Identificação',
        itens: [
          { rotulo: 'Nº processo', valor: e.numeroProcesso },
          { rotulo: 'Solicitação', valor: formatarDataBR(e.solicitacao) },
          { rotulo: 'Nome do evento', valor: e.nomeEvento },
          { rotulo: 'Responsável', valor: e.responsavel },
        ],
      },
      {
        titulo: 'Local',
        itens: [
          { rotulo: 'Endereço', valor: e.endereco },
          { rotulo: 'Bairro', valor: e.bairroTexto },
          { rotulo: 'Tipo de espaço', valor: e.tipoEspacoNome },
          { rotulo: 'Grande porte', valor: e.grandePorte ? 'Sim (público ≥ 500)' : 'Não' },
        ],
      },
      {
        titulo: 'Datas e horários',
        itens: [
          { rotulo: 'Datas', valor: e.datasTexto },
          { rotulo: 'Horário', valor: e.horarioTexto },
          {
            rotulo: 'Montagem',
            valor: e.montagem.informado
              ? dataHora(e.montagem.data, e.montagem.minutos)
              : `Igual ao início (${dataHora(e.montagem.data, e.montagem.minutos)})`,
          },
          {
            rotulo: 'Desmontagem',
            valor: e.desmontagem.informado
              ? dataHora(e.desmontagem.data, e.desmontagem.minutos)
              : `Igual ao término (${dataHora(e.desmontagem.data, e.desmontagem.minutos)})`,
          },
        ],
      },
      {
        titulo: 'Classificação',
        itens: [
          { rotulo: 'Natureza', valor: e.naturezaNome },
          {
            rotulo: 'Público estimado',
            valor: e.publicoEstimado === null ? '—' : e.publicoEstimado.toLocaleString('pt-BR'),
          },
          { rotulo: 'Observações', valor: ouTraco(e.observacoes) },
        ],
      },
      {
        titulo: 'Registro',
        itens: [
          { rotulo: 'Criado em', valor: dataHoraDe(e.auditoria.criadoEm) },
          { rotulo: 'Atualizado em', valor: dataHoraDe(e.auditoria.atualizadoEm) },
        ],
      },
    ]
  })

  function dataHoraDe(iso: string): string {
    const data = iso.slice(0, 10)
    if (data.length !== 10) return '—'
    const hora = iso.slice(11, 16)
    return `${formatarDataBR(data)}${hora.length === 5 ? ` às ${hora}` : ''}`
  }

  function pedirExclusao(): void {
    erro.value = ''
    confirmandoExclusao.value = true
  }

  function cancelarExclusao(): void {
    confirmandoExclusao.value = false
  }

  async function confirmarExclusao(): Promise<void> {
    if (!props.eAdmin) {
      erro.value = 'Somente administradores podem excluir eventos.'
      return
    }
    if (excluindo.value) return
    excluindo.value = true
    erro.value = ''
    try {
      await excluirEvento(props.evento.id, auth.usuarioId)
      emit('excluido', 'Evento excluído.')
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Não foi possível excluir o evento.'
    } finally {
      excluindo.value = false
    }
  }

  function editar(): void {
    emit('editar')
  }

  function fechar(): void {
    emit('fechar')
  }

  // -------------------------------------------------------------------------
  // Histórico de status (RF-4.5): quem, quando, anterior, novo e observação.
  // Recarrega quando o detalhe abre para outro evento ou após uma edição.
  // -------------------------------------------------------------------------

  const historico = ref<readonly ItemHistorico[]>([])
  const historicoCarregando = ref<boolean>(false)

  async function carregarHistoricoDoEvento(): Promise<void> {
    historicoCarregando.value = true
    try {
      const registros = await carregarHistorico(props.evento.id)
      historico.value = registros.map((registro) => ({
        quando: dataHoraDe(registro.em),
        mudanca:
          registro.anterior.length === 0
            ? `criado como ${registro.novo}`
            : `de ${registro.anterior} para ${registro.novo}`,
        por: registro.porEmail ?? '—',
        observacao: registro.observacao !== null && registro.observacao.length > 0 ? registro.observacao : null,
      }))
    } catch {
      // O histórico é informativo: a falha não deve bloquear o detalhe.
      historico.value = []
    } finally {
      historicoCarregando.value = false
    }
  }

  watch(
    () => props.evento.id,
    () => {
      void carregarHistoricoDoEvento()
    },
    { immediate: true },
  )

  return {
    secoes,
    ocorrencias,
    historico,
    historicoCarregando,
    confirmandoExclusao,
    excluindo,
    erro,
    pedirExclusao,
    cancelarExclusao,
    confirmarExclusao,
    editar,
    fechar,
  }
}
