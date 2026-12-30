/** Papéis persistidos em `public.perfis.papel`. */
export type PapelUsuario = 'EQUIPE' | 'ADMIN' | 'SUDO' | 'LEITURA'

/** Papéis que podem ser atribuídos pela tela de usuários (SUDO é só via SQL). */
export type PapelAtribuivel = Exclude<PapelUsuario, 'SUDO'>
