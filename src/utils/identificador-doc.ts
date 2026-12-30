/**
 * Identificador personalizado dos administradores para os documentos
 * emitidos (alvará e declaração). Guardado em `perfis.identificador_doc`
 * como até 5 letras/números em maiúsculas.
 */

/** Remove espaços/símbolos e converte o identificador de documentos para maiúsculas. */
export function normalizarIdentificadorDoc(valor: string): string {
  return valor.trim().replace(/[^0-9A-Za-z]/gu, '').toUpperCase()
}

/** Valida o identificador personalizado do administrador; vazio só é aceito quando opcional. */
export function validarIdentificadorDoc(valor: string, obrigatorio = false): string | null {
  const identificador = normalizarIdentificadorDoc(valor)
  if (identificador.length === 0) {
    return obrigatorio
      ? 'Configure o identificador de documentos do administrador (até 5 caracteres) antes de exportar.'
      : null
  }
  if (identificador.length > 5) {
    return 'O identificador de documentos deve ter no máximo 5 caracteres.'
  }
  return null
}
