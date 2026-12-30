import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { VISAOES } from '@/types/visao'
import type { VisaoId } from '@/types/visao'
import { papelExibicao, rotuloPapel } from '@/utils/papeis'

/**
 * Apresentação da barra superior: nome/papel/iniciais do usuário logado e o
 * menu do perfil. O e-mail é a única identidade persistida; o nome exibido é
 * derivado dele (jhon.augusto@… → "Jhon Augusto").
 */

export interface BarraSuperiorProps {
  readonly visaoAtiva: VisaoId
  readonly usuarioEmail: string
  readonly eAdmin: boolean
  readonly eSudo: boolean
  readonly eLeitura: boolean
  /** Marca a rota /admin como ativa na barra (RF-G1). */
  readonly adminAtivo: boolean
}

export interface BarraSuperiorEmits {
  (e: 'trocar-visao', id: VisaoId): void
  (e: 'sair'): void
  (e: 'abrir-admin'): void
  (e: 'abrir-perfil'): void
}

export interface BarraSuperiorApi {
  readonly visoes: typeof VISAOES
  readonly nomeUsuario: ComputedRef<string>
  readonly papelUsuario: ComputedRef<string>
  readonly iniciais: ComputedRef<string>
  readonly menuAberto: Ref<boolean>
  alternarMenu(): void
  selecionarVisao(id: VisaoId): void
  abrirAdmin(): void
  abrirPerfil(): void
  sair(): void
}

export function useBarraSuperior(
  props: BarraSuperiorProps,
  emit: BarraSuperiorEmits,
): BarraSuperiorApi {
  const menuAberto = ref<boolean>(false)

  const nomeUsuario = computed<string>(() => nomeDoEmail(props.usuarioEmail))
  const papelUsuario = computed<string>(() => {
    const bruto = props.eSudo ? 'SUDO' : props.eAdmin ? 'ADMIN' : props.eLeitura ? 'LEITURA' : 'EQUIPE'
    return rotuloPapel(papelExibicao(bruto, props.eSudo))
  })
  const iniciais = computed<string>(() => iniciaisDe(nomeUsuario.value, props.usuarioEmail))

  function alternarMenu(): void {
    menuAberto.value = !menuAberto.value
  }

  function selecionarVisao(id: VisaoId): void {
    menuAberto.value = false
    emit('trocar-visao', id)
  }

  function abrirAdmin(): void {
    menuAberto.value = false
    emit('abrir-admin')
  }

  function abrirPerfil(): void {
    menuAberto.value = false
    emit('abrir-perfil')
  }

  function sair(): void {
    menuAberto.value = false
    emit('sair')
  }

  return {
    visoes: VISAOES,
    nomeUsuario,
    papelUsuario,
    iniciais,
    menuAberto,
    alternarMenu,
    selecionarVisao,
    abrirAdmin,
    abrirPerfil,
    sair,
  }
}

function nomeDoEmail(email: string): string {
  const local = email.split('@')[0] ?? ''
  const partes = local.split(/[._-]+/u).filter((p) => p.length > 0)
  if (partes.length === 0) return 'Usuário'
  return partes
    .slice(0, 3)
    .map((parte) => parte.charAt(0).toUpperCase() + parte.slice(1).toLowerCase())
    .join(' ')
}

function iniciaisDe(nome: string, email: string): string {
  const partes = nome.split(' ').filter((p) => p.length > 0)
  if (partes.length >= 2) {
    return `${partes[0]?.charAt(0) ?? ''}${partes[1]?.charAt(0) ?? ''}`.toUpperCase()
  }
  const primeira = partes[0] ?? email
  return primeira.slice(0, 2).toUpperCase()
}
