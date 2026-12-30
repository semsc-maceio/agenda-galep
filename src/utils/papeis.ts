import type { PapelUsuario } from '@/types/usuario'

/** ADMIN e SUDO compartilham todos os privilégios administrativos. */
export function ehPapelAdministrador(papel: PapelUsuario | string): boolean {
  return papel === 'ADMIN' || papel === 'SUDO'
}

export function ehPapelSudo(papel: PapelUsuario | string): boolean {
  return papel === 'SUDO'
}

export function normalizarPapel(valor: string): PapelUsuario {
  if (valor === 'ADMIN' || valor === 'SUDO') return valor
  return 'EQUIPE'
}

export function rotuloPapel(papel: PapelUsuario | string): string {
  if (papel === 'SUDO') return 'Superusuário'
  if (papel === 'ADMIN') return 'Administrador'
  return 'Equipe'
}

/**
 * Somente SUDO pode conceder/retirar ADMIN; o papel SUDO só é definido por SQL
 * administrativo e não pode ser alterado pela tela.
 */
export function podeAlterarPapel(ator: PapelUsuario | string, alvo: PapelUsuario): boolean {
  return ehPapelSudo(ator) && alvo !== 'SUDO'
}
