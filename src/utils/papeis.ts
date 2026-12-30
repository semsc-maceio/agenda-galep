import type { PapelUsuario } from '@/types/usuario'

/** ADMIN e SUDO compartilham todos os privilégios administrativos. */
export function ehPapelAdministrador(papel: PapelUsuario | string): boolean {
  return papel === 'ADMIN' || papel === 'SUDO'
}

export function ehPapelSudo(papel: PapelUsuario | string): boolean {
  return papel === 'SUDO'
}

/** LEITURA consulta as visões, mas não cria, altera, move nem exporta. */
export function ehPapelLeitura(papel: PapelUsuario | string): boolean {
  return papel === 'LEITURA'
}

/** Apenas perfis autenticados que não sejam LEITURA podem escrever. */
export function podeEscrever(papel: PapelUsuario | string): boolean {
  return papel === 'EQUIPE' || ehPapelAdministrador(papel)
}

export function normalizarPapel(valor: string): PapelUsuario {
  if (valor === 'ADMIN' || valor === 'SUDO' || valor === 'LEITURA') return valor
  return 'EQUIPE'
}

/**
 * Papel exibido na interface e na listagem administrativa: para quem não é
 * SUDO, o superusuário aparece como ADMIN para não expor o papel real.
 */
export function papelExibicao(
  papel: PapelUsuario | string,
  atorEhSudo: boolean,
): PapelUsuario {
  const normalizado = normalizarPapel(papel)
  if (normalizado === 'SUDO' && !atorEhSudo) return 'ADMIN'
  return normalizado
}

export function rotuloPapel(papel: PapelUsuario | string): string {
  if (papel === 'SUDO') return 'Superusuário'
  if (papel === 'ADMIN') return 'Administrador'
  if (papel === 'LEITURA') return 'Leitura'
  return 'Equipe'
}

/**
 * Somente SUDO pode conceder/retirar papéis; o papel SUDO só é definido por
 * SQL administrativo e não pode ser alterado pela tela.
 */
export function podeAlterarPapel(ator: PapelUsuario | string, alvo: PapelUsuario): boolean {
  return ehPapelSudo(ator) && alvo !== 'SUDO'
}
